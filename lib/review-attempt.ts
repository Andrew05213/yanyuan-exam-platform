import { reviewScore, scoringVersion } from './study-scoring.ts'

const equal = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

export function verifyReviewAttempt(
  parent: { kind: string; schoolId: string; payload: any },
  payload: any,
  school: string,
) {
  if (parent.kind !== 'error-set' || parent.schoolId !== school) throw Error('复习记录须来自本校的原错题组。')
  const p = parent.payload
  if (
    payload.reviewVersion !== 1 ||
    payload.scoringVersion !== scoringVersion ||
    payload.schema !== 1 ||
    typeof payload.reviewedAt !== 'string' ||
    !Number.isFinite(Date.parse(payload.reviewedAt))
  )
    throw Error('复习版本或提交时间无效。')
  const score = reviewScore(p.entries, payload.answers, p.packet?.subject)
  if (
    !score.answered ||
    payload.correct !== score.correct ||
    payload.answered !== score.answered ||
    payload.total !== score.total
  )
    throw Error('复习提交与题目核对不符。')
  if (
    !equal(payload.packet, {
      subject: p.packet?.subject,
      blocks: [{ questions: p.entries.map((entry: any) => entry.question) }],
    })
  )
    throw Error('请使用原错题组的题目与答案快照。')
}

export function preserveMistakes(previous: any, next: any) {
  const { reflection: old, ...a } = previous
  const { reflection, ...b } = next
  if (
    (reflection !== undefined && (typeof reflection !== 'string' || reflection.length > 40000)) ||
    !equal(a, b)
  )
    throw Error('首次错题和原卷必须保留。只能补充个人复盘。')
}
