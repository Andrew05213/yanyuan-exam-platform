import { readFile } from 'node:fs/promises'
import vm from 'node:vm'
import assert from 'node:assert/strict'
const nodes = new Map(
  ['hub-save-attempt', 'hub-save-status', 'hub-draft-state'].map((id) => [
    '#' + id,
    { disabled: false, textContent: '', className: '' },
  ]),
)
const messages = []
const removed = []
let resolveSave
const context = {
  console,
  AbortController,
  setTimeout,
  clearTimeout,
  toast: (s) => messages.push(s),
  $: (s) => nodes.get(s) || null,
  PublicApp: { session: { authenticated: true, userId: 'a' } },
  localStorage: { removeItem: (k) => removed.push(k), setItem: () => {} },
  crypto: globalThis.crypto,
}
context.StudySession = { current: () => true, request: (...args) => context.fetch(...args) }
const local = new Map()
context.localStorage = {
  getItem: (k) => local.get(k) ?? null,
  setItem: (k, v) => local.set(k, v),
  removeItem: (k) => {
    local.delete(k)
    removed.push(k)
  },
}
vm.createContext(context)
for (const name of ['draft-slot', 'oral-clock', 'oral-attempt'])
  vm.runInContext(await readFile('public/' + name + '.js', 'utf8'), context)
vm.runInContext((await readFile('public/hub.js', 'utf8')) + '\nglobalThis.Hub=Hub;', context)
const hub = context.Hub
hub.data = { rubric: [{ max: 100 }] }
hub.timer = { elapsed: 0 }
hub.pauseTimer = () => {}
const draft = {
  key: 'task',
  item: { title: 'test' },
  schoolId: 'pku',
  answer: '初稿',
  audioId: null,
  reflection: '',
  nextStep: '',
  ratings: [''],
  reviewer: 'self',
  referenceSeen: false,
  dirty: true,
  meta: null,
}
hub.draft = draft
hub.store = () =>
  new Promise((resolve) => {
    resolveSave = resolve
  })
const pending = hub.saveAttempt()
draft.answer = '保存时的新修改'
draft.ratings[0] = '90'
resolveSave({ id: 'one', revision: 1 })
await pending
assert.equal(draft.dirty, true)
assert.equal(removed.length, 0)
assert.match(nodes.get('#hub-save-status').textContent, /再次保存/)
hub.oralUploading = true
await hub.saveAttempt()
assert.match(messages.at(-1), /等待上传/)
hub.oralUploading = false
hub.oralRecordingDraft = draft
await hub.saveAttempt()
assert.match(messages.at(-1), /结束录音/)
console.log('PASS: oral recording and upload block save; edits during save remain unsaved.')

// A successful replacement preserves the text but requires explicit confirmation.
hub.oralRecordingDraft = null
const priorAudio = 'oral-audio-00000000-0000-4000-8000-000000000001'
const nextAudio = 'oral-audio-00000000-0000-4000-8000-000000000002'
draft.audioId = priorAudio
draft.aiAssessment = { answer: draft.answer }
const storage = local
context.localStorage.setItem = (key, value) => storage.set(key, value)
context.localStorage.getItem = (key) => storage.get(key)
context.document = { querySelector: () => null }
context.fetch = async () => ({
  ok: true,
  json: async () => ({ id: nextAudio, mime: 'audio/webm', size: 500, analysisCompatible: false }),
})
await hub.uploadOralBlob({ size: 500, type: 'audio/webm' }, draft, nextAudio)
assert.equal(draft.audioId, nextAudio)
assert.equal(draft.answer, '保存时的新修改')
assert.equal(draft.answerNeedsReview, true)
assert.equal(draft.aiAssessment, undefined)
assert.match(draft.audioFormatIssue, /可回放/)
const restored = { key: draft.key }
hub.restoreOralDraft(restored)
assert.equal(restored.answerNeedsReview, true)
assert.equal(restored.audioId, nextAudio)
assert.equal(restored.audioFormatIssue, draft.audioFormatIssue)
await hub.click({ target: { closest: () => ({ dataset: { hub: 'confirm-oral-answer' } }) } })
assert.equal(draft.answerNeedsReview, false)
assert.equal(JSON.parse(storage.get(hub.oralDraftKey(draft))).answerNeedsReview, false)
console.log(
  'PASS: replacement preserves text, clears its old grade and restores the review gate and format hint.',
)
