import assert from 'node:assert/strict'
import vm from 'node:vm'
import { readFileSync } from 'node:fs'
const nodes = new Map()
const $ = (name) => {
  if (!nodes.has(name))
    nodes.set(name, {
      hidden: true,
      innerHTML: '',
      textContent: '',
      value: '',
      scrollIntoView() {},
      insertAdjacentHTML() {},
      focus() {},
    })
  return nodes.get(name)
}
const ui = {
  draft: { images: [{ id: 'page1' }, { id: 'page2' }], originalText: 'Handwritten', textConfirmed: true },
  readDraft() {},
  imagesHTML() {
    return ''
  },
  loadOCR: async () => {},
  imageUrl: (p) => p.id,
}
const state = { active: true },
  hub = { e: (x) => x, routeToken: 1 }
const session = {
  current: () => state.active,
  request: async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(15) }),
}
const ctx = vm.createContext({
  WritingUI: ui,
  StudySession: session,
  Hub: hub,
  EssayDraft: { display() {}, changed() {} },
  WritingWorkspace: { count: () => "1 个英文词" },
  PublicApp: { session: { userId: 'A', authenticated: true } },
  document: { querySelectorAll: () => [] },
  location: { hash: '#writing' },
  $,
  AbortController,
  confirm: () => true,
  setTimeout,
  clearTimeout,
})
const api = vm.runInContext(readFileSync('public/essay-photos.js', 'utf8') + '\n;EssayPhotos', ctx)
const original = JSON.stringify(ui.draft)
let terminated = 0,
  recognized = 0
const result = { data: { text: 'one', confidence: 97, blocks: [] } }
ui.createOCRWorker = async () => ({
  recognize: async () => {
    if (++recognized === 2) throw Error('second page unavailable')
    return result
  },
  terminate() {
    terminated++
  },
})
await api.action('ocr-essay')
assert.equal(JSON.stringify(ui.draft), original)
assert.equal(terminated, 1)
assert.equal(api.blocked(), false)
let fulfill
ui.createOCRWorker = async () => ({
  recognize: () =>
    new Promise((resolve) => {
      fulfill = resolve
    }),
  terminate() {
    terminated++
  },
})
const task = api.action('ocr-essay')
while (!fulfill) await new Promise((resolve) => setImmediate(resolve))
api.action('cancel-ocr')
await task
fulfill(result)
assert.equal(terminated, 2)
assert.equal(JSON.stringify(ui.draft), original)
assert.equal(api.blocked(), false)
ui.createOCRWorker = async () => ({
  recognize: async () => result,
  terminate() {
    terminated++
  },
})
await api.action('ocr-essay')
assert.equal(api.blocked(), true)
assert.equal(terminated, 3)
ui.draft.originalText = 'User edit after OCR'
api.action('essay-ocr-use')
assert.equal(ui.draft.originalText, 'one\n\none')
assert.equal(ui.draft.previousTranscription, 'User edit after OCR')
assert.equal(ui.draft.textConfirmed, false)
api.action('remove-essay-image', { dataset: { index: '1' } })
assert.equal(ui.draft.images.length, 1)
api.action('undo-photo')
assert.equal(ui.draft.images.length, 2)
await api.action('ocr-essay')
ui.draft.originalText = 'Different owner'
state.active = false
api.action('essay-ocr-use')
api.leave()
assert.equal(ui.draft.originalText, 'Different owner')
assert.equal(api.blocked(), false)
console.log(
  'PASS: partial OCR failure, cancellation and late result, preserved edits, undo and account switch.',
)
