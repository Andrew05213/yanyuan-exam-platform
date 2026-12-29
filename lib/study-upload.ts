import { env } from 'cloudflare:workers'
import { AccessError } from './user-access'

type FileInfo = { kind: 'audio' } | { kind: 'image'; filename: string }
type Row = {
  id: string
  owner: string | null
  key: string
  size: number
  mime: string
  createdAt: string
  filename: string | null
}
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

// One logical upload ID, one randomly named object per *delivery*. A losing
// delivery may clean up only its own unreferenced object. A missing D1 reply
// does not imply a failed write, so check the row before any cleanup.
export async function storeStudyUpload(
  request: Request,
  owner: string,
  bytes: Uint8Array<ArrayBuffer>,
  mime: string,
  info: FileInfo,
) {
  const db = env.DB,
    bucket = env.BUCKET
  if (!db || !bucket) throw new AccessError('文件存储暂时不可用。', 503)
  const audio = info.kind === 'audio'
  const prefix = audio ? 'oral-audio-' : 'asset-'
  const filename = info.kind === 'image' ? info.filename : null
  const requestId = request.headers.get('X-Hezhi-Upload-Id')
  if (requestId !== null && (!requestId.startsWith(prefix) || !uuid.test(requestId.slice(prefix.length))))
    throw new AccessError('文件请求编号无效。', 400)
  const id = requestId ?? prefix + crypto.randomUUID()
  const key = (audio ? 'oral/' : 'essays/') + id + (requestId ? '/' + crypto.randomUUID() : '')
  const now = new Date().toISOString(),
    today = now.slice(0, 10)
  const size = bytes.byteLength
  const read = () =>
    db
      .prepare(
        audio
          ? 'SELECT id, owner_id AS owner, object_key AS key, size, mime, created_at AS createdAt, NULL AS filename FROM oral_audio WHERE id=?'
          : 'SELECT id, owner_id AS owner, object_key AS key, size, mime, created_at AS createdAt, filename FROM attachments WHERE id=?',
      )
      .bind(id)
      .first<Row>()
  const sum = requestId
    ? Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), (b) =>
        b.toString(16).padStart(2, '0'),
      ).join('')
    : ''
  async function receipt(row: Row) {
    if (row.owner !== owner || row.size <= 0) throw new AccessError('文件不存在。', 404)
    if (!requestId || row.mime !== mime || row.size !== size || row.filename !== filename)
      throw new AccessError('同一请求对应的文件有变化，请重新选择。', 409)
    const object = await bucket!.head(row.key)
    if (!object) throw new AccessError('原始文件还无法读取，请保留本地原件。', 503)
    if (object.size !== size || object.customMetadata?.hezhiContent !== sum)
      throw new AccessError('同一请求的内容有变化，请重新选择。', 409)
    return { id, createdAt: row.createdAt, replayed: true }
  }
  if (requestId) {
    const existing = await read()
    if (existing) return receipt(existing)
  }
  const quota = () => new AccessError('今天已上传30段录音，请稍后继续。', 429)
  // A quick preflight avoids writing a temporary object when the limit is
  // already reached. The INSERT repeats this check atomically with admission.
  if (audio) {
    const row = await db
      .prepare('SELECT COUNT(*) AS count FROM oral_audio WHERE owner_id=? AND created_at>=?')
      .bind(owner, today)
      .first<{ count: number }>()
    if (row && row.count >= 30) {
      const existing = requestId && (await read())
      if (existing) return receipt(existing)
      throw quota()
    }
  }
  await bucket.put(key, bytes, {
    httpMetadata: { contentType: mime },
    ...(sum ? { customMetadata: { hezhiContent: sum } } : {}),
  })
  let inserted = false
  let failure: unknown
  try {
    const result = audio
      ? await db
          .prepare(
            `INSERT INTO oral_audio(id,owner_id,object_key,mime,size,created_at)
       SELECT ?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM oral_audio WHERE owner_id=? AND created_at>=?)<30
       ON CONFLICT(id) DO NOTHING`,
          )
          .bind(id, owner, key, mime, size, now, owner, today)
          .run()
      : await db
          .prepare(
            `INSERT INTO attachments(id,owner_id,object_key,filename,mime,size,created_at)
       VALUES(?,?,?,?,?,?,?) ON CONFLICT(id) DO NOTHING`,
          )
          .bind(id, owner, key, filename, mime, size, now)
          .run()
    inserted = result.meta.changes === 1
  } catch (error) {
    failure = error
  }
  if (inserted) return { id, createdAt: now, replayed: false }
  const winner = await read()
  if (winner?.key !== key) await bucket.delete(key)
  if (winner) {
    if (winner.key === key && winner.owner === owner && winner.size === size)
      return { id, createdAt: winner.createdAt, replayed: false }
    return receipt(winner)
  }
  if (failure) throw failure
  if (audio) throw quota()
  throw new AccessError('未能确认文件已保存，请保留原件。', 503)
}
