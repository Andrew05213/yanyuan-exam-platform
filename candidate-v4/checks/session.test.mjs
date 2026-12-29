import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { route, verify, drafts, draftSession, newState, lock, grade, finished, restart, toggle } from '../core/session.ts'
const blocks = JSON.parse(readFileSync('public/bank.json')).papers.find((p) => p.id === 'chinese-a-literary')
  .sections[0].blocks
const qs = blocks.flatMap((b) => b.questions)
const seed = () => newState('revA', 'A1')
const answered = () => ({ ...seed(), active: { id: 'A1', answers: { 1: 'C', 6: 'B' }, seconds: 15 } })
const mem = new Map()
const stub = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) }
test('four sandbox views only', () =>
  assert.deepEqual(['', '#paper', '#reader', '#research', '#admin'].map(route), [
    'study',
    'paper',
    'reader',
    'research',
    'study',
  ]))
test('legacy first two blocks without renumbering', () => {
  assert.deepEqual(
    qs.map((q) => q.id),
    [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
  )
  assert.equal(grade(answered().active, qs), 8)
})
test('every keyed answer earns exactly 40 points', () =>
  assert.equal(grade({ answers: Object.fromEntries(qs.map((q) => [q.id, q.answer])) }, qs), 40))
test('empty paper cannot be submitted', () => assert(!finished(lock(seed()))))
test('retry does not duplicate a snapshot', () => {
  const a = lock(answered())
  assert.equal(lock(a).history.length, 1)
  assert.equal(a.history[0].seconds, 15)
})
test('redo requires a distinct identity and retains the original', () => {
  const a = lock(answered())
  assert.equal(restart(a, 'A1'), a)
  const b = restart(a, 'B2')
  assert(!finished(b))
  assert.deepEqual(b.active.answers, {})
  assert.equal(grade(b.history[0], qs), 8)
})
test('flags are reversible', () => assert.deepEqual(toggle(toggle([], 2), 2), []))
test('unknown edition or invalid option is rejected', () => {
  assert(!verify(seed(), 'revB', qs))
  const a = answered()
  a.active.answers[2] = '?'
  assert(!verify(a, 'revA', qs))
})
test('namespace separation and stale writer rejection', () => {
  const a = drafts(stub, 'a', 'revA', qs),
    b = drafts(stub, 'b', 'revA', qs)
  const first = a.write(answered())
  assert.equal(a.load().rev, 1)
  assert.equal(b.load(), null)
  assert.throws(() => a.write(seed()), /conflict/)
  assert.deepEqual(a.load(), first)
})
test('corrupt snapshot is not silently overwritten', () => {
  mem.set('bad', '{}')
  assert.throws(() => drafts(stub, 'bad', 'revA', qs).write(seed()))
  assert.equal(mem.get('bad'), '{}')
})
test('quota and write failures are surfaced', () => {
  assert.throws(
    () =>
      drafts(
        {
          ...stub,
          setItem: () => {
            throw Error('quota')
          },
        },
        'x',
        'revA',
        qs,
      ).write(seed()),
    /quota/,
  )
  assert.throws(() => drafts({ ...stub, setItem: () => {} }, 'x', 'revA', qs).write(seed()), /unconfirmed/)
})
test('changing a locked answer cannot silently change its grade on reload', () => {
  const a = lock(answered())
  assert(verify(a, 'revA', qs))
  a.active.answers[1] = 'A'
  assert(!verify(a, 'revA', qs))
  assert.equal(grade(a.history[0], qs), 8)
})
test('notes and bookmarks stay with the selected row through reload and redo', () => {
  const a = drafts(stub, 'reader', 'revA', qs)
  a.write({ ...lock(answered()), current: 1, pinned: [false, true], notes: ['', '读音待核'] })
  const b = restart(a.load(), 'B2')
  assert.equal(b.current, 1)
  assert.deepEqual(b.notes, ['', '读音待核'])
  assert.deepEqual(b.pinned, [false, true])
})

test('a clock tick reads the latest revision and a failed write preserves the current work', () => {
  const store = drafts(stub, 'live-session', 'revA', qs)
  const session = draftSession(seed(), store)
  let reads = 0
  const leave = session.subscribe(() => { reads++ })
  session.update(answered())
  session.update(old => ({ ...old, active: { ...old.active, seconds: old.active.seconds + 1 } }))
  assert.equal(reads, 2)
  assert.equal(session.snapshot().value.rev, 2)
  assert.equal(store.load().active.seconds, 16)
  leave()
  store.write({ ...store.load(), index: 1 })
  session.update(lock)
  assert.equal(session.snapshot().saved, false)
  assert.equal(session.snapshot().value.history.length, 1)
  assert.equal(store.load().index, 1)
  assert.equal(store.load().history.length, 0)
  assert.equal(reads, 2)
})
