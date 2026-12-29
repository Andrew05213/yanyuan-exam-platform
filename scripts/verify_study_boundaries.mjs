// Synthetic fixtures only. Bundle the actual TypeScript contracts in memory,
// without Cloudflare bindings, network calls, model credentials or a database.
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const wrangler = createRequire(require.resolve('wrangler'))
const { build } = require(wrangler.resolve('esbuild'))
const { outputFiles } = await build({
  stdin: {
    resolveDir: process.cwd(),
    contents: [
      'material-contracts', 'exam-import', 'study-contracts', 'review-attempt',
      'written-score', 'grading-contracts', 'learning-report', 'study-store',
      'study-planning/workspace', 'study-planning/preferences', 'admissions/plan',
    ].map((path) => "export * from './lib/" + path + ".ts'").join('\n'),
  },
  bundle: true, format: 'esm', write: false,
  plugins: [{
    name: 'no-worker-bindings',
    setup(builder) {
      builder.onResolve({ filter: /^cloudflare:workers$/ }, () => ({ path: 'worker', namespace: 'empty' }))
      builder.onLoad({ filter: /^worker$/, namespace: 'empty' }, () => ({ contents: 'export const env = {}' }))
    },
  }],
})
const study = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].text).toString('base64'))

const mc = {
  sourceNumber: 18, sourcePage: 3, stem: 'Example?', options: [' A ', 'B', 'C', 'D'],
  answer: 'A', tag: 'fixture', analysis: 'Fixture analysis',
}
const draft = {
  title: 'Synthetic', authorAlias: 'private-alias', subject: '英语', section: 'mc', tier: 'tem4',
  source: 'Synthetic fixture', sourceUrl: '', reason: 'Fixture', rights: 'original',
  shareConfirmed: true, fileIds: [], questions: [mc, { ...mc, sourceNumber: 19 }],
}
const material = study.validateMaterial(draft)
assert.deepEqual(material.payload.questions[0].options, ['A', 'B', 'C', 'D'])
for (const change of [
  { subject: 'constructor' }, { subject: ['英语'] }, { section: 'algebra' }, { tier: 'gaokao' },
  { shareConfirmed: 1 }, { rights: 'private-use' }, { fileIds: [null] }, { questions: [null] },
  { questions: [{ ...mc, options: ['a', 'b', 3, 'd'] }] },
]) assert.throws(() => study.validateMaterial({ ...draft, ...change }))
const row = {
  ...material, id: 'material-1234567890', ownerId: 'private-owner', active: 1, revision: 2,
  payload: JSON.stringify({ ...material.payload, ownerId: 'private-owner', title: 'forged', active: true }),
}
const published = study.publicMaterial(row)
assert.equal(published.authorAlias, '学习者-12345678')
assert.equal(published.title, draft.title)
assert.ok(!JSON.stringify(published).includes('private-'))
assert.equal(study.materialUnits(row).length, 2)
assert.deepEqual(study.materialUnits({ ...row, active: 0 }), [])
const gap = {
  ...draft, section: 'gap-seven', text: '[1] [2] [3] [4] [5]',
  questions: [{ ...mc, kind: 'order', paragraphs: Object.fromEntries([...('ABCDEFG')].map((x) => [x, x])), accepted: ['CEBAD'] }],
}
assert.equal(study.validateMaterial(gap).payload.questions[0].accepted[0], 'CEBAD')
assert.throws(() => study.validateMaterial({ ...gap, questions: [{ ...gap.questions[0], accepted: ['ABCDEE'] }] }))

const group = { ...draft, locator: 'page 3', section: 'cloze', text: 'First [1], then [2].' }
const groups = study.groups([group], draft)
const file = {
  id: 'fixture', revision: 3, source: 'fixture', filename: 'fixture.pdf', sha256: 'synthetic', source_url: '',
  payload: JSON.stringify({ approved: true, groups: [{ ...groups[0], pdfPages: ['private OCR'] }] }),
}
const items = study.units(file)
assert.equal(items.length, 1)
assert.deepEqual(items[0].questions.map((q) => [q.originalNumber, q.sourceNumber, q.sourcePage]), [[18, 1, 3], [19, 2, 3]])
assert.ok(!JSON.stringify(items).includes('private OCR'))
assert.deepEqual(study.units({ ...file, payload: JSON.stringify({ approved: 'false', groups }) }), [])
for (const change of [{ sourcePage: 121 }, { sourceNumber: 19 }, { options: ['a', ' a', 'b', 'c'] }])
  assert.throws(() => study.groups([{ ...group, questions: [{ ...mc, ...change }, draft.questions[1]] }], draft))
console.log('PASS: material privacy, question types, imported page and answer positions, draft isolation.')

