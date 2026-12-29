import { env } from 'cloudflare:workers'
import { storage } from '../../db/store'
import { AccessError, privateHeaders } from '../user-access'

const max = 8 * 1024 * 1024
const sha = async (v: BufferSource) =>
  Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', v)), (b) =>
    b.toString(16).padStart(2, '0'),
  ).join('')

const fileId = async (owner: string, digest: string, filename: string) =>
  'research-file-' + (await sha(new TextEncoder().encode(JSON.stringify([owner, digest, filename]))))

export async function originalRecord(owner: string, id: string) {
  if (!/^research-file-[0-9a-f]{64}$/.test(id)) throw new AccessError('原文件不可用。', 404)
  const record = await storage()
    .prepare(
      "SELECT id,filename,object_key AS objectKey,mime,size,created_at AS createdAt FROM attachments WHERE owner_id=? AND id=? AND object_key LIKE 'humanities/%'",
    )
    .bind(owner, id)
    .first<{
      id: string
      filename: string
      objectKey: string
      mime: string
      size: number
      createdAt: string
    }>()
  if (!record) throw new AccessError('原文件不可用。', 404)
  return record
}
export async function readOriginal(owner: string, id: string) {
  const row = await originalRecord(owner, id)
  const object = await env.BUCKET?.get(row.objectKey)
  if (!object) throw new AccessError('原文件不可用。', 404)
  // The original identifier covers the bytes as well as owner and name.
  // Old objects have no custom metadata. A storage mismatch must not
  // disclose bytes or silently substitute a different historical source.
  const corrupt = () => new AccessError('原件与保存记录不一致，请核对原文件。', 409)
  if (object.size !== row.size || row.size < 1 || row.size > max) {
    await object.body.cancel()
    throw corrupt()
  }
  const bytes = await object.arrayBuffer()
  if (bytes.byteLength !== row.size || (await fileId(owner, await sha(bytes), row.filename)) !== id)
    throw corrupt()
  return new Response(bytes, {
    headers: {
      ...privateHeaders,
      'Content-Type': row.mime,
      'Content-Length': String(row.size),
      'Content-Disposition': "attachment; filename*=UTF-8''" + encodeURIComponent(row.filename),
      'Content-Security-Policy': "sandbox; default-src 'none'",
    },
  })
}
export async function uploadOriginal(owner: string, request: Request) {
  if (!env.BUCKET) throw new AccessError('原文件存储暂不可用。', 503)
  if (Number(request.headers.get('content-length')) > max) throw new AccessError('文件最大 8 MB。', 413)
  const stream = request.body?.getReader(),
    parts: Uint8Array[] = []
  if (!stream) throw new AccessError('缺少文件。', 400)
  let size = 0
  try {
    while (true) {
      const { done, value } = await stream.read()
      if (done) break
      size += value.length
      if (size > max) {
        await stream.cancel()
        throw new AccessError('文件最大 8 MB。', 413)
      }
      parts.push(value)
    }
  } finally {
    stream.releaseLock()
  }
  if (!size) throw new AccessError('文件为空。', 400)
  const bytes = new Uint8Array(size)
  let offset = 0
  for (const part of parts) {
    bytes.set(part, offset)
    offset += part.length
  }
  let filename: string
  try {
    filename = decodeURIComponent(request.headers.get('x-file-name') ?? '')
      .replace(/[\u0000-\u001f\u007f]/g, '')
      .slice(0, 180)
  } catch {
    throw new AccessError('文件名无效。', 400)
  }
  const ext = filename.split('.').pop()?.toLowerCase()
  let mime = ''
  if (ext === 'pdf' && String.fromCharCode(...bytes.slice(0, 5)) === '%PDF-') mime = 'application/pdf'
  if (ext === 'docx' && bytes[0] === 80 && bytes[1] === 75 && bytes[2] === 3 && bytes[3] === 4)
    mime = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  if (ext === 'txt')
    try {
      const value = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
      if (!value.includes('\0')) mime = 'text/plain; charset=utf-8'
    } catch {}
  if (!mime) throw new AccessError('请上传 PDF、DOCX 或 UTF-8 TXT 原文件。', 415)
  const digest = await sha(bytes)
  const id = await fileId(owner, digest, filename)
  const db = storage(),
    bucket = env.BUCKET
  const read = () =>
    db
      .prepare(
        "SELECT id,filename,object_key AS objectKey,mime,size FROM attachments WHERE owner_id=? AND id=? AND object_key LIKE 'humanities/%'",
      )
      .bind(owner, id)
      .first<{ id: string; filename: string; objectKey: string; mime: string; size: number }>()
  async function existing(row: NonNullable<Awaited<ReturnType<typeof read>>>) {
    if (row.filename !== filename || row.mime !== mime || row.size !== size)
      throw new AccessError('已有文件信息不一致，请核对原件。', 409)
    // Check the bytes even when a matching digest was stored in metadata.
    const object = await bucket!.get(row.objectKey)
    if (!object) throw new AccessError('原件暂不可用。', 503)
    if (object.size !== size) {
      await object.body.cancel()
      throw new AccessError('已有文件长度不一致，请核对原件。', 409)
    }
    const hash = await sha(await object.arrayBuffer())
    if (hash !== digest) throw new AccessError('已有文件与原件不同，请核对。', 409)
    return { id, filename, replayed: true }
  }
  const found = await read()
  if (found) return existing(found)
  const quota = () => new AccessError('原文件已达到保存上限。', 409)
  const count = await db
    .prepare("SELECT count(*) AS n FROM attachments WHERE owner_id=? AND object_key LIKE 'humanities/%'")
    .bind(owner)
    .first<{ n: number }>()
  if ((count?.n ?? 0) >= 100) {
    const other = await read()
    if (other) return existing(other)
    throw quota()
  }
  const key = 'humanities/' + id + '/' + crypto.randomUUID()
  await bucket.put(key, bytes, {
    httpMetadata: { contentType: mime },
    customMetadata: { hezhiContent: digest },
  })
  let err: unknown
  try {
    const stored = await db
      .prepare(
        `INSERT INTO attachments (id,owner_id,object_key,filename,mime,size,created_at)
    SELECT ?,?,?,?,?,?,? WHERE (SELECT count(*) FROM attachments WHERE owner_id=? AND object_key LIKE 'humanities/%')<100
    ON CONFLICT(id) DO NOTHING`,
      )
      .bind(id, owner, key, filename, mime, size, new Date().toISOString(), owner)
      .run()
    if (stored.meta.changes) return { id, filename, replayed: false }
  } catch (e) {
    err = e
  }
  const winner = await read()
  if (winner?.objectKey !== key) await bucket.delete(key)
  if (winner) return existing(winner)
  if (err) throw err
  throw quota()
}
