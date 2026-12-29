import { storage } from '../../db/store'
import { AccessError } from '../user-access'
import { version } from './store'
import { passages } from './statistics'
import {
  parallelMethod,
  pin,
  exactPin,
  type ReadingText,
  type VersionPin,
  type Protocol,
  type ParallelReading,
} from './parallel'
import { computeReading, readingDigest, readingBundle, methodNotes } from './parallel-bundle'
type Save = { requestId: string; id: string; revision: number; documents: VersionPin[]; protocol: Protocol }
type Row = { id: string; created_at: string; result: string }
const bad = () => new AccessError('对读版本信息无效。', 400)

async function loadAll(owner: string, refs: VersionPin[]) {
  if (!Array.isArray(refs) || ![2, 3].includes(refs.length)) throw bad()
  const docs: ReadingText[] = []
  for (const ref of refs) {
    if (
      !ref ||
      typeof ref.id !== 'string' ||
      !/^[a-zA-Z0-9_-]{1,100}$/.test(ref.id) ||
      !Number.isSafeInteger(ref.revision) ||
      ref.revision < 1 ||
      typeof ref.digest !== 'string' ||
      !/^[a-f0-9]{64}$/.test(ref.digest)
    )
      throw bad()
    const row = await version(owner, ref.id, ref.revision)
    if (row.digest !== ref.digest)
      throw new AccessError('所选资料与已读取的版本摘要不一致，请重新核对。', 409)
    docs.push({
      id: ref.id,
      revision: row.revision,
      digest: row.digest,
      body: row.body,
      metadata: row.metadata,
    })
  }
  return docs
}
// Keep the small, existing comparison shape for history, private graph,
// archive, deletion and clients that predate the reproducible record.
function compatible(docs: ReadingText[], reading: ParallelReading, createdAt: string) {
  const rows = docs.map((d) => passages(d.body))
  function joined(side: number, ids: string[]) {
    const parts = ids.map((id) => rows[side][Number(id.slice(1)) - 1])
    return {
      ...parts[0],
      text: parts.map((p) => p.text).join('\n'),
      parts: parts.map((p) => ({ id: p.id, start: p.start, end: p.start + p.text.length })),
    }
  }
  const p = reading.protocol
  return {
    algorithm: parallelMethod,
    mode: p.mode,
    workTitle: p.workTitle,
    createdAt,
    documents: reading.documents.map((d) => ({
      ...d,
      languageLabel: { zh: '中文', ja: '日文', en: '英文', und: '待确认' }[d.language],
      totalWords: '未统计',
      keywords: [],
      topWords: [],
    })),
    alignments: p.groups.map((g) => ({
      source: joined(0, g.source),
      first: g.first.ids.length ? joined(1, g.first.ids) : null,
      second: g.second?.ids.length ? joined(2, g.second.ids) : null,
      translationDiff: null,
    })),
    keywordMappings: [],
    note: p.note,
    findings: [],
    method: { selection: p.selection },
    limitations: methodNotes,
    reading,
  }
}
const unchanged = `NOT EXISTS (
 SELECT 1 FROM json_each(?) j WHERE NOT EXISTS(
 SELECT 1 FROM dh_text_versions v JOIN dh_content c USING(user_id,digest)
 WHERE v.user_id=? AND v.text_id=json_extract(j.value,'$.id') AND v.revision=json_extract(j.value,'$.revision') AND v.digest=json_extract(j.value,'$.digest')
 ))`
export async function saveParallel(owner: string, input: Save) {
  if (typeof input.requestId !== 'string' || !/^[a-zA-Z0-9_-]{16,72}$/.test(input.requestId))
    throw new AccessError('请确认当前对读请求。', 400)
  const docs = await loadAll(owner, input.documents)
  if (docs[0].id !== input.id || docs[0].revision !== input.revision)
    throw new AccessError('请从对应的原文版本开始。', 409)
  let reading: ParallelReading
  try {
    reading = await computeReading(docs, input.protocol)
  } catch (error) {
    throw new AccessError(error instanceof Error ? error.message : '对读参数不正确。', 400)
  }
  const key = 'cmp-' + input.requestId,
    createdAt = new Date().toISOString()
  const result = compatible(docs, reading, createdAt)
  const refs = JSON.stringify(docs.map(pin))
  const digest = await readingDigest(reading)
  const serialized = JSON.stringify({ ...result, digest })
  if (new TextEncoder().encode(serialized).length > 1750000)
    throw new AccessError('本次记录过大，请减少分组后分次保存。', 413)
  const db = storage()
  const [attempt, receipt] = await db.batch([
    db
      .prepare(
        `INSERT INTO dh_analyses(user_id,id,text_id,revision,kind,result,created_at)
    SELECT ?,?,?,?,'comparison',?,? WHERE ${unchanged}
    ON CONFLICT(user_id,id) DO NOTHING`,
      )
      .bind(owner, key, input.id, input.revision, serialized, createdAt, refs, owner),
    db
      .prepare(
        `SELECT created_at AS createdAt FROM dh_analyses WHERE user_id=? AND id=? AND text_id=? AND revision=?
     AND kind='comparison' AND CASE WHEN json_valid(result) THEN json_extract(result,'$.digest') END=? AND ${unchanged}`,
      )
      .bind(owner, key, input.id, input.revision, digest, refs, owner),
  ])
  const saved = receipt.results[0] as { createdAt: string } | undefined
  if (!saved) throw new AccessError('原件已变化或此请求已有不同内容，未覆盖任何记录。', 409)
  return { run: key, createdAt: saved.createdAt, digest, replayed: !attempt.meta.changes }
}
export async function exportParallel(owner: string, run: unknown, confirm: unknown) {
  if (confirm !== true || typeof run !== 'string' || !/^cmp-[A-Za-z0-9_-]{16,72}$/.test(run))
    throw new AccessError('请先确认导出会包含原文和私人记录。', 400)
  const db = storage()
  const row = await db
    .prepare("SELECT id,created_at,result FROM dh_analyses WHERE user_id=? AND id=? AND kind='comparison'")
    .bind(owner, run)
    .first<Row>()
  if (!row) throw new AccessError('找不到这次对读。', 404)
  const result = JSON.parse(row.result)
  if (
    result?.algorithm !== parallelMethod ||
    result.createdAt !== row.created_at ||
    result.digest !== (await readingDigest(result.reading))
  )
    throw new AccessError('原记录缺少复算信息或已发生变化。', 409)
  const docs = await loadAll(owner, result.documents)
  if (!docs.every((doc, i) => exactPin(doc, result.reading.documents[i])))
    throw new AccessError('对读的版本信息不一致。', 409)
  let bundle
  try {
    bundle = await readingBundle({ run: row.id, createdAt: row.created_at }, docs, result.reading)
  } catch {
    throw new AccessError('复算结果有变化，已暂停导出。', 409)
  }
  const stillAvailable = await db
    .prepare(
      `SELECT 1 FROM dh_analyses WHERE user_id=? AND id=? AND created_at=? AND kind='comparison'
  AND json_extract(result,'$.digest')=? AND ${unchanged}`,
    )
    .bind(owner, run, row.created_at, result.digest, JSON.stringify(docs.map(pin)), owner)
    .first()
  if (!stillAvailable) throw new AccessError('导出前资料或记录已撤回。', 404)
  return bundle
}
