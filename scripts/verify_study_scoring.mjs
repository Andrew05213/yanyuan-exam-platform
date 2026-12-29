import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import { grade, gradeFixed, objective, scoringVersion, choiceSet } from '../lib/study-scoring.ts'
import { verifyWrittenScore } from '../lib/written-score.ts'
import { buildLearningReport } from '../lib/learning-report.ts'

const ctx = vm.createContext({})
for (const src of ['study-scoring', 'hub-engine', 'workflows-engine']) {
  vm.runInContext(readFileSync('public/' + src + '.js', 'utf8'), ctx)
}
const asJson = (value) => JSON.parse(JSON.stringify(value))
const bank = JSON.parse(readFileSync('public/bank.json', 'utf8'))
assert.equal(bank.papers.length, 3)
let checked = 0
for (const paper of bank.papers) {
  const questions = paper.sections.flatMap((s) => s.blocks.flatMap((b) => b.questions))
  const keys = Object.fromEntries(questions.map((q) => [q.id, q.answer]))
  const sample = { ...paper, kind: 'written', blocks: [{ questions }] }
  assert.deepEqual(gradeFixed(questions, keys), {
    score: 100,
    correct: questions.length,
    answered: questions.length,
    total: questions.length,
  })
  for (const q of questions) {
    const miss = { ...keys, [q.id]: 'ABCD'.split('').find((letter) => letter !== q.answer) }
    const fixed = gradeFixed(questions, miss)
    assert.equal(fixed.score, 100 - q.points)
    assert.deepEqual(asJson(ctx.HubEngine.grade(sample, miss)), fixed)
    assert.deepEqual(asJson(ctx.StudyScoring.gradeFixed(questions, miss)), fixed)
    assert.deepEqual(asJson(ctx.WorkflowEngine.grade(sample, miss)), grade(sample, miss))
    const report = buildLearningReport([
      {
        id: 'unit',
        kind: 'written-attempt',
        updatedAt: '2026-01-01',
        payload: { packet: sample, answers: miss },
      },
    ])
    assert.equal(report.uniqueWrong, 1)
    assert.equal(report.objective.correct, fixed.correct)
    assert.equal(report.objective.answered, fixed.answered)
    checked++
  }
}
const questions = [
  { id: 1, kind: 'mc', answer: 'D', points: 10 },
  { id: 2, kind: 'multiple', answer: 'AC', points: 10 },
  { id: 3, kind: 'indefinite', answer: 'AB', points: 10 },
  { id: 4, kind: 'fill', accepted: ["won't", 'will not'], points: 10 },
  { id: 5, kind: 'order', accepted: ['DBAC'], points: 10 },
  { id: 6, kind: 'translation', points: 25 },
  { id: 7, kind: 'writing', points: 25 },
].map((q) => ({ ...q, stem: 'Question ' + q.id, sourceId: 'unit-' + q.id }))
const packet = {
  schema: 2,
  count: questions.length,
  subject: '英语',
  blocks: [{ text: 'Material', questions }],
}
const answers = { 1: 'D', 2: 'CA', 3: 'A', 4: ' WON’T.  ', 5: 'dbac', 6: 'My text', 7: 'Response' }
const ai = {
  7: {
    answer: 'Response',
    questionIdentity: JSON.stringify({ question: questions[6], material: 'Material' }),
    assessment: { score: 82 },
  },
}
const attempt = (answers, manual, ai) => ({
  schema: 2,
  packet,
  answers,
  manualScores: manual,
  aiGrades: ai,
  scoringVersion,
  ...grade(packet, answers, manual, ai),
})
const first = attempt(answers, { 6: 19 }, ai)
assert.equal(first.objectiveScore, 40)
assert.equal(first.subjectiveScore, 39.5)
assert.equal(first.total, 79.5)
assert.equal(first.correct, 4)
assert.deepEqual(
  asJson(ctx.WorkflowEngine.grade(packet, answers, { 6: 19 }, ai)),
  grade(packet, answers, { 6: 19 }, ai),
)
verifyWrittenScore(first)
assert.throws(() => verifyWrittenScore({ ...first, total: 100 }), /核分/)
assert.throws(() => verifyWrittenScore({ ...first, answers: { ...answers, 2: 'AA' } }), /选项/)
assert.throws(() => verifyWrittenScore({ ...first, answers: { ...answers, 41: 'C' } }), /题号/)
assert.throws(() => verifyWrittenScore({ ...first, scoringVersion: 27 }), /版本/)
assert.throws(() => grade(packet, answers, { 6: '  ' }, ai), /超出/)
assert.equal(choiceSet('AAC'), null)
assert.equal(grade(packet, answers).total, null)
assert.equal(grade(packet, { ...answers, 7: 'Changed' }, { 6: 19 }, ai).total, null)
assert.equal(
  grade({ ...packet, blocks: [{ text: 'Changed', questions }] }, answers, { 6: 19 }, ai).total,
  null,
)
assert.equal(objective({ id: 1, points: 1, kind: 'fill', accepted: ['x', '1/2'] }, 'X', '数学'), false)
assert.equal(objective({ id: 1, points: 1, kind: 'fill', accepted: ['x', '1/2'] }, ' 1/2 ', '数学'), true)
assert.equal(objective({ id: 1, points: 1, kind: 'fill', accepted: ['2'] }, '2.', '数学'), false)
assert.equal(grade(packet, { 4: '   ' }).details[3].status, '未答')
const repeat = attempt({ ...answers, 3: 'AB', 4: 'wrong', 5: ' ' }, {}, ai)
const rows = [first, repeat].map((payload, i) => ({
  id: 'try-' + i,
  kind: 'written-attempt',
  createdAt: '2026-01-0' + (i + 1),
  updatedAt: '2026-01-0' + (3 - i),
  payload,
}))
const errors = {
  id: 'errors',
  updatedAt: '2026-01-10',
  kind: 'error-set',
  payload: {
    packet,
    sourceAttemptId: 'try-1',
    entries: [
      { qid: 4, question: questions[3] },
      { qid: 5, question: questions[4] },
    ],
  },
}
const review = {
  id: 'review',
  updatedAt: '2026-01-11',
  kind: 'review-attempt',
  payload: { parentId: 'errors', answers: { 4: 'will not', 5: 'abcd' } },
}
const report = buildLearningReport([rows[1], errors, rows[0], review, rows[0]])
assert.deepEqual(report.objective.first, { answered: 5, correct: 4 })
assert.deepEqual(report.objective.repeat, { answered: 4, correct: 3 })
assert.equal(report.objective.unanswered, 1)
assert.equal(report.manualErrorObservations, 0)
assert.equal(report.reviewAnswered, 2)
assert.equal(report.reviewCorrect, 1)
assert.equal(report.subjective.pending, 1)
assert.equal(report.subjective.ai.score, 41)
assert.equal(report.subjective.manual.score, 19)
assert.equal(report.scoringVersion, scoringVersion)
assert.equal(
  buildLearningReport([{ ...rows[0], payload: { ...first, answers: { 2: 'AAA', 3: 'UNKNOWN' } } }])
    .unscorable,
  2,
)
console.log(
  'PASS: all ' +
    checked +
    ' fixed-paper answer positions, specialist and mixed browser grades, Worker validation, first/repeat, review, subjective identity and unscorable history.',
)
