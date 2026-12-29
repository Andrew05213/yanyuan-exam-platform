import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import { examViews, examRuntime } from './verify_ui_exams.mjs'
const file = (name) => readFileSync('public/' + name, 'utf8')
const read = (name) => JSON.parse(file(name + '.json'))
const hub = read('schools'),
  workflow = read('workflows'),
  bank = read('difficulty')
let enabled = true
let serial = 0
const nodes = new Map()
const field = (id, extra = {}) => nodes.set('#tier-' + id, { textContent: '', ...extra })
const approve = { disabled: false }
field('form', { querySelectorAll: () => [approve], removeAttribute() {}, setAttribute() {} })
field('preview', { hidden: true, scrollIntoView() {}, focus() {} })
field('status')
field('preset-name', { value: 'Test plan' })
const ctx = vm.createContext({
  StudyHome: examRuntime,
  StudyExams: examViews,
  console,
  structuredClone,
  escapeHTML: String,
  $: (selector) => nodes.get(selector),
  document: { getElementById: () => null, querySelector: (selector) => nodes.get(selector) },
  toast() {},
  Hub: {
    id: () => 'preset-' + ++serial,
    e: String,
    routeToken: 1,
    schoolById: (id) => hub.schools.find((s) => s.id === id),
    data: hub,
  },
  StudySession: { current: () => enabled },
  StudyFlow: { data: workflow },
})
for (const name of [
  'study-scoring',
  'hub-engine',
  'workflows-engine',
  'difficulty-engine',
  'studio-workspace',
  'difficulty-ui',
  'community',
])
  vm.runInContext(file(name + '.js'), ctx)
const [engine, ui, app] = vm.runInContext('[DifficultyEngine,TierStudio,PublicApp]', ctx)
let n = 0
for (const school of hub.schools)
  for (const subject of school.subjects) {
    const settings = engine.defaults(subject, school.id, bank, workflow.profiles)
    const stock = engine.inventory(bank, settings)
    for (const row of settings.rows) {
      assert.deepEqual(
        Array.from(stock(row), (unit) => unit.id),
        Array.from(engine.available(bank, settings, row), (unit) => unit.id),
      )
    }
    for (const random of [0.2, 0.6, 0.9]) {
      const p = engine.preview(bank, settings, {}, () => random)
      assert.equal(p.error, '', school.id + ' ' + subject + ' ' + p.error)
      const paper = engine.confirmPacket(bank, settings, hub, {}, p.confirmation)
      const units = JSON.parse(p.confirmation.content)
      assert.deepEqual(
        Array.from(paper.blocks, (u) => u.id),
        units.map((u) => u.id),
      )
      assert.equal(paper.count, p.count)
      assert.equal(
        paper.blocks.flatMap((b) => b.questions).reduce((sum, q) => sum + q.points, 0),
        100,
      )
      assert.ok(!paper.title.startsWith(school.short + ' · ' + school.short))
      assert.throws(
        () =>
          engine.confirmPacket(bank, { ...settings, minutes: settings.minutes + 1 }, hub, {}, p.confirmation),
        /配置/,
      )
      n++
    }
  }
const c = engine.defaults('英语', 'pku', bank, workflow.profiles)
c.rows = [{ section: 'mc', tier: 'any', count: 3 }]
c.excludeAttempted = true
const proof = engine.preview(bank, c, {}, () => 0.4).confirmation
const chosen = JSON.parse(proof.content)[0]
const edited = structuredClone(bank)
edited.items.find((item) => item.id === chosen.id).questions[0].stem += ' (updated)'
assert.throws(() => engine.confirmPacket(edited, c, hub, {}, proof), /材料或题目/)
assert.throws(
  () => engine.confirmPacket(bank, c, hub, { attemptedIds: [chosen.questions[0].sourceId] }, proof),
  /变化|请调整/,
)
assert.throws(() => engine.confirmPacket(bank, c, hub, {}, null), /重新核对/)
function deferred() {
  let resolve, reject
  const done = new Promise((yes, no) => {
    resolve = yes
    reject = no
  })
  return { done, resolve, reject }
}
ui.data = structuredClone(bank)
ui.config = c
ui.read = () => ui.config
ui.loadPresets = async () => {}
app.session = { authenticated: true, userId: 'one' }
const first = deferred(),
  second = deferred()
ctx.StudyFlow.request = () => first.done
const slow = app.refreshPrivateImports()
ctx.StudyFlow.request = () => second.done
const newer = app.refreshPrivateImports()
second.resolve({ items: [{ importId: 'later' }] })
await newer
first.resolve({ items: [{ importId: 'old' }] })
await assert.rejects(slow, /更新/)
assert.deepEqual(
  ui.data.items
    .filter((i) => i.importId)
    .map((i) => i.importId)
    .join(','),
  'later',
)
ctx.StudyFlow.request = async () => {
  throw Error('catalog unavailable')
}
await assert.rejects(app.refreshPrivateImports(), /unavailable/)
assert.ok(!ui.data.items.some((i) => i.importId))
ctx.StudyFlow.request = async () => ({ items: [] })
const old = deferred()
ui.state = () => old.done
const loading = ui.preview()
assert.equal(approve.disabled, true)
ui.invalidate()
ui.state = async () => ({})
await ui.preview()
assert.equal(approve.disabled, false)
assert.equal(nodes.get('#tier-preview').hidden, false)
assert.match(nodes.get('#tier-preview').innerHTML, /data-tier-action="generate"/)
const confirmed = ui.confirmation
assert.ok(confirmed)
old.reject(Error('delayed error'))
await loading
assert.equal(ui.confirmation, confirmed)
assert.ok(!nodes.get('#tier-status').textContent.includes('delayed'))
const wait = deferred()
let sends = 0
ctx.Hub.createPacket = () => {
  sends++
}
ui.state = () => wait.done
const generation = ui.generate()
ctx.Hub.routeToken++
wait.resolve({})
await generation
assert.equal(sends, 0)
ui.state = async () => ({})
await ui.preview()
c.minutes++
await ui.generate()
assert.equal(sends, 0)
assert.equal(ui.reviewed, null)
const calls = []
ctx.Hub.store = async (kind, schoolId, title, payload, meta) => {
  calls.push(JSON.stringify({ payload, meta }))
  if (calls.length === 1) throw Error('lost preset receipt')
  return { ...meta, revision: 1 }
}
await ui.savePreset()
await ui.savePreset()
assert.equal(calls[0], calls[1])
assert.equal(ui.activePresetId, 'preset-1')
c.minutes++
await ui.savePreset()
assert.notEqual(calls[1], calls[2])
assert.equal(ui.activePresetId, 'preset-2')
enabled = false
await ui.savePreset()
assert.equal(calls.length, 3)
console.log(
  'PASS: ' +
    n +
    ' sampled paper previews match final items and points, edited materials, changed deduplication, inventory races, navigation and preset replay.',
)
