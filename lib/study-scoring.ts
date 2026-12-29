// The same source runs in the Worker, in reports and as a dependency-free
// browser bundle. Change the version when the scoring semantics change.
export const scoringVersion = 1
type Id = string | number
export type Question = { id: Id; kind?: string; points: number; answer?: string; accepted?: string[] }
type Answers = Record<string, string>
type Manual = Record<string, unknown>
type Mark = { answer?: string; questionIdentity?: string; assessment?: { score?: number } }
type Block = { text?: string; questions: Question[] }
export type Paper = { subject?: string; count: number; blocks: Block[] }
type Detail = { id: Id; status: string; score?: number }
export const subjective = (q: Question) => q.kind === 'writing' || q.kind === 'translation'

export function choiceSet(value: unknown) {
  return typeof value === 'string' && /^[A-D]{1,4}$/.test(value) && new Set(value).size === value.length
    ? [...value].sort().join('')
    : null
}

export function normalize(value: unknown) {
  return String(value ?? '')
    .trim()
    .replace(/[‘’]/g, "'")
    .replace(/\s+/g, ' ')
    .replace(/[.!?。！？，,;；]+$/g, '')
    .toLowerCase()
}

export function hasKey(q: Question) {
  switch (q.kind || 'mc') {
    case 'mc':
      return typeof q.answer === 'string' && /^[A-D]$/.test(q.answer)
    case 'multiple':
    case 'indefinite':
      return choiceSet(q.answer) !== null
    case 'fill':
    case 'order':
      return (
        Array.isArray(q.accepted) &&
        q.accepted.length > 0 &&
        q.accepted.every((x) => typeof x === 'string' && !!x.trim())
      )
    default:
      return false
  }
}

// null means no scorable observation. A missing response earns no points
// on a submitted paper, but is not a wrong answer in a diagnostic report.
export function objective(q: Question, response: unknown, subject?: string): boolean | null {
  if (!hasKey(q) || typeof response !== 'string' || !response.trim()) return null
  switch (q.kind || 'mc') {
    case 'mc':
      return /^[A-D]$/.test(response) ? q.answer === response : null
    case 'multiple':
    case 'indefinite': {
      const actual = choiceSet(response)
      return actual === null ? null : actual === choiceSet(q.answer)
    }
    case 'fill':
    case 'order':
      // Mathematical notation is case-sensitive. Accept only the explicitly
      // supplied alternatives and never normalize operators or trailing dots.
      return q.accepted!.some((a) =>
        subject === '数学' ? a.trim() === response.trim() : normalize(a) === normalize(response),
      )
    default:
      return null
  }
}

export type Evaluation = { source: 'manual' | 'ai'; score: number } | { source: 'pending' | 'invalid' }
export function evaluateSubjective(
  q: Question,
  material: string,
  answer: string,
  manual: unknown,
  mark?: Mark,
): Evaluation {
  if (!Number.isFinite(q.points) || q.points <= 0) return { source: 'invalid' }
  const rating = mark?.assessment?.score
  if (
    mark &&
    answer.trim() &&
    mark.answer === answer &&
    mark.questionIdentity === JSON.stringify({ question: q, material: material || '' }) &&
    typeof rating === 'number' &&
    Number.isInteger(rating) &&
    rating >= 0 &&
    rating <= 100
  )
    return { source: 'ai', score: Math.round(rating * q.points) / 100 }
  if (manual == null || manual === '') return { source: 'pending' }
  if (typeof manual !== 'number' && (typeof manual !== 'string' || !manual.trim()))
    return { source: 'invalid' }
  const score = Number(manual)
  return !Number.isFinite(score) || score < 0 || score > q.points
    ? { source: 'invalid' }
    : { source: 'manual', score }
}

export function gradeFixed(questions: Question[], answers: Answers) {
  let correct = 0,
    score = 0,
    answered = 0
  for (const q of questions) {
    const outcome = objective(q, answers[q.id])
    if (outcome !== null) answered++
    if (outcome) {
      correct++
      score += q.points
    }
  }
  return { score, correct, answered, total: questions.length }
}

export function grade(packet: Paper, answers: Answers, manual: Manual = {}, ai: Record<string, Mark> = {}) {
  let objectiveScore = 0,
    objectiveMax = 0,
    subjectiveScore = 0,
    subjectiveMax = 0,
    pendingSubjective = 0,
    answered = 0,
    correct = 0
  const details: Detail[] = []
  for (const block of packet.blocks)
    for (const q of block.questions) {
      const answer = String(answers[q.id] ?? '')
      if (answer.trim()) answered++
      if (subjective(q)) {
        subjectiveMax += q.points
        const result = evaluateSubjective(q, block.text || '', answer, manual[q.id], ai[q.id])
        if (result.source === 'invalid') throw Error('主观题得分超出本题范围。')
        if (!('score' in result)) {
          pendingSubjective++
          details.push({ id: q.id, status: '待批改' })
        } else {
          subjectiveScore += result.score
          details.push({
            id: q.id,
            status: result.source === 'ai' ? 'AI 已批改' : '已人工评分',
            score: result.score,
          })
        }
        continue
      }
      if (!hasKey(q)) throw Error('客观题答案不完整，无法核分。')
      const good = objective(q, answer, packet.subject)
      objectiveMax += q.points
      if (good) {
        objectiveScore += q.points
        correct++
      }
      details.push({
        id: q.id,
        status: good ? '正确' : answer.trim() ? '待订正' : '未答',
        score: good ? q.points : 0,
      })
    }
  return {
    objectiveScore,
    objectiveMax,
    subjectiveScore,
    subjectiveMax,
    pendingSubjective,
    total: pendingSubjective ? null : objectiveScore + subjectiveScore,
    answered,
    correct,
    count: packet.count,
    details,
  }
}

// A hand-entered mistake set can contain only a subset of a paper. Its
// denominator is this list, never the full paper. Keep unanswered separate.
type ReviewEntry = { qid: Id; question: Question; correct?: string }
export function reviewScore(entries: ReviewEntry[], answers: Answers, subject?: string) {
  if (
    !Array.isArray(entries) ||
    !entries.length ||
    entries.length > 200 ||
    !answers ||
    typeof answers !== 'object' ||
    Array.isArray(answers)
  )
    throw Error('错题组或作答内容不完整。')
  const ids = new Set<string>()
  let correct = 0,
    answered = 0
  const details = entries.map((entry) => {
    const id = String(entry?.qid),
      q = entry?.question
    if (!/^[1-9][0-9]{0,5}$/.test(id) || ids.has(id) || !q || String(q.id) !== id || !hasKey(q))
      throw Error('原始题号或参考答案需要核对。')
    ids.add(id)
    if (
      !['fill', 'order'].includes(q.kind || 'mc') &&
      entry.correct !== undefined &&
      objective(q, entry.correct, subject) !== true
    )
      throw Error('错题记录与原卷答案不一致。')
    const value = Object.hasOwn(answers, id) ? answers[id] : ''
    if (typeof value !== 'string' || value.length > 40000) throw Error('复习答案格式不正确。')
    const result = objective(q, value, subject)
    if (value.trim() && result === null) throw Error('请检查第 ' + id + ' 题的答案格式。')
    if (result !== null) answered++
    if (result) correct++
    return { id, result }
  })
  if (Object.keys(answers).some((k) => !ids.has(k))) throw Error('复习提交包含未报告题号。')
  return {
    correct,
    answered,
    total: entries.length,
    wrong: answered - correct,
    unanswered: entries.length - answered,
    details,
  }
}
