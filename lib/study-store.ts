import { and, eq } from 'drizzle-orm'
import { getDb } from '../db/index'
import { archiveRecords, attachments, oralAudio } from '../db/schema'
import { env } from 'cloudflare:workers'
import {
  appendEssayReview,
  isList,
  isRecord,
  textHash,
  validateReview,
  validateStudyPayload,
  reviseUnverifiedTranscription,
} from './study-contracts'
import { type Principal, owned, AccessError } from './user-access'
type Archive = typeof archiveRecords.$inferSelect
type Essay = Record<string, unknown> & { originalText: string; images: { id: string }[] }
type Oral = Record<string, unknown> & { item?: { language?: string | null } | null }
type StoredRecord = Omit<Archive, 'kind' | 'payload'> & (
  | { kind: 'essay'; payload: Essay }
  | { kind: 'oral-attempt'; payload: Oral }
  | {
      kind: 'packet' | 'written-attempt' | 'legacy-backup' | 'preset' | 'error-set' | 'review-attempt'
      payload: Record<string, unknown>
    }
)

function isEssay(p: Record<string, unknown>): p is Essay {
  return typeof p.originalText === 'string' && isList(p.images) &&
    p.images.every((image) => isRecord(image) && typeof image.id === 'string')
}
function isOral(p: Record<string, unknown>): p is Oral {
  return p.item == null || (isRecord(p.item) && (p.item.language == null || typeof p.item.language === 'string'))
}

