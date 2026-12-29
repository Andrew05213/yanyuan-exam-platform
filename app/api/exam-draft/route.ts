// A cross-device slot belongs to the owner and paper. Its optional attempt
// ID survives transfer, so two devices cannot accidentally submit two first
// attempts. An archived snapshot is never offered as a live draft.
import { storage } from '../../../db/store'
import {
  AccessError,
  fail,
  principal,
  privateHeaders,
  readLimitedText,
  sameOrigin,
} from '../../../lib/user-access'

export const dynamic = 'force-dynamic'
const reply = (data: unknown) => Response.json(data, { headers: privateHeaders })

function key(request: Request) {
  const owner = principal(request).id
  const expected = request.headers.get('X-Exam-Draft-Owner')
  if (expected !== null && expected !== encodeURIComponent(owner))
    throw new AccessError('登录账户已变化，未读取或同步草稿。', 409)
  const packet = new URL(request.url).searchParams.get('packet')
  if (!packet || !/^[a-zA-Z0-9_-]{1,90}$/.test(packet)) throw new AccessError('无效的试卷编号。', 400)
  return [owner, packet] as const
}

const attemptIdPattern = /^written-attempt-[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i
const currentDraft = (owner: string, packet: string) =>
  storage()
    .prepare('SELECT revision,payload FROM exam_drafts WHERE user_id=? AND packet_id=?')
    .bind(owner, packet)
    .first<{ revision: number; payload: string }>()

async function submitted(owner: string, packet: string, attemptId: unknown) {
  if (typeof attemptId !== 'string' || !attemptIdPattern.test(attemptId)) return null
  return storage()
    .prepare(
      "SELECT id,revision FROM archive_records WHERE owner_id=? AND id=? AND kind='written-attempt' AND json_extract(CASE WHEN json_valid(payload) THEN payload END,'$.packet.id')=?",
    )
    .bind(owner, attemptId, packet)
    .first<{ id: string; revision: number }>()
}

type Draft = {
  answers: Record<string, string>
  elapsedSeconds: number
  index: number
  attemptId?: string
  flags?: string[]
  referenceSeen?: boolean
  manualScores?: Record<string, number | string>
  paperDate?: string
  position?: string
}
const questionId = /^\d{1,6}$/
function validMapping(value: unknown, valid: (item: unknown) => boolean) {
  return (
    !!value &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    Object.keys(value).length <= 1000 &&
    Object.entries(value).every(([id, v]) => questionId.test(id) && valid(v))
  )
}

function cleanDraft(draft: Draft): Draft {
  if (
    !draft ||
    !Number.isFinite(draft.elapsedSeconds) ||
    draft.elapsedSeconds < 0 ||
    !Number.isSafeInteger(draft.index) ||
    draft.index < 0 ||
    !validMapping(draft.answers, (v) => typeof v === 'string' && v.length <= 40000)
  )
    throw new AccessError('草稿内容无效。', 400)
  const base = { answers: draft.answers, elapsedSeconds: draft.elapsedSeconds, index: draft.index }
  if (draft.attemptId === undefined) return base
  const { attemptId, flags = [], referenceSeen = false, manualScores = {}, position, paperDate } = draft
  if (
    typeof attemptId !== 'string' ||
    !attemptIdPattern.test(attemptId) ||
    !Array.isArray(flags) ||
    flags.length > 1000 ||
    flags.some((id) => typeof id !== 'string' || !questionId.test(id)) ||
    typeof referenceSeen !== 'boolean' ||
    !validMapping(
      manualScores,
      (v) =>
        (typeof v === 'number' || (typeof v === 'string' && v.length <= 12 && !!v.trim())) &&
        Number.isFinite(Number(v)) &&
        Number(v) >= 0 &&
        Number(v) <= 100,
    ) ||
    (position !== undefined && (typeof position !== 'string' || !questionId.test(position))) ||
    (paperDate !== undefined &&
      (typeof paperDate !== 'string' || paperDate.length > 64 || !Number.isFinite(Date.parse(paperDate))))
  )
    throw new AccessError('草稿与题目版本或题号不一致。', 400)
  return { ...base, attemptId, flags: [...new Set(flags)], referenceSeen, manualScores, position, paperDate }
}
export async function GET(request: Request) {
  try {
    const [owner, packet] = key(request)
    const row = await currentDraft(owner, packet)
    if (!row) return reply({ revision: 0, draft: null })
    const draft = cleanDraft(JSON.parse(row.payload))
    const receipt = await submitted(owner, packet, draft.attemptId)
    return reply(
      receipt
        ? { revision: row.revision, draft: null, submitted: receipt }
        : { revision: row.revision, draft },
    )
  } catch (error) {
    return fail(error)
  }
}

export async function POST(request: Request) {
  try {
    sameOrigin(request)
    const [owner, packet] = key(request)
    const raw = await readLimitedText(request, 500000)
    let body
    try {
      body = JSON.parse(raw)
    } catch {
      throw new AccessError('草稿不是有效的 JSON。', 400)
    }
    const { revision, requestId, expectedOwner } = body || {}
    if (requestId !== undefined || expectedOwner !== undefined || body?.draft?.attemptId !== undefined) {
      if (expectedOwner !== owner) throw new AccessError('登录账户已变化，未同步草稿。', 409)
      if (typeof requestId !== 'string' || !/^[a-f0-9-]{36}$/i.test(requestId))
        throw new AccessError('无效的同步编号。', 400)
    }
    if (!Number.isSafeInteger(revision) || revision < 0) throw new AccessError('草稿版本无效。', 400)
    const draft = cleanDraft(body?.draft)
    const payload = JSON.stringify({ ...draft, ...(requestId ? { requestId } : {}) })
    if (await submitted(owner, packet, draft.attemptId))
      throw new AccessError('这次练习已交卷。请打开学习档案核对，或另开一次练习。', 409)
    if (revision > 0) {
      const row = await currentDraft(owner, packet)
      if (row && row.revision === revision) {
        const previous = JSON.parse(row.payload)
        if (
          previous.attemptId &&
          previous.attemptId !== draft.attemptId &&
          body.replaceAttemptId !== previous.attemptId &&
          !(await submitted(owner, packet, previous.attemptId))
        )
          throw new AccessError('云端保留着另一次未提交练习。请导出本机作答后读取云端草稿。', 409)
      }
    }
    const db = storage()
    const row =
      revision === 0
        ? await db
            .prepare(
              'INSERT INTO exam_drafts(user_id,packet_id,revision,payload) VALUES(?,?,1,?) ON CONFLICT(user_id,packet_id) DO NOTHING RETURNING revision',
            )
            .bind(owner, packet, payload)
            .first()
        : await db
            .prepare(
              'UPDATE exam_drafts SET payload=?, revision=revision+1 WHERE user_id=? AND packet_id=? AND revision=? RETURNING revision',
            )
            .bind(payload, owner, packet, revision)
            .first()
    if (!row && requestId) {
      const current = await currentDraft(owner, packet)
      if (current && current.revision === revision + 1 && current.payload === payload)
        return reply({ revision: current.revision, replayed: true })
    }
    if (!row) throw new AccessError('另一台设备已更新草稿。请先读取云端草稿，或导出当前作答。', 409)
    return reply(row)
  } catch (error) {
    return fail(error)
  }
}
