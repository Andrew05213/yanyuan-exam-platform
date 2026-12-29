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
  showImages(history) {
    this.history = history
  },
  showStagedImages(props) {
    this.staged = props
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
assert.equal(ui.history, true)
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

// A lost response for page 2 must never re-send page 1. An upload that
// returns after a switch or editor close cannot attach to the new draft.
state.active=true
ui.draft={images:[],originalText:'Keep',textConfirmed:true}
let fileCounter=0
hub.id=()=> 'asset-'+(++fileCounter)
const revoked=[]
ctx.URL={createObjectURL:f=>'blob:'+f.name,revokeObjectURL:u=>revoked.push(u)}
const files=['one','two'].map(name=>({name,type:'image/png',size:12}))
const attempts=[]
session.request=async(path,options)=>{
 assert.equal(path,'/api/attachments')
 const id=options.headers['X-Hezhi-Upload-Id']
 attempts.push([id,options.body.name])
 if(attempts.length===2)throw Error('Lost response')
 return {ok:true,json:async()=>({id,size:12})}
}
api.prepare(files)
assert.equal(ui.staged.items.length, 2)
assert.equal(ui.staged.items[0].src, 'blob:one')
assert.equal(ui.staged.items[1].mime, 'image/png')
assert.equal(attempts.length,0)
await api.action('essay-send')
assert.equal(api.blocked(),true)
assert.equal(ui.draft.images.length,1)
assert.equal(ui.staged.retry, true)
assert.equal(ui.staged.items.length, 1)
await api.action('essay-send')
assert.equal(api.blocked(),false)
assert.deepEqual(attempts,[['asset-1','one'],['asset-2','two'],['asset-2','two']])
assert.equal(ui.draft.images.length,2)
assert.equal(ui.staged, null)
assert.equal(ui.draft.textConfirmed,false)
assert.deepEqual(revoked,['blob:one','blob:two'])
api.prepare(files.slice(0,1))
let release
session.request=()=>new Promise(resolve=>{release=resolve})
const upload=api.action('essay-send')
const prior=ui.draft
state.active=false
api.leave()
ui.draft={images:[],originalText:'Another account'}
release({ok:true,json:async()=>({id:'asset-3',size:12})})
await upload
assert.equal(ui.draft.images.length,0)
assert.equal(prior.images.length,2)
assert.equal(api.blocked(),false)
assert.equal(revoked.length,3)
console.log('PASS: photo selection is local, only an unacknowledged page retries, late response cannot cross users.')

await import('./check-essay-snapshot.mjs')