export async function getRecord(id: string, user: Principal): Promise<StoredRecord> {
  if (!/^[a-zA-Z0-9_-]{1,90}$/.test(id)) throw new AccessError('档案不存在。', 404)
  const r = await getDb()
    .select()
    .from(archiveRecords)
    .where(and(eq(archiveRecords.id, id), owned(archiveRecords.ownerId, user)))
    .get()
  if (!r) throw new AccessError('档案不存在。', 404)
  const payload: unknown = JSON.parse(r.payload)
  const { kind } = r
  if (isRecord(payload)) {
    if (kind === 'essay' && isEssay(payload)) return { ...r, kind, payload }
    if (kind === 'oral-attempt' && isOral(payload)) return { ...r, kind, payload }
    if (
      kind === 'packet' || kind === 'written-attempt' || kind === 'legacy-backup' ||
      kind === 'preset' || kind === 'error-set' || kind === 'review-attempt'
    ) return { ...r, kind, payload }
  }
  throw new AccessError('档案格式异常，请先导出原件。', 409)
}
export async function checkPrivateReferences(kind: string, payload: unknown, user: Principal) {
  if (!isRecord(payload)) throw new AccessError('学习档案内容不完整。', 400)
  if (kind === 'essay' && isList(payload.images))
    for (const image of payload.images) {
      if (!isRecord(image) || typeof image.id !== 'string')
        throw new AccessError('原稿图片不存在或不属于当前用户。', 400)
      const r = await getDb()
        .select({ id: attachments.id })
        .from(attachments)
        .where(and(eq(attachments.id, image.id), owned(attachments.ownerId, user)))
        .get()
      if (!r) throw new AccessError('原稿图片不存在或不属于当前用户。', 400)
    }
  if (kind === 'oral-attempt' && payload.audioId) {
    if (typeof payload.audioId !== 'string' || !/^oral-audio-[a-f0-9-]{36}$/.test(payload.audioId))
      throw new AccessError('录音编号无效。', 400)
    const audio = await getDb()
      .select({ id: oralAudio.id, size: oralAudio.size })
      .from(oralAudio)
      .where(and(eq(oralAudio.id, payload.audioId), eq(oralAudio.ownerId, user.id)))
      .get()
    if (!audio?.size) throw new AccessError('录音不存在或不属于当前用户。', 400)
  }
  if (kind === 'review-attempt' && payload.parentId) {
    if (typeof payload.parentId !== 'string') throw new AccessError('复习记录必须关联本人的错题档案。', 400)
    const parent = await getRecord(payload.parentId, user)
    if (parent.kind !== 'error-set') throw new AccessError('复习记录必须关联本人的错题档案。', 400)
    return parent
  }
}
export async function updateRecord(
  record: Pick<StoredRecord, 'id' | 'kind' | 'revision' | 'payload'>,
  payload: unknown,
  user: Principal,
  allowAi = false,
  updatedAt = new Date().toISOString(),
) {
  validateStudyPayload(record.kind, payload, record.payload, allowAi)
  await checkPrivateReferences(record.kind, payload, user)
  const r = await getDb()
    .update(archiveRecords)
    .set({ ownerId: user.id, payload: JSON.stringify(payload), revision: record.revision + 1, updatedAt })
    .where(
      and(
        eq(archiveRecords.id, record.id),
        eq(archiveRecords.revision, record.revision),
        owned(archiveRecords.ownerId, user),
      ),
    )
    .returning()
    .get()
  if (!r) throw Error('档案刚在另一处更新，请重新读取后再写入。')
  return { id: r.id, revision: r.revision, updatedAt: r.updatedAt }
}
export async function getAttachment(id: string, user: Principal) {
  if (!/^asset-[a-f0-9-]{36}$/.test(id)) throw new AccessError('图片不存在。', 404)
  const meta = await getDb()
    .select()
    .from(attachments)
    .where(and(eq(attachments.id, id), owned(attachments.ownerId, user)))
    .get()
  if (!meta || !env.BUCKET) throw new AccessError('图片不存在。', 404)
  const object = await env.BUCKET.get(meta.objectKey)
  if (!object) throw new AccessError('图片不存在。', 404)
  return { meta, object }
}
export async function saveTranscription(user: Principal, id: string, text: string, verification: string) {
  const record = await getRecord(id, user)
  if (record.kind !== 'essay') throw Error('请选择作文原稿。')
  if (typeof text !== 'string' || !text.trim() || text.length > 40000) throw Error('原稿文字不完整或过长。')
  const confirmed = verification === 'checked-against-images' && !text.includes('[辨认不清]')
  return updateRecord(
    record,
    reviseUnverifiedTranscription(record.payload, {
      ...record.payload,
      originalText: text,
      textConfirmed: confirmed,
      verification: confirmed ? '对话中对照原图辨认' : '等待核对',
      status: confirmed ? 'ready' : 'transcription-check',
      transcribedAt: new Date().toISOString(),
    }),
    user,
  )
}
type ReviewIntent = { requestId?: unknown; expectedRevision?: unknown }
export async function saveEssayReview(
  user: Principal,
  id: string,
  sourceHash: string,
  review: unknown,
  reviewer = 'ChatGPT 当前对话',
  intent: ReviewIntent = {},
) {
  const record = await getRecord(id, user)
  if (record.kind !== 'essay') throw Error('请选择作文原稿。')
  const p = record.payload
  if (!p.originalText?.trim()) throw Error('请先识别原稿。')
  if ((await textHash(p.originalText)) !== sourceHash) throw Error('原稿已变化，请重新读取并对当前原稿批改。')
  if (!isRecord(review)) throw Error('批改内容不完整。')
  const { requestId, expectedRevision } = intent
  const tracked = requestId !== undefined || expectedRevision !== undefined
  if (
    tracked &&
    (typeof requestId !== 'string' ||
      !/^essay-review-[A-Za-z0-9_-]{12,72}$/.test(requestId) ||
      typeof expectedRevision !== 'number' ||
      !Number.isSafeInteger(expectedRevision) ||
      expectedRevision < 1)
  )
    throw Error('请核对批改请求编号和原稿版本。')
  const digest = tracked
    ? await textHash(JSON.stringify([id, sourceHash, reviewer, expectedRevision, review]))
    : null
  function receipt(current: StoredRecord) {
    if (!tracked) return null
    const reviews = current.payload.reviews ?? []
    if (!isList(reviews)) throw Error('批改历史格式不完整。请先导出原件。')
    const existing = reviews
      .map((entry) => isRecord(entry) ? entry.delivery : undefined)
      .find((delivery): delivery is Record<string, unknown> => isRecord(delivery) && delivery.requestId === requestId)
    if (
      existing &&
      existing.digest === digest &&
      typeof existing.base === 'number' &&
      typeof existing.savedAt === 'string' &&
      existing.base === expectedRevision &&
      current.revision >= existing.base + 1
    )
      return { id, revision: existing.base + 1, updatedAt: existing.savedAt, replayed: true }
    if (existing || current.revision !== expectedRevision)
      throw new AccessError('档案版本或批改内容已变化，请先核对云端批改。', 409)
    return null
  }
  const previous = receipt(record)
  if (previous) return previous
  if ((p.textConfirmed !== true || p.originalText.includes('[辨认不清]')) && review.total !== null)
    throw Error('原稿尚未核对，只能保存部分评语，不得给出完整总分。')
  validateReview(review, p.originalText)
  const savedAt = new Date().toISOString()
  const completed: Record<string, unknown> = { ...review, sourceHash, reviewedAt: savedAt, reviewer }
  delete completed.delivery
  if (tracked) completed.delivery = { requestId, base: expectedRevision, digest, savedAt }
  const updated = appendEssayReview(p, completed)
  try {
    return await updateRecord(record, updated, user, false, savedAt)
  } catch (error) {
    if (tracked) {
      const existing = receipt(await getRecord(id, user))
      if (existing) return existing
    }
    throw error
  }
}
