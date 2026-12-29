import { storage } from '../../db/store'
import { AccessError } from '../user-access'
import { originalRecord } from './original-file'
import { planBook, chapterVersion } from './chapters'
import { createSet } from './initial-versions'
import { version } from './store'
import { textDigest } from './parallel-bundle'
import { languages } from './statistics'

type VolumeReference = {
  version: number
  stem: string
  ordinal: number
  count: number
  digest: string
  units: number
  start: number
  end: number
  continued: boolean
  title: string
}
const field = (value: unknown, max: number, required = false) => {
  if (
    typeof value !== 'string' ||
    value.length > max ||
    value.includes('\0') ||
    /[\ud800-\udfff]/u.test(value) ||
    (required && !value.trim())
  )
    throw new AccessError('请核对分卷资料的字段长度与必填项。', 400)
  return value
}
const itemId = (stem: string, i: number) => stem + '-' + String(i).padStart(3, '0')
export async function createBook(owner: string, input: any) {
  const m = input?.metadata
  if (
    !m ||
    typeof m !== 'object' ||
    input.confirm !== true ||
    input.version !== chapterVersion ||
    typeof input.requestId !== 'string' ||
    !/^[a-zA-Z0-9_-]{16,60}$/.test(input.requestId)
  )
    throw new AccessError('请先预览分卷并确认保存。', 400)
  if (
    !Object.hasOwn(languages, m.language) ||
    m.language === 'und' ||
    !['txt', 'paste', 'docx', 'pdf'].includes(m.format)
  )
    throw new AccessError('请选择语种和来源格式。', 400)
  const title = field(m.title, 150, true),
    author = field(m.author, 180),
    translator = field(m.translator ?? '', 180)
  const source = field(m.source, 500, true),
    rights = field(m.rights, 500, true),
    fileId = field(m.fileId ?? '', 100)
  const original = fileId ? await originalRecord(owner, fileId) : null
  const stem = 'vol-' + input.requestId,
    now = new Date().toISOString()
  let plan
  try {
    plan = await planBook(input.body)
  } catch (e) {
    throw new AccessError(e instanceof Error ? e.message : '无法分卷。', 400)
  }
  if (
    plan.digest !== input.digest ||
    !Array.isArray(input.parts) ||
    input.parts.length !== plan.parts.length ||
    !plan.parts.every((p, i) => input.parts[i] === p.digest)
  )
    throw new AccessError('分卷预览已变化。请重新核对范围和摘要。', 409)
  const items = plan.parts.map((p) => {
    const volume: VolumeReference = {
      version: chapterVersion,
      stem,
      ordinal: p.ordinal,
      count: plan.parts.length,
      digest: plan.digest,
      units: plan.units,
      start: p.start,
      end: p.end,
      continued: p.continued,
      title,
    }
    const metadata = JSON.stringify({
      title: title + ' · ' + p.ordinal + '/' + volume.count,
      author,
      translator,
      language: m.language,
      source,
      rights,
      tags: '分卷',
      format: m.format,
      fileId,
      filename: original?.filename ?? '',
      acquiredAt: original?.createdAt ?? now,
      noteIds: [],
      domainEntity: '',
      volume,
    })
    return { id: itemId(stem, p.ordinal), body: p.body, digest: p.digest, metadata }
  })
  await createSet(owner, items, now)
  return {
    digest: plan.digest,
    units: plan.units,
    documents: items.map(({ id, digest }) => ({ id, digest, revision: 1 })),
  }
}
export async function bookExport(owner: string, id: string, confirm: unknown) {
  if (confirm !== true || typeof id !== 'string' || !/^vol-[a-zA-Z0-9_-]{16,60}-[0-9]{3}$/.test(id))
    throw new AccessError('请先确认导出分卷原文。', 400)
  const original = await version(owner, id, 1)
  const ref = original.metadata?.volume as VolumeReference
  const conflict = () => new AccessError('分卷版本不齐或摘要不符，请核对原件。', 409)
  if (
    !ref ||
    ref.version !== chapterVersion ||
    !Number.isSafeInteger(ref.count) ||
    ref.count < 1 ||
    ref.count > 20 ||
    id !== itemId(ref.stem, ref.ordinal)
  )
    throw conflict()
  const items = []
  let body = ''
  for (let i = 1; i <= ref.count; i++) {
    const key = itemId(ref.stem, i),
      doc = await version(owner, key, 1)
    const v = doc.metadata?.volume as VolumeReference
    if (
      !v ||
      v.stem !== ref.stem ||
      v.ordinal !== i ||
      v.digest !== ref.digest ||
      v.count !== ref.count ||
      v.start !== body.length ||
      v.end !== v.start + doc.body.length ||
      (await textDigest(doc.body)) !== doc.digest
    )
      throw conflict()
    body += doc.body
    items.push({ id: key, revision: 1, digest: doc.digest })
  }
  if (body.length !== ref.units || (await textDigest(body)) !== ref.digest) throw conflict()
  const stillAvailable = await storage()
    .prepare(
      `SELECT COUNT(*) AS n FROM json_each(?) j
  JOIN dh_text_versions v ON v.text_id=json_extract(j.value,'$.id') AND v.user_id=? AND v.revision=1 AND v.digest=json_extract(j.value,'$.digest')`,
    )
    .bind(JSON.stringify(items), owner)
    .first<{ n: number }>()
  if (stillAvailable?.n !== items.length) throw conflict()
  return { digest: ref.digest, body, items }
}
