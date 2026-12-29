import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import vm from 'node:vm'
function deferred() {
  let resolve
  const wait = new Promise((r) => (resolve = r))
  return { wait, resolve }
}
let pending = deferred(),
  micRequests = 0,
  closed = 0,
  started = 0,
  storageWrites = 0
function mic() {
  const track = {
    readyState: 'live',
    stop() {
      if (this.readyState === 'live') {
        this.readyState = 'ended'
        closed++
      }
    },
  }
  return { getTracks: () => [track] }
}
let serial = 0
const Hub = {
  id: () => 'oral-audio-test-' + ++serial,
  routeToken: 1,
  draft: { name: 'first' },
  async uploadOralBlob() {
    storageWrites++
  },
}
const nodes = new Map(
  ['hub-oral-audio', 'hub-record-button', 'hub-record-stop', 'hub-audio-status'].map((n) => ['#' + n, {}]),
)
const owners = { authenticated: true, userId: 'test' }
class FakeRecorder extends EventTarget {
  constructor(stream) {
    super()
    this.stream = stream
  }
  start() {
    this.state = 'recording'
    started++
  }
  stop() {
    this.state = 'inactive'
    queueMicrotask(() => {
      this.dispatchEvent(
        Object.assign(new Event('dataavailable'), { data: new Blob(['OggSfixture'], { type: 'audio/ogg' }) }),
      )
      this.dispatchEvent(new Event('stop'))
    })
  }
}
const window = new EventTarget(),
  document = new EventTarget()
const ctx = vm.createContext({
  window,
  document,
  MediaRecorder: FakeRecorder,
  navigator: {
    mediaDevices: {
      getUserMedia() {
        micRequests++
        return pending.wait
      },
    },
  },
  Hub,
  StudySession: { current: () => true },
  PublicApp: { session: owners },
  URL,
  Blob,
  $: (s) => nodes.get(s),
  confirm: () => true,
})
const api = vm.runInContext(readFileSync('public/oral-capture.js', 'utf8') + '\nOralCapture', ctx)
api.attach()
const first = Hub.draft
assert.equal(micRequests, 0)
const delayed = api.start()
assert.equal(Hub.oralPermissionPending, true)
api.leave()
Hub.routeToken++
Hub.draft = { name: 'second' }
pending.resolve(mic())
await delayed
assert.equal(closed, 1)
assert.equal(started, 0)
assert.equal(api.pending(first), null)
pending = deferred()
const recording = api.start()
await api.start()
assert.equal(micRequests, 2)
pending.resolve(mic())
await recording
assert.equal(started, 1)
const second = Hub.draft
assert.equal(Hub.oralRecordingDraft, second)
document.hidden = true
document.dispatchEvent(new Event('visibilitychange'))
Hub.draft = first
await Promise.resolve()
document.hidden = false
assert.equal(Hub.oralRecordingDraft, null)
assert.equal(closed, 2)
assert.equal(api.pending(first), null)
const clip = api.pending(second)
assert.equal(await clip.file.text(), 'OggSfixture')
assert.equal(storageWrites, 0)
const guard = new Event('beforeunload', { cancelable: true })
window.dispatchEvent(guard)
assert.equal(guard.defaultPrevented, true)
Hub.draft = second
const delivered = []
Hub.uploadOralBlob = async (file, d, id) => {
  delivered.push({ file, d, id })
  if (delivered.length === 1) throw Error('temporary')
}
await api.action('send-oral')
assert.equal(api.pending(second), clip)
await api.action('send-oral')
assert.deepEqual(delivered, [
  { file: clip.file, d: second, id: clip.id },
  { file: clip.file, d: second, id: clip.id },
])
assert.equal(api.pending(second), null)
api.choose({ files: [new Blob(['local'])] })
assert.ok(api.pending(second))
owners.userId = 'other'
assert.equal(api.pending(second), null)
api.end()
owners.userId = 'test'
assert.equal(api.pending(second), null)
assert.equal(Hub.oralPermissionPending, false)
const dismissed = new Event('beforeunload', { cancelable: true })
window.dispatchEvent(dismissed)
assert.equal(dismissed.defaultPrevented, false)
console.log(
  'PASS: delayed permission and route change, track release, background stop, local-only playback, unload protection, replay, account changes and cleanup.',
)
