import { preserveMistakes, verifyReviewAttempt } from '../../../lib/review-attempt'
import { verifyWrittenScore } from '../../../lib/written-score'
import { validSubmission, validWrittenSnapshot, sameWrittenAttempt } from '../../../lib/written-submission'
import schoolsData from '../../../public/schools.json'
import {
  principal,
  owned,
  owns,
  AccessError,
  fail,
  sameOrigin,
  readLimitedText,
} from '../../../lib/user-access'
import { checkPrivateReferences } from '../../../lib/study-store'
import { and, desc, eq, like, lt, or, sql } from 'drizzle-orm'
import { getDb } from '../../../db/index'
import { archiveRecords, oralAudio } from '../../../db/schema'
import { textHash, validateStudyPayload, verifyEssayEdit } from '../../../lib/study-contracts'

export const dynamic = 'force-dynamic'
const kinds = new Set([
  'packet',
  'oral-attempt',
  'written-attempt',
  'legacy-backup',
  'preset',
  'error-set',
  'review-attempt',
  'essay',
])
const schools = new Set([...schoolsData.schools.map((s) => s.id), 'legacy'])
const headers = { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' }
const reply = (data: unknown, status = 200) => Response.json(data, { status, headers })
const metadata = (r: typeof archiveRecords.$inferSelect) => {
  const { id, kind, schoolId, title, revision, createdAt, updatedAt } = r
  return { id, kind, schoolId, title, revision, createdAt, updatedAt }
}

// Every private query is scoped to the verified Sites visitor identity.
export async function GET(request: Request) {
  try {
    const user = principal(request)
    const params = new URL(request.url).searchParams,
      id = params.get('id')
    const db = getDb()
    if (id) {
      if (!/^[a-zA-Z0-9_-]{1,90}$/.test(id)) return reply({ error: '无效的档案编号' }, 400)
      const record = await db
        .select()
        .from(archiveRecords)
        .where(and(eq(archiveRecords.id, id), owned(archiveRecords.ownerId, user)))
        .get()
      if (!record) return reply({ error: '档案不存在' }, 404)
      let payload
      try {
        payload = JSON.parse(record.payload)
        if (!payload || typeof payload !== 'object' || Array.isArray(payload)) throw Error()
      } catch {
        // Return original bytes as JSON text only to the verified owner. They
        // are not interpreted as HTML and never enter a new archive write.
        if (params.get('format') === 'original')
          return reply({ ...metadata(record), original: record.payload, unreadable: true })
        return reply({ error: '这份旧档案格式异常，请在学习档案中导出原件核对。', unreadable: true }, 422)
      }
      if (record.kind === 'oral-attempt' && typeof payload.audioId === 'string') {
        const audio = await db
          .select({ size: oralAudio.size })
          .from(oralAudio)
          .where(and(eq(oralAudio.id, payload.audioId), eq(oralAudio.ownerId, user.id)))
          .get()
        if (!audio?.size) {
          payload.audioId = null
          payload.audioFormatIssue = null
        }
      }
      return reply({
        ...metadata(record),
        payload,
        ...(record.kind === 'essay' ? { sourceHash: await textHash(payload.originalText || '') } : {}),
      })
    }
    const conditions = [owned(archiveRecords.ownerId, user)]
    const kind = params.get('kind'),
      schoolId = params.get('schoolId'),
      query = params.get('q')?.slice(0, 200)
    if (kind) {
      if (!kinds.has(kind)) return reply({ error: '无效的档案类型' }, 400)
      conditions.push(eq(archiveRecords.kind, kind))
    }
    if (schoolId) {
      if (!schools.has(schoolId)) return reply({ error: '无效的学校' }, 400)
      conditions.push(eq(archiveRecords.schoolId, schoolId))
    }
    if (query) {
      // Keep LIKE for existing integrations, expose literal matching to the archive form.
      const match =
        params.get('literal') === '1'
          ? sql`(instr(lower(${archiveRecords.title}),lower(${query}))>0 OR instr(lower(${archiveRecords.payload}),lower(${query}))>0)`
          : or(
              like(archiveRecords.title, '%' + query + '%'),
              like(archiveRecords.payload, '%' + query + '%'),
            )!
      conditions.push(match)
    }
    const beforeTime = params.get('beforeTime'),
      beforeId = params.get('beforeId')
    if (
      (beforeTime && !beforeId) ||
      (!beforeTime && beforeId) ||
      (beforeTime && !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(beforeTime)) ||
      (beforeId && !/^[a-zA-Z0-9_-]{1,90}$/.test(beforeId))
    )
      return reply({ error: '分页参数无效' }, 400)
    if (beforeTime && beforeId)
      conditions.push(
        or(
          lt(archiveRecords.updatedAt, beforeTime),
          and(eq(archiveRecords.updatedAt, beforeTime), lt(archiveRecords.id, beforeId)),
        )!,
      )

    const records = await db
      .select({
        id: archiveRecords.id,
        kind: archiveRecords.kind,
        schoolId: archiveRecords.schoolId,
        title: archiveRecords.title,
        revision: archiveRecords.revision,
        createdAt: archiveRecords.createdAt,
        updatedAt: archiveRecords.updatedAt,
        subtype: sql<
          string | null
        >`CASE WHEN json_valid(${archiveRecords.payload}) THEN json_extract(${archiveRecords.payload}, '$.kind') END`,
        unreadable:
          sql<number>`CASE WHEN NOT json_valid(${archiveRecords.payload}) THEN 1 WHEN json_type(${archiveRecords.payload})='object' THEN 0 ELSE 1 END`.mapWith(
            Boolean,
          ),
      })
      .from(archiveRecords)
      .where(and(...conditions))
      .orderBy(desc(archiveRecords.updatedAt), desc(archiveRecords.id))
      .limit(501)
    const hasMore = records.length > 500,
      items = records.slice(0, 500),
      last = items.at(-1)
    return reply({
      records: items,
      limit: 500,
      next: hasMore && last ? { time: last.updatedAt, id: last.id } : null,
    })
  } catch (error) {
    return fail(error, '云端档案暂时无法读取，请稍后重试。')
  }
}

export async function POST(request: Request) {
  let user
  try {
    user = principal(request)
  } catch (error) {
    return fail(error)
  }
  try {
    sameOrigin(request)
  } catch (error) {
    return fail(error)
  }
  if (!request.headers.get('Content-Type')?.includes('application/json'))
    return reply({ error: '请使用 JSON 格式' }, 415)
  try {
    if (Number(request.headers.get('Content-Length')) > 1_000_000)
      return reply({ error: '档案超过 1 MB，请分开保存' }, 413)
    const raw = await readLimitedText(request, 1_000_000)
    if (new TextEncoder().encode(raw).length > 1_000_000)
      return reply({ error: '档案超过 1 MB，请分开保存' }, 413)
    let body
    try {
      body = JSON.parse(raw)
    } catch {
      return reply({ error: '档案格式不完整' }, 400)
    }
    const { id, kind, schoolId, title, payload, expectedRevision = 0 } = body || {}
    if (
      typeof id !== 'string' ||
      !/^[a-zA-Z0-9_-]{1,90}$/.test(id) ||
      !kinds.has(kind) ||
      !schools.has(schoolId) ||
      typeof title !== 'string' ||
      !title.trim() ||
      title.length > 180 ||
      !payload ||
      typeof payload !== 'object' ||
      Array.isArray(payload) ||
      !Number.isSafeInteger(expectedRevision) ||
      expectedRevision < 0
    )
      return reply({ error: '档案字段不完整' }, 400)
    const db = getDb()
    const owner = user
    const lookup = () => db.select().from(archiveRecords).where(eq(archiveRecords.id, id)).get()
    const existing = await lookup()
    const bytes = JSON.stringify(payload)
    const written = kind === 'written-attempt'
    const tracked = written && payload.submission !== undefined
    // Older clients still get a conflict when the revision has moved.
    // An opted-in write is identified by (owner, kind, id, base revision)
    // plus the exact stored payload and title, never by a client flag alone.
    const replayable = tracked || (!written && body.retryMode === 'exact-v1')
    const conflict = (revision?: number) =>
      reply(
        { error: '另一处已更新此档案，请重新打开后再保存。当前内容仍在页面中，可先导出。', revision },
        409,
      )
    // Re-read on a lost insert/update race. A replay returns the original receipt
    // without doubling revision counters, timestamps or activity triggers.
    function receipt(row: typeof existing) {
      if (!row) return conflict()
      if (!owns(row.ownerId, owner)) return reply({ error: '档案不存在' }, 404)
      if (
        replayable &&
        row.revision === expectedRevision + 1 &&
        row.kind === kind &&
        row.schoolId === schoolId &&
        row.title === title.trim() &&
        row.payload === bytes
      )
        return reply({ record: metadata(row), replayed: true })
      return conflict(row.revision)
    }
    if (existing && !owns(existing.ownerId, user)) return reply({ error: '档案不存在' }, 404)
    if (
      tracked &&
      (!validSubmission(payload.submission, id, expectedRevision) || !validWrittenSnapshot(payload, schoolId))
    )
      return reply({ error: '交卷编号或答卷快照无效，请保留原稿并核对。' }, 400)
    if (existing && expectedRevision !== existing.revision) return receipt(existing)
    let previous
    if (existing) {
      try {
        previous = JSON.parse(existing.payload)
        if (!previous || typeof previous !== 'object' || Array.isArray(previous)) throw Error()
      } catch {
        return reply({ error: '旧档案格式异常，已停止覆盖。请导出原件核对。' }, 409)
      }
    }
    if (
      existing &&
      kind === 'review-attempt' &&
      (previous?.reviewVersion !== undefined ||
        payload.reviewVersion !== undefined ||
        payload.parentId !== previous?.parentId)
    )
      return reply({ error: '本轮复习已提交，请另开一轮。' }, 409)
    if (existing && written && (tracked || previous?.submission)) {
      if (
        !tracked ||
        previous?.submission?.requestId === payload.submission.requestId ||
        !sameWrittenAttempt(previous, payload)
      )
        return reply(
          { error: '已交卷的原始作答不可覆盖。请另开一次练习。', revision: existing.revision },
          409,
        )
    }
    try {
      if (tracked) verifyWrittenScore(payload)
      const parent = await checkPrivateReferences(kind, payload, user)
      if (existing && kind === 'error-set') preserveMistakes(previous, payload)
      if (kind === 'review-attempt' && payload.reviewVersion !== undefined) {
        if (!parent) throw Error('原错题档案不存在。')
        verifyReviewAttempt(parent, payload, schoolId)
      }
      validateStudyPayload(kind, payload, previous)
      if (kind === 'essay') verifyEssayEdit(payload, previous)
    } catch (error) {
      return reply({ error: (error as Error).message }, 400)
    }
    const now = new Date().toISOString()
    if (existing) {
      if (existing.kind !== kind || existing.schoolId !== schoolId)
        return reply({ error: '请保留此档案的学校与类型，或另存新档案' }, 400)
      const updated = await db
        .update(archiveRecords)
        .set({
          ownerId: user.id,
          title: title.trim(),
          payload: bytes,
          updatedAt: now,
          revision: existing.revision + 1,
        })
        .where(
          and(
            eq(archiveRecords.id, id),
            eq(archiveRecords.revision, expectedRevision),
            owned(archiveRecords.ownerId, user),
          ),
        )
        .returning()
        .get()
      if (!updated) return receipt(await lookup())
      return reply({ record: metadata(updated) })
    }
    if (expectedRevision !== 0) return reply({ error: '档案版本已变化，请另存新档案' }, 409)
    const record = await db
      .insert(archiveRecords)
      .values({
        id,
        ownerId: user.id,
        kind,
        schoolId,
        title: title.trim(),
        payload: bytes,
        createdAt: now,
        updatedAt: now,
        revision: 1,
      })
      .onConflictDoNothing()
      .returning()
      .get()
    if (!record) return receipt(await lookup())
    return reply({ record: metadata(record) }, 201)
  } catch (error) {
    if (error instanceof AccessError) return fail(error)
    return reply({ error: '保存未完成，请重试或导出当前内容备份。' }, 503)
  }
}
