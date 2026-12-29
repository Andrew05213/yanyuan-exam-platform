import {
  scoringVersion,
  grade,
  gradeFixed,
  hasKey,
  subjective,
  objective,
  type Paper,
  type Question,
  type evaluateSubjective,
} from './study-scoring.ts'

import { isList, isRecord, isSafeInteger } from './study-contracts.ts'

type Mark = NonNullable<Parameters<typeof evaluateSubjective>[4]>

export const isAnswers = (value: unknown): value is Record<string, string> =>
  isRecord(value) && Object.values(value).every((answer) => typeof answer === 'string')

export function isMark(value: unknown): value is Mark {
  if (!isRecord(value)) return false
  const assessment = value.assessment
  return (
    (value.answer === undefined || typeof value.answer === 'string') &&
    (value.questionIdentity === undefined || typeof value.questionIdentity === 'string') &&
    (assessment === undefined ||
      (isRecord(assessment) && (assessment.score === undefined || typeof assessment.score === 'number')))
  )
}

function isMarkMap(value: unknown): value is Record<string, Mark> {
  return isRecord(value) && Object.values(value).every(isMark)
}

export function isQuestion(value: unknown): value is Question {
  return (
    isRecord(value) &&
    (typeof value.id === 'number' || typeof value.id === 'string') &&
    typeof value.points === 'number' &&
    (value.kind === undefined || typeof value.kind === 'string') &&
    (value.answer === undefined || typeof value.answer === 'string') &&
    (value.accepted === undefined ||
      (isList(value.accepted) && value.accepted.every((item) => typeof item === 'string')))
  )
}

// Historical objective questions can predate point allocations. Preserve
// the original question (and its key order) for subjective mark identities.
export function historicalQuestion(value: unknown): Question | null {
  if (isQuestion(value)) return value
  if (!isRecord(value) || value.points != null) return null
  const question = { ...value, points: 0 }
  return isQuestion(question) ? question : null
}

function isBlock(value: unknown): value is Paper['blocks'][number] {
  return (
    isRecord(value) &&
    (value.text === undefined || typeof value.text === 'string') &&
    isList(value.questions) &&
    value.questions.every(isQuestion)
  )
}

// Only new, opted-in submission envelopes use strict validation. Historical
// records stay readable. This checks arithmetic against the supplied practice
// snapshot, not the provenance of a self-authored key or a proctored result.
export function verifyWrittenScore(p: unknown) {
  if (!isRecord(p) || !isAnswers(p.answers)) throw Error('作答题号或内容不完整。')
  const packet = p.packet
  if (p.scoringVersion !== undefined && p.scoringVersion !== scoringVersion)
    throw Error('不支持的评分版本，请更新后重新核对。')
  if (
    !isRecord(packet) ||
    (packet.subject !== undefined && typeof packet.subject !== 'string') ||
    !isList(packet.blocks) ||
    !packet.blocks.length ||
    packet.blocks.length > 100 ||
    !packet.blocks.every(isBlock) ||
    !isSafeInteger(packet.count) ||
    packet.count < 1 ||
    packet.count > 100 ||
    (packet.schema !== undefined && packet.schema !== p.schema)
  )
    throw Error('试卷题量或结构不完整。')
  const paper: Paper = { subject: packet.subject, count: packet.count, blocks: packet.blocks }
  const questions = paper.blocks.flatMap((block) => block.questions)
  const ids = new Set<string>()
  let points = 0
  for (const q of questions) {
    if (
      !isSafeInteger(q.id) ||
      q.id < 1 ||
      ids.has(String(q.id)) ||
      !Number.isInteger(q.points) ||
      q.points < 1 ||
      q.points > 100
    )
      throw Error('题号或分值无效。')
    ids.add(String(q.id))
    points += q.points
    if (p.schema === 1 && q.kind && q.kind !== 'mc') throw Error('专项卷仅支持单选题。')
    if (subjective(q)) continue
    if (!hasKey(q)) throw Error('客观题答案不完整，无法核分。')
    const a = p.answers[q.id]
    if (a?.trim() && objective(q, a, paper.subject) === null) throw Error('选项不符合题型，请核对作答。')
  }
  if (questions.length !== paper.count || points !== 100 || Object.keys(p.answers).some((id) => !ids.has(id)))
    throw Error('题量、作答题号或试卷总分不匹配。')
  if (p.manualScores !== undefined) {
    if (
      !isRecord(p.manualScores) ||
      Object.keys(p.manualScores).some((id) => !questions.some((q) => String(q.id) === id && subjective(q)))
    )
      throw Error('自评仅适用于本卷主观题。')
  }
  const marks = p.aiGrades ?? {}
  if (!isMarkMap(marks)) throw Error('AI 批改记录不完整。')
  const result =
    p.schema === 1 ? gradeFixed(questions, p.answers) : grade(paper, p.answers, p.manualScores, marks)
  for (const [field, value] of Object.entries(result)) {
    if (JSON.stringify(p[field]) !== JSON.stringify(value))
      throw Error('核分结果与作答不符，请保留原稿并重新核对。')
  }
}
