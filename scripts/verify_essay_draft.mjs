import vm from 'node:vm'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const source =
  ['draft-slot', 'essay-draft'].map((file) => readFileSync('public/' + file + '.js', 'utf8')).join('\n') +
  '\n;EssayDraft'
const local = new Map()
const storage = (map) => ({
  getItem: (k) => map.get(k) ?? null,
  setItem: (k, v) => map.set(k, v),
  removeItem: (k) => map.delete(k),
})
const blank = () => ({
  schema: 1,
  kind: 'writing',
  schoolId: 'pku',
  title: 'Exercise',
  images: [],
  originalText: '',
  textConfirmed: false,
})
const clone = (value) => JSON.parse(JSON.stringify(value))
function editor(user = 'A', tab = new Map(), record = null) {
  const session = { authenticated: true, userId: user },
    log = []
  const ui = { blank, renderEditor() {}, readDraft() {}, record: null }
  const Hub = {
    id: () => 'essay-id-A',
    busy: false,
    routeToken: 1,
    schoolById: (id) => (id === 'pku' ? { short: 'School' } : null),
    download: (name, data) => log.push(data),
  }
  const ctx = vm.createContext({
    console,
    Hub,
    StudySession: { current: () => session.userId === user },
    PublicApp: { session },
    localStorage: storage(local),
    sessionStorage: storage(tab),
    toast() {},
    history: { replaceState() {} },
    $: () => null,
  })
  const api = vm.runInContext(source, ctx)
  api.attach(ui, record)
  return {
    session,
    tab,
    log,
    Hub,
    ui,
    api,
    write(text) {
      ui.draft.originalText = text
      api.changed(ui)
    },
    state: () => api.state(ui),
  }
}
let first = editor(),
  second = editor()
first.write('Base.')
second.write('Fork.')
assert.equal(first.state().slot.scope, 'local')
assert.equal(second.state().slot.scope, 'tab')
assert.equal(editor('A', second.tab).ui.draft.originalText, 'Fork.')
assert.equal(editor().ui.draft.originalText, 'Base.')
assert.equal(editor('B').ui.draft.originalText, '')
first.session.userId = 'B'
first.write('Do not persist.')
assert.equal(editor().ui.draft.originalText, 'Base.')
first = editor()
let sent
first.Hub.store = async (...args) => {
  sent = clone(args)
  throw Object.assign(Error('missing'), { status: 504 })
}
await first.api.save(first.ui)
first.write('Late changes.')
const recovered = editor()
assert.equal(recovered.ui.draft.originalText, 'Late changes.')
let retried
recovered.Hub.store = async (...args) => {
  retried = clone(args)
  return { id: args[4].id, revision: 1 }
}
recovered.Hub.api = async () => {
  throw Error('optional read failed')
}
await recovered.api.save(recovered.ui)
assert.deepEqual(retried, sent)
assert.equal(recovered.ui.dirty, true)
assert.equal(recovered.ui.record.revision, 1)
assert.equal(recovered.ui.record.payload.originalText, 'Base.')
const record = recovered.ui.record
assert.equal(editor('A', new Map(), record).ui.draft.originalText, 'Late changes.')
assert.equal(editor().ui.draft.originalText, '')
const remote = { ...record, revision: 2, payload: { ...record.payload, originalText: 'Changed remotely.' } }
const conflicted = editor('A', new Map(), remote)
assert.equal(conflicted.state().conflict, true)
assert.equal(conflicted.state().cloud.payload.originalText, 'Changed remotely.')
assert.equal(conflicted.ui.draft.originalText, 'Late changes.')
conflicted.api.separate(conflicted.ui)
assert.equal(conflicted.ui.record, null)
assert.equal(conflicted.ui.draft.previousEssayId, record.id)
assert.equal(conflicted.ui.draft.textConfirmed, false)
assert.equal(editor().ui.draft.originalText, 'Late changes.')
const key = 'hezhi-essay-v1:A:new'
for (const bytes of [
  '{',
  '{}',
  '{"version":42}',
  JSON.stringify({
    version: 1,
    id: null,
    revision: 0,
    draft: blank(),
    pending: { id: 'archive-cross-kind' },
  }),
]) {
  local.set(key, bytes)
  const broken = editor()
  assert.equal(broken.state().slot.blocked, true)
  broken.write('Replacement')
  broken.api.exported(broken.ui, true)
  assert.equal(broken.log[0], bytes)
  assert.equal(local.get(key), bytes)
}
local.delete(key)
const checking = editor()
checking.write('Recheck.')
checking.Hub.store = async () => {
  throw Object.assign(Error('invalid'), { status: 400 })
}
await checking.api.save(checking.ui)
assert.equal(checking.state().pending, null)
assert.equal(editor().ui.draft.originalText, 'Recheck.')
assert.equal(checking.Hub.busy, false)
console.log(
  'PASS: essay ownership, stale tabs, protected originals, retry after reload, edits and conflict fork.',
)
