import { reviewScore, scoringVersion } from './study-scoring.ts'

import { isList, isRecord } from './study-contracts.ts'
import { historicalQuestion, isAnswers } from './written-score.ts'

const equal = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

export function verifyReviewAttempt(
  parent: { kind: string; schoolId: string; payload: unknown },
  payload: unknown,
  school: string,
) {
  if (parent.kind !== 'error-set' || parent.schoolId !== school) throw Error('复习记录须来自本校的原错题组。')
  const p = parent.payload
  if (
    !isRecord(payload) ||
    payload.reviewVersion !== 1 ||
    payload.scoringVersion !== scoringVersion ||
    payload.schema !== 1 ||
    typeof payload.reviewedAt !== 'string' ||
    !Number.isFinite(Date.parse(payload.reviewedAt))
  )
    throw Error('复习版本或提交时间无效。')
  if (!isRecord(p) || !isList(p.entries) || p.entries.length > 200 || !isAnswers(payload.answers))
    throw Error('错题组或作答内容不完整。')
  const subject = isRecord(p.packet) && typeof p.packet.subject === 'string' ? p.packet.subject : undefined
  const entries = p.entries.map((entry) => {
    if (
      !isRecord(entry) ||
      (typeof entry.qid !== 'number' && typeof entry.qid !== 'string') ||
      (entry.correct !== undefined && typeof entry.correct !== 'string')
    )
      throw Error('原始题号或参考答案需要核对。')
    const question = historicalQuestion(entry.question)
    if (!question) throw Error('原始题号或参考答案需要核对。')
    return { qid: entry.qid, correct: entry.correct, question, original: entry.question }
  })
  const score = reviewScore(entries, payload.answers, subject)
  if (
    !score.answered ||
    payload.correct !== score.correct ||
    payload.answered !== score.answered ||
    payload.total !== score.total
  )
    throw Error('复习提交与题目核对不符。')
  if (
    !equal(payload.packet, {
      subject,
      blocks: [{ questions: entries.map((entry) => entry.original) }],
    })
  )
    throw Error('请使用原错题组的题目与答案快照。')
}

export function preserveMistakes(previous: unknown, next: unknown) {
  if (!isRecord(previous) || !isRecord(next)) throw Error('错题档案内容不完整。')
  const a = { ...previous }
  delete a.reflection
  const { reflection, ...b } = next
  if (
    (reflection !== undefined && (typeof reflection !== 'string' || reflection.length > 40000)) ||
    !equal(a, b)
  )
    throw Error('首次错题和原卷必须保留。只能补充个人复盘。')
}
