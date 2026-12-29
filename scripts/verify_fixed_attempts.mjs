import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
const file = (name) => readFileSync('public/' + name, 'utf8')
let id = 0
const fixture = vm.createContext({ structuredClone, Hub: { id: () => 'fixed-test-' + ++id } })
vm.runInContext(file('study-scoring.js'), fixture)
const A = vm.runInContext(file('fixed-attempts.js') + '\nFixedAttempts', fixture)
const storage = vm.runInContext(file('practice-storage.js') + '\nPracticeStorage', fixture)
const source = JSON.parse(file('bank.json'))
const papers = [...source.papers, ...source.archivedPapers]
const start = Date.parse('2026-10-29T23:59:55Z')
const clean = (raw) => A.normalize(raw, papers)
for (const paper of papers) {
  const p = paper.id,
    questions = paper.sections.flatMap((s) => s.blocks.flatMap((b) => b.questions))
  const ledger = { schema: 1, papers: { [p]: A.empty(paper) }, attempts: [] }
  const s = ledger.papers[p]
  assert.equal(A.submit(ledger, paper, questions), null)
  s.startAt = start
  s.elapsed = 4
  A.edit(s, questions[0].id, questions[0].answer)
  const copy = A.snapshot(ledger, papers, start + 8500)
  assert.equal(s.startAt, start)
  assert.equal(copy.papers[p].elapsed, 12.5)
  assert.equal(copy.papers[p].startAt, null)
  assert.equal(A.elapsed(s, start - 8000), 4)
  assert.equal(A.elapsed(copy.papers[p], start + 86400000), 12.5)
  A.pause(s, { ...paper, duration: 5 }, start + 24 * 60 * 60 * 1000)
  assert.equal(s.elapsed, 300)
  s.startAt = start
  A.pause(s, paper, start + 86400000)
  assert.equal(s.elapsed, paper.duration * 60)
  for (const q of questions) A.edit(s, q.id, q.answer)
  const date = new Date(start).toISOString()
  assert.equal(A.submit(ledger, paper, questions, date).score, 100)
  assert.equal(A.submit(ledger, paper, questions, date).score, 100)
  assert.equal(ledger.attempts.length, 1)
  const original = JSON.stringify(ledger.attempts[0])
  const normalized = storage.decode(JSON.stringify(ledger), clean)
  assert.equal(normalized.papers[p].submitted.score, 100)
  assert.equal(A.submit(normalized, paper, questions).score, 100)
  assert.equal(normalized.attempts.length, 1)
  const first = questions[0]
  assert.equal(A.edit(s, first.id, first.answer), false)
  assert.equal(A.edit(s, first.id, first.answer === 'C' ? 'D' : 'C'), true)
  assert.equal(s.submitted, undefined)
  assert.equal(A.submit(ledger, paper, questions, date).score, 100 - first.points)
  ledger.papers[p] = A.empty(paper)
  for (const q of questions) A.edit(ledger.papers[p], q.id, q.answer)
  assert.equal(A.submit(ledger, paper, questions, date).score, 100)
  assert.equal(new Set(ledger.attempts.map((a) => a.attemptId)).size, 3)
  assert.equal(JSON.stringify(ledger.attempts[0]), original)
  const twice = A.merge(A.merge(normalized, ledger, papers), ledger, papers)
  assert.equal(twice.attempts.length, 3)
  assert.equal(twice.papers[p].submitted.score, 100)
  const imported = structuredClone(ledger)
  imported.attempts[0].elapsed++
  assert.throws(() => A.merge(ledger, imported, papers), /编号/)
  assert.equal(JSON.stringify(ledger.attempts[0]), original)
  for (const change of [
    (l) => l.attempts.push(l.attempts[0]),
    (l) => (l.attempts[0].attemptId = 'invalid'),
    (l) => (l.attempts[1].paperVersion = 'future'),
    (l) => (l.papers[p].cursor = 'gone'),
    (l) => (l.papers[p].flags = [-1]),
    (l) => (l.papers[p].attemptId = 'fixed-new'),
    (l) => (l.papers[p].answers[first.id] = 'Z'),
  ]) {
    const invalid = structuredClone(ledger)
    change(invalid)
    const raw = JSON.stringify(invalid)
    const handle = storage.open({ getItem: () => raw }, 'test', clean)
    assert.equal(handle.value, null)
    assert.equal(handle.raw, raw)
    assert.throws(() => handle.save(ledger))
  }
  const legacy = {
    schema: 1,
    papers: { [p]: { answers: { ...s.answers }, elapsed: 4, submitted: { score: 1 } } },
    attempts: [],
  }
  const old = clean(legacy)
  assert.equal(old.papers[p].submitted.score, 100 - first.points)
  const row = { ...ledger.attempts[0] }
  delete row.attemptId
  const oldHistory = { schema: 1, papers: {}, attempts: [row, row] }
  assert.equal(A.merge(oldHistory, oldHistory, papers).attempts.length, 2)
}
console.log(
  'PASS: ' +
    papers.length +
    ' fixed and archived papers, stable receipts, explicit identical retries, edit forks, reload, cross-day timer caps, backups and conflict refusal.',
)
