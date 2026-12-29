import assert from 'node:assert/strict'
import { buildLearningReport } from '../lib/learning-report.ts'
const q = { id: 1, sourceId: 'q1', stem: 'test', answer: 'A', tag: '语法', kind: 'mc' },
  packet = { subject: '英语', blocks: [{ questions: [q, { ...q, id: 2, sourceId: 'q2' }] }] }
const rows = [
  {
    id: 'e1',
    kind: 'error-set',
    updatedAt: '2026-01-01',
    payload: { packet, entries: [{ question: q, qid: 1, selected: 'B', correct: 'A' }] },
  },
  { id: 'w1', kind: 'written-attempt', updatedAt: '2026-01-02', payload: { packet, answers: { 1: 'B' } } },
  {
    id: 'r1',
    kind: 'review-attempt',
    updatedAt: '2026-01-03',
    payload: { parentId: 'e1', answers: { 1: 'B' } },
  },
  {
    id: 'r2',
    kind: 'review-attempt',
    updatedAt: '2026-01-04',
    payload: { parentId: 'e1', answers: { 1: 'A' } },
  },
]
const r = buildLearningReport(rows)
assert.equal(r.uniqueWrong, 1)
assert.equal(r.repeatWrong, 1)
assert.equal(r.objectiveObservations, 1)
assert.equal(r.uniqueAnswered, 1)
assert.equal(r.reviewAnswered, 1)
assert.equal(r.reviewCorrect, 1)
assert.equal(r.tags[0].uniqueWrong, 1)
assert.equal(buildLearningReport([]).uniqueWrong, 0)
// A mistake group derived from a visible saved attempt is not a second wrong observation.
const derived = [
  ...rows,
  {
    id: 'derived',
    kind: 'error-set',
    updatedAt: '2026-01-05',
    payload: {
      packet,
      sourceAttemptId: 'w1',
      entries: [{ question: q, qid: 1, selected: 'B', correct: 'A' }],
    },
  },
]
const duplicateSafe = buildLearningReport(derived)
assert.equal(duplicateSafe.manualErrorObservations, buildLearningReport(rows).manualErrorObservations)
assert.equal(duplicateSafe.uniqueWrong, buildLearningReport(rows).uniqueWrong)
console.log(
  'PASS: report deduplicates questions, excludes unanswered items, separates manual errors, uses latest review and handles empty history.',
)

const math = {
  subject: '数学',
  blocks: [
    {
      text: '',
      questions: [
        { id: 1, sourceId: 'm1', stem: '多选', kind: 'multiple', answer: 'AC', tag: '集合', points: 20 },
        { id: 2, sourceId: 'm2', stem: '填空', kind: 'fill', accepted: ['2'], tag: '函数', points: 20 },
        { id: 3, sourceId: 'm3', stem: '证明', kind: 'writing', tag: '证明', points: 30 },
        { id: 4, sourceId: 'm4', stem: '证明2', kind: 'writing', tag: '证明', points: 30 },
      ],
    },
  ],
}
const ai = {
  answer: '解答',
  questionIdentity: JSON.stringify({ question: math.blocks[0].questions[3], material: '' }),
  assessment: { score: 80 },
}
const records = [
  {
    id: 'a',
    kind: 'written-attempt',
    createdAt: '2026-11-01T08:00:00Z',
    updatedAt: '2026-11-20T00:00:00Z',
    payload: {
      packet: math,
      answers: { 1: 'CA', 2: '3', 3: '解答', 4: '解答' },
      manualScores: { 3: 12 },
      aiGrades: { 4: ai },
    },
  },
  {
    id: 'b',
    kind: 'written-attempt',
    createdAt: '2026-11-02T00:00:00Z',
    updatedAt: '2026-11-02T00:00:00Z',
    payload: { packet: math, answers: { 1: 'A', 2: '2' } },
  },
]
const m = buildLearningReport(records.reverse())
assert.deepEqual(m.objective.first, { answered: 2, correct: 1 })
assert.deepEqual(m.objective.repeat, { answered: 2, correct: 1 })
assert.equal(m.objective.unanswered, 2)
assert.equal(m.objective.byKind.multiple.correct, 1)
assert.equal(m.objective.byKind.fill.correct, 1)
assert.equal(m.subjective.manual.score, 12)
assert.equal(m.subjective.ai.score, 24)
assert.equal(m.tags.find((t) => t.tag === '函数').sources[0].id, 'a')
assert.equal(m.tags.find((t) => t.tag === '函数').first.correct, 0)
assert.equal(m.tags.find((t) => t.tag === '函数').repeat.correct, 1)
assert.equal(buildLearningReport([records[0], records[0]]).objective.answered, 2)
assert.equal(
  buildLearningReport([
    { ...records[1], payload: { ...records[1].payload, aiGrades: { 4: { ...ai, answer: 'stale' } } } },
  ]).subjective.ai.count,
  0,
)
console.log(
  'PASS: multi-select, math fill, chronological first/repeat, separate manual and verified AI scores, real source links and deduped records.',
)

