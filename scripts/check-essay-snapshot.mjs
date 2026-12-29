import assert from 'node:assert/strict'
import vm from 'node:vm'
import { readFileSync } from 'node:fs'

const script =
  ['ai-grading', 'essay-review'].map((name) => readFileSync('public/' + name + '.js', 'utf8')).join('\n') +
  '\n;({AIGrading,EssayReview})'
function fixture() {
  const draft = {
    kind: 'writing',
    prompt: 'Test prompt',
    originalText: 'Sample',
    wordLimit: '',
    images: [],
    textConfirmed: true,
  }
  const record = { id: 'essay-snapshot', revision: 2, sourceHash: 'sample' }
  const local = { blocked: false, reads: 0, loads: 0, writes: [], active: true }
  const nodes = new Map()
  const $ = (key) => {
    if (!nodes.has(key)) nodes.set(key, { value: '', textContent: '' })
    return nodes.get(key)
  }
  const ui = {
    draft,
    record,
    dirty: false,
    readDraft() {},
    load() {
      local.loads++
    },
  }
  const ctx = vm.createContext({
    StudySession: { current: () => local.active },
    Hub: { busy: false, routeToken: 1, id: () => 'essay-review-' + crypto.randomUUID() },
    PublicApp: { session: { authenticated: true, userId: 'fixture' } },
    EssayPhotos: { blocked: () => local.blocked },
    WritingUI: ui,
    $,
    StudyFlow: {
      request: (url, body) =>
        new Promise((resolve) => {
          local.writes.push(body)
          local.resolve = resolve
        }),
    },
    sessionStorage: { setItem() {}, removeItem() {} },
    toast() {},
    confirm: () => true,
    document: { querySelector: $, querySelectorAll: () => [] },
  })
  const { AIGrading, EssayReview } = vm.runInContext(script, ctx)
  AIGrading.request = (body) => ctx.StudyFlow.request('', body)
  const grade = () => AIGrading.grade({ dataset: { aiGrade: 'writing' } })
  return { local, ui, grade, send: () => EssayReview.send(ui), $ }
}
for (const edit of ['none', 'photos', 'self-review', 'import', 'revision', 'account']) {
  const f = fixture()
  const promise = f.grade()
  await new Promise((resolve) => setImmediate(resolve))
  assert.equal(f.local.writes[0].expectedRevision, 2)
  if (edit === 'photos') f.local.blocked = true
  if (edit === 'self-review') f.ui.dirty = true
  if (edit === 'import') f.$('#essay-review-json').value = 'unsaved'
  if (edit === 'revision') f.ui.record.revision++
  if (edit === 'account') f.local.active = false
  f.local.resolve({ status: 'succeeded', result: { applied: true } })
  await promise
  assert.equal(f.local.loads, edit === 'none' ? 1 : 0, edit)
}
{
  const f = fixture()
  f.ui.dirty = true
  f.ui.save = async () => {
    f.ui.dirty = false
    f.ui.draft.images.push({ id: 'replacement' })
  }
  await f.grade()
  assert.equal(f.local.writes.length, 0)
}
{
  const f = fixture()
  f.$('#essay-review-json').value = JSON.stringify({
    essayId: 'essay-snapshot',
    expectedRevision: 2,
    sourceHash: 'sample',
    review: { summary: 'test' },
  })
  const pending = f.send()
  f.local.blocked = true
  f.local.resolve({ record: { id: 'essay-snapshot', revision: 3 } })
  await pending
  assert.equal(f.local.loads, 0)
  assert.match(f.$('#essay-review-status').textContent, /照片/)
}
console.log(
  'PASS: late imported and simulated grading responses preserve unsaved work, photos, OCR and the current revision.',
)
