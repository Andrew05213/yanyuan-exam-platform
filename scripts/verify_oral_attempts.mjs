import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
const file = (name) => readFileSync('public/' + name + '.js', 'utf8')
const db = new Map()
function storage(map = new Map()) {
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => map.set(k, v),
    removeItem: (k) => map.delete(k),
  }
}
let seq = 0
function fixture(tab = storage(), owner = 'user-A') {
  const hub = {
    data: { rubric: [{ max: 100 }] },
    id: (kind) => kind + '-synthetic-' + ++seq,
    routeToken: 1,
    totalScore: () => null,
    pauseTimer() {},
    busy: false,
    drafts: new Map(),
  }
  const session = { authenticated: true, userId: owner }
  const context = vm.createContext({
    PublicApp: { session },
    Hub: hub,
    localStorage: storage(db),
    sessionStorage: tab,
    StudySession: { current: () => true },
    $: () => null,
    toast() {},
  })
  const [api, clock, slots] = vm.runInContext(
    ['draft-slot', 'oral-clock', 'oral-attempt'].map(file).join('\n;') +
      '\n;[OralAttempt,OralClock,DraftSlot]',
    context,
  )
  const item = { id: 'q1', title: 'Sample', prepSeconds: 8, answerSeconds: 20 }
  const d = {
    key: api.scope('pku', 'ja', item.id),
    item,
    schoolId: 'pku',
    targetLanguageId: 'ja',
    answer: '',
    reflection: '',
    nextStep: '',
    ratings: [''],
    referenceSeen: false,
  }
  hub.draft = d
  api.restore(d)
  hub.timer = clock.open(d)
  return { api, clock, slots, hub, d, session, tab }
}
const a = fixture()
const { api, clock, hub, d } = a
const standalone = api.scope('pku', 'ja', 'q1')
assert.equal(
  new Set([
    standalone,
    api.scope('pku', 'ja', 'q1', null, { packetId: 'first', index: 1 }),
    api.scope('pku', 'ja', 'q1', null, { packetId: 'second', index: 1 }),
    api.scope('pku', 'ja', 'q1', null, { packetId: 'first', index: 0 }),
    api.scope('pku', 'ja', 'q1', 'example'),
  ]).size,
  5,
)
const start = Date.parse('2026-05-01T23:59:58Z')
const t = hub.timer
clock.start(t, d.item, false, start)
clock.advance(t, d.item, start + 10000)
assert.equal(t.phase, 'answer')
assert.equal(t.remaining, 18)
clock.start(t, d.item, true, start + 11000)
assert.equal(t.remaining, 17)
clock.pause(t, d.item, start + 12000)
assert.equal(t.elapsed, 12)
clock.start(t, d.item, false, start + 15000)
clock.advance(t, d.item, start + 86400000)
assert.equal(t.phase, 'finished')
assert.equal(t.elapsed, 28)
assert.equal(clock.start(t, d.item, true), false)
d.answer = 'response'
d.dirty = true
let first
hub.store = async (...args) => {
  first = args
  throw Error('lost after commit')
}
await api.save()
assert.ok(api.state(d).pending)
d.answer = 'edited later'
api.persist(d)
const b = fixture(a.tab)
assert.equal(b.d.answer, d.answer)
assert.equal(b.hub.timer.phase, 'finished')
let repeated
b.hub.store = async (...args) => {
  repeated = args
  return { id: args[4].id, revision: 1 }
}
await b.api.save()
assert.equal(JSON.stringify(first), JSON.stringify(repeated))
assert.equal(b.d.dirty, true)
assert.equal(b.api.state(b.d).pending, null)
const c = fixture()
assert.equal(c.d.meta.id, first[4].id)
assert.equal(c.d.answer, 'edited later')
c.hub.store = async (...args) => {
  assert.equal(args[4].revision, 1)
  assert.equal(args[3].answer, 'edited later')
  return { id: args[4].id, revision: 2 }
}
await c.api.save()
assert.equal(c.d.dirty, false)
assert.equal(db.size, 0)
let count = 0
c.hub.store = async () => ++count
await c.api.save()
assert.equal(count, 0)
const left = fixture(),
  right = fixture()
left.d.answer = 'newer local draft'
left.api.persist(left.d)
right.d.answer = 'other tab'
right.api.persist(right.d)
assert.equal(right.api.slot(right.d).scope, 'tab')
assert.equal(fixture(right.tab).d.answer, 'other tab')
assert.equal(fixture(left.tab).d.answer, 'newer local draft')
right.api.clear(right.d)
assert.equal(fixture().d.answer, 'newer local draft')
const other = fixture(storage(), 'user-B')
assert.equal(other.d.answer, '')
left.session.userId = 'user-B'
assert.equal(left.api.persist(left.d), false)
assert.equal(left.api.clear(left.d), false)
assert.equal(fixture().d.answer, 'newer local draft')
const broken = '{bad'
db.set(api.storageKey(d), broken)
const stale = fixture()
assert.equal(stale.api.slot(stale.d).blocked, true)
stale.api.persist(stale.d)
stale.api.clear(stale.d)
assert.equal(db.get(api.storageKey(d)), broken)
assert.equal(stale.api.slot(stale.d).original, broken)
db.clear()
const conflict = fixture()
conflict.d.answer = 'different'
conflict.d.dirty = true
conflict.hub.store = async () => {
  throw Object.assign(Error('conflict'), { status: 409 })
}
await conflict.api.save()
assert.equal(conflict.api.state(conflict.d).conflict, true)
const restored = fixture()
assert.equal(restored.api.state(restored.d).conflict, true)
assert.equal(restored.d.answer, 'different')
console.log(
  'PASS: oral run isolation, two-phase timer and sleep bounds, unchanged receipts across reload with concurrent edits, conflict, two-tab forks and protected originals.',
)