const rating = [20, 20, 15, 10, 8],
  review = {
    total: 75,
    dimensions: [20, 25, 15, 20, 15, 5].map((max, i) => ({ max, score: [15, 20, 10, 15, 10, 5][i] })),
    reviewer: '导入批改',
  }
const extraRecords = [
  {
    id: 'oral1',
    kind: 'oral-attempt',
    updatedAt: '2026-11-01',
    payload: {
      item: { type: 'speech', language: 'English' },
      ratings: rating,
      total: 73,
      reviewer: 'self',
      answer: 'actual',
      aiAssessment: { answer: 'actual', assessment: { score: 80 } },
    },
  },
  {
    id: 'oral2',
    kind: 'oral-attempt',
    updatedAt: '2026-11-02',
    payload: {
      ratings: ['', 0, 0, 0, 0],
      total: 0,
      answer: 'new',
      aiAssessment: { answer: 'old', assessment: { score: 90 } },
    },
  },
  {
    id: 'essay1',
    kind: 'essay',
    updatedAt: '2026-11-03',
    payload: { textConfirmed: true, firstReview: review, latestReview: review, reviews: [review, review] },
  },
  {
    id: 'essay2',
    kind: 'essay',
    updatedAt: '2026-11-04',
    payload: { textConfirmed: false, firstReview: review },
  },
]
const perf = buildLearningReport(extraRecords).performance
assert.equal(perf.oralRecords, 2)
assert.equal(perf.oralRated, 1)
assert.equal(perf.oralAIRated, 1)
assert.equal(perf.oral[0].score, 73)
assert.equal(perf.oralAI[1].score, null)
assert.equal(perf.essayRecords, 2)
assert.equal(perf.essayRated, 1)
assert.equal(perf.essay[0].score, 75)
assert.equal(perf.essay[0].latest, 75)
assert.equal(perf.essay[1].score, null)
assert.equal(buildLearningReport([...extraRecords, ...extraRecords]).performance.essayRecords, 2)
assert.ok(!JSON.stringify(perf).includes('"answer"'))
console.log(
  'PASS: distinct oral rubric and transcript AI, locked essay first and latest review, missing grades and metadata-only report.',
)

// Updating an old reflection does not replace the latest actual round.
const editedPrior = rows.map((row) => ({
  ...row,
  createdAt: row.updatedAt,
  updatedAt: row.id === 'r1' ? '2026-12-01' : row.updatedAt,
}))
const linked = buildLearningReport([
  ...editedPrior,
  { id: 'orphan', kind: 'review-attempt', updatedAt: '2026-02-02', payload: { parentId: 'absent' } },
  {
    id: 'set2',
    kind: 'error-set',
    updatedAt: '2026-04-01',
    payload: {
      packet,
      sourceAttemptId: 'old',
      entries: [
        ...rows[0].payload.entries,
        { question: q, qid: 2 },
        { qid: 3, question: { kind: 'unknown' } },
      ],
    },
  },
  {
    id: 'review2',
    kind: 'review-attempt',
    updatedAt: '2026-04-02',
    payload: { parentId: 'set2', answers: { 1: 'C', 3: 'B' } },
  },
])
assert.equal(linked.reviewAnswered, 2)
assert.equal(linked.reviewCorrect, 1)
assert.equal(linked.reviewSummary.total, 4)
assert.equal(linked.reviewSummary.unanswered, 1)
assert.equal(linked.reviewSummary.unscorable, 1)
assert.equal(linked.reviewSummary.unmatched, 1)
assert.deepEqual(
  linked.reviewSummary.history.map((row) => row.id),
  ['review2', 'r2'],
)
assert.equal(linked.derivedOutsideWindow, 1)
assert.equal(linked.manualErrorObservations, 1)
const many = buildLearningReport(
  Array.from({ length: 37 }, (_, i) => ({
    id: 'test' + i,
    kind: 'written-attempt',
    updatedAt: '2026-01-01',
    payload: {
      packet: {
        schema: 2,
        subject: '英语',
        blocks: [{ questions: [{ ...q, sourceId: i + 1, tag: '题' + i }] }],
      },
      answers: { 1: 'B' },
    },
  })),
)
assert.equal(many.tagCount, 37)
assert.equal(many.tags.length, 30)
assert.ok(many.tags.every((t) => t.sources[0].qid === 1))
assert.equal(r.tags[0].sources[0].qid, undefined)
assert.equal(JSON.stringify(many).includes('answers'), false)
console.log(
  'PASS: reflection edits preserve round order, orphaned groups and manual observations are distinct, review denominators reconcile and the displayed list discloses its limit.',
)

const { studyReferences } = await import('../lib/study-references.ts')
const tagged = {
  tag: '物哀',
  subject: '文学口试',
  uniqueWrong: 2,
  sources: [{ id: 'paper1', kind: 'written-attempt' }],
}
assert.equal(studyReferences([tagged])[0].materials[0].id, 'genji')
assert.equal(
  studyReferences([
    { ...tagged, uniqueWrong: 1 },
    { ...tagged, tag: '相似主题' },
  ]).length,
  0,
)