const oldQuestion = { id: 7, kind: 'mc', answer: 'A', stem: 'Legacy question without points' }
const parent = {
  kind: 'error-set', schoolId: 'pku',
  payload: { packet: { subject: '英语' }, entries: [{ qid: 7, question: oldQuestion, correct: 'A' }] },
}
const review = {
  schema: 1, reviewVersion: 1, scoringVersion: 1, reviewedAt: '2026-01-01T00:00:00Z',
  answers: { 7: 'A' }, correct: 1, answered: 1, total: 1,
  packet: { subject: '英语', blocks: [{ questions: [oldQuestion] }] },
}
study.verifyReviewAttempt(parent, review, 'pku')
assert.throws(() => study.verifyReviewAttempt(parent, review, 'thu'), /本校/)
assert.throws(() => study.verifyReviewAttempt(parent, { ...review, answers: { 7: 1 } }, 'pku'))
assert.throws(() => study.verifyReviewAttempt(parent, { ...review, packet: {} }, 'pku'), /快照/)
study.preserveMistakes(parent.payload, { ...parent.payload, reflection: 'Reflection' })
assert.throws(() => study.preserveMistakes(parent.payload, { ...parent.payload, entries: [] }), /首次/)
const invalid = { id: 'invalid', kind: 'written-attempt', updatedAt: '2026-01-01', payload: { answers: {}, packet: { blocks: [null, { questions: [null, {}, []] }] } } }
assert.equal(study.buildLearningReport([invalid]).objective.answered, 0)
const user = { id: 'fixture-user', legacyOwner: false }
for (const [kind, payload] of [
  ['essay', { images: [null] }], ['review-attempt', { parentId: [123] }], ['oral-attempt', { audioId: 1 }],
]) await assert.rejects(study.checkPrivateReferences(kind, payload, user), { status: 400 })
console.log('PASS: original mistake snapshots, course and school checks, invalid references, historical questions.')

const subjective = { id: 2, points: 20, kind: 'translation', stem: 'Translate' }
const objective = { id: 1, points: 80, kind: 'mc', answer: 'A' }
const payload = {
  packet: { count: 2, schema: 2, subject: '英语', blocks: [{ text: 'Material', questions: [objective, subjective] }] },
  schema: 2, scoringVersion: 1, answers: { 1: 'A', 2: 'Response' }, answered: 2, count: 2, correct: 1,
  objectiveScore: 80, objectiveMax: 80, details: [{ id: 1, status: '正确', score: 80 }],
}
const source = study.gradingSource({ kind: 'written-attempt', payload }, '2')
const mark = { answer: source.answer, questionIdentity: source.questionIdentity, assessment: { score: 80 } }
const graded = study.applyWrittenGrade(payload, '2', mark)
assert.deepEqual(graded.details[0], payload.details[0])
assert.equal(graded.total, 96)
study.verifyWrittenScore(graded)
assert.throws(() => study.verifyWrittenScore({ ...graded, total: 100 }), /核分/)
assert.throws(() => study.validateStudyPayload('written-attempt', graded, payload), /服务端/)
study.validateStudyPayload('written-attempt', graded, graded)
assert.equal(study.applyWrittenGrade({ ...payload, answers: { 2: 'Changed' } }, '2', mark).total, null)
const oral = study.gradingSource({ kind: 'oral-attempt', payload: { answer: 'Evidence' } })
const criteria = ['grammar', 'vocabulary', 'structure', 'depth', 'completion'].map((id) =>
  ({ id, score: 10, reason: 'Reason', improvement: 'Next', evidence: 'Evidence' }))
const feedback = { score: 50, summary: 'Fixture', criteria }
assert.equal(study.validatedGrade(feedback, oral, false).score, 50)
for (const change of [{ evidence: 'Not in answer' }, { id: 'grammar' }, { score: '10' }])
  assert.throws(() => study.validatedGrade({ ...feedback, criteria: [{ ...criteria[1], ...change }, ...criteria.slice(2), criteria[0]] }, oral, false))
assert.throws(() => study.validateStudyPayload('oral-attempt', { aiAssessment: feedback }), /服务端/)
assert.equal(study.reportedUsage({ prompt_tokens: '10' }).inputTokens, null)
console.log('PASS: stale, forged and inconsistent scores, objective conservation, verbatim oral evidence.')

const routine = { id: 'fixture', days: [6, 0], title: 'Test', subject: '日语', track: 'Test', minutes: 15, priority: 1 }
const prefs = study.preferences({ ...study.defaults(), routines: [routine] })
assert.deepEqual(prefs.routines[0].days, [0, 6])
assert.deepEqual(routine.days, [6, 0])
for (const change of [{ budgets: Array(7).fill('30') }, { allowedKinds: ['project', 'project'] }, { routines: [null] }])
  assert.throws(() => study.preferences({ ...prefs, ...change }), { status: 400 })
const today = study.today()
const plan = study.draft(study.empty(today), { budgetMinutes: 20, selected: [], manual: [{ ...routine, id: 'manual-test' }] }, [])
const recorded = study.feedback(plan, { taskId: 'manual-test', status: 'done', actualMinutes: 10 }, undefined)
assert.throws(() => study.draft(recorded, { budgetMinutes: 5, selected: [], manual: [] }, []), { status: 409 })
assert.throws(() => study.feedback(plan, { taskId: 'manual-test', status: 'invalid' }, undefined), { status: 400 })
const admissions = study.assessAdmissions(study.admissionPlan({
  year: 2026, qualification: 'pending', language: '', examRegistration: 'unknown', schoolIds: ['pku'], exams: [],
}))
assert.equal(admissions.results[0].id, 'pku')
assert.ok(!Object.hasOwn(admissions.results[0], 'training'))
console.log('PASS: plan input bounds, protected completed tasks and admissions projections.')
