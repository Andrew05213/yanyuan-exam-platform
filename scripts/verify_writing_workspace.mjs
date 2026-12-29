import assert from 'node:assert/strict'
import vm from 'node:vm'
import { readFileSync } from 'node:fs'
import { resolve } from '../lib/study-navigation.ts'
const read = (name) => readFileSync('public/' + name, 'utf8')
const data = JSON.parse(read('workflows.json'))
const school = JSON.parse(read('schools.json'))
const Hub = {
  school: 'pku',
  schoolById: (id) => school.schools.find((s) => s.id === id),
  e: (v) => String(v || ''),
  page() {},
}
const blank = () => ({ originalText: '', images: [] })
let guests = 0,
  editors = 0
const ui = {
  blank,
  init() {},
  search() {},
  renderEditor() {
    editors++
  },
  renderGuest() {
    guests++
  },
}
const api = vm.runInNewContext(read('writing-workspace.js') + '\n;WritingWorkspace', {
  WritingUI: ui,
  Hub,
  StudyFlow: { data },
  history: { replaceState() {} },
  toast() {},
  EssayDraft: {
    attach() {
      ui.draft = blank()
      ui.dirty = false
    },
    changed() {
      ui.dirty = true
    },
    state() {
      return {}
    },
  },
})
const materials = [...data.writings, ...data.translations]
assert.equal(materials.length, 22)
for (const m of materials) {
  const id = m.materialId,
    q = m.questions[0]
  for (const authenticated of [false, true]) {
    const route = resolve('#writing/' + id, { authenticated })
    assert.equal(route.key, 'writing')
    assert.equal(route.gate, false)
    assert.equal(route.deep, true)
    assert.ok(route.data.includes('writingView'))
    ui.draft = null
    assert.equal(api.topic(id, authenticated), true)
    if (authenticated) {
      assert.equal(ui.draft.materialId, id)
      assert.equal(ui.draft.prompt, [q.stem, q.text].filter(Boolean).join('\n\n'))
      assert.equal(ui.draft.kind, q.kind)
      assert.ok(m.schoolIds.includes(ui.draft.schoolId))
      assert.equal(ui.draft.originalText, '')
      assert.equal(ui.draft.firstReview, undefined)
    } else {
      assert.equal(ui.guestKind, q.kind)
      assert.equal(data[q.kind === 'translation' ? 'translations' : 'writings'][ui.guestIndex].materialId, id)
    }
  }
}
assert.equal(guests, 22)
assert.equal(editors, 22)
assert.equal(api.topic('missing', true), false)
ui.draft.originalText = 'pending'
api.topic(data.writings[0].materialId, true)
assert.equal(ui.draft.originalText, 'pending')
assert.equal(resolve('#writing/unknown/a', { authenticated: true }).unknown, true)
console.log(
  'PASS: guest and member entry points for 6 writing and 16 translation exercises, source text, school and outstanding edits.',
)
