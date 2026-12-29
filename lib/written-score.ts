import {
  scoringVersion,
  grade,
  gradeFixed,
  hasKey,
  subjective,
  objective,
  type Question,
} from './study-scoring.ts'

// Only new, opted-in submission envelopes use strict validation. Historical
// records stay readable. This checks arithmetic against the supplied practice
// snapshot, not the provenance of a self-authored key or a proctored result.
export function verifyWrittenScore(p: any) {
  const paper = p.packet
  if (p.scoringVersion !== undefined && p.scoringVersion !== scoringVersion)
    throw Error('不支持的评分版本，请更新后重新核对。')
  if (
    !Array.isArray(paper?.blocks) ||
    !paper.blocks.length ||
    paper.blocks.length > 100 ||
    !paper.blocks.every((b: any) => b && Array.isArray(b.questions)) ||
    !Number.isInteger(paper.count) ||
    paper.count < 1 ||
    paper.count > 100 ||
    (paper.schema !== undefined && paper.schema !== p.schema)
  )
    throw Error('试卷题量或结构不完整。')
  const questions: Question[] = paper.blocks.flatMap((b: any) => b.questions)
  const ids = new Set<string>()
  let points = 0
  for (const q of questions) {
    if (
      !q ||
      !Number.isSafeInteger(q.id) ||
      Number(q.id) < 1 ||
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
      !p.manualScores ||
      typeof p.manualScores !== 'object' ||
      Array.isArray(p.manualScores) ||
      Object.keys(p.manualScores).some((id) => !questions.some((q) => String(q.id) === id && subjective(q)))
    )
      throw Error('自评仅适用于本卷主观题。')
  }
  const result =
    p.schema === 1 ? gradeFixed(questions, p.answers) : grade(paper, p.answers, p.manualScores, p.aiGrades)
  for (const [field, value] of Object.entries(result)) {
    if (JSON.stringify(p[field]) !== JSON.stringify(value))
      throw Error('核分结果与作答不符，请保留原稿并重新核对。')
  }
}
