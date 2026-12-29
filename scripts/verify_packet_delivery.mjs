import assert from 'node:assert/strict'
import vm from 'node:vm'
import { readFileSync } from 'node:fs'
const session = { authenticated: true, userId: 'first' }
const entries = new Map()
const store = {
  get length() {
    return entries.size
  },
  key: (i) => Array.from(entries.keys())[i],
  getItem: (key) => entries.get(key) || null,
  setItem: (key, value) => entries.set(key, value),
  removeItem: (key) => entries.delete(key),
}
const source = { kind: 'written', schoolId: 'pku', title: 'Test paper', blocks: [] }
const seen = []
const location = { hash: '#studio' }
let i = 0,
  allowed = true
const Hub = {
  id: () => 'packet-' + ++i,
  routeToken: 0,
  busy: false,
  validatePacket: (p) => assert.equal(p.kind, 'written'),
  renderPacket: () => seen.push('rendered'),
}
const ctx = vm.createContext({
  Hub,
  location,
  PublicApp: { session },
  StudySession: { current: () => allowed },
  $: () => null,
  sessionStorage: store,
  structuredClone,
  toast: (msg) => seen.push(msg),
  document: { getElementById: () => null },
})
const load = () =>
  vm.runInNewContext(readFileSync('public/packet-delivery.js', 'utf8') + '\nPacketDelivery', { ...ctx })
let delivery = load()
let finish
Hub.store = async () =>
  new Promise((resolve) => {
    finish = resolve
  })
const old = delivery.create(source)
Hub.routeToken++
Hub.packet = { id: 'another' }
location.hash = '#writing'
finish({ id: 'packet-1', revision: 1 })
await old
assert.deepEqual(Hub.packet, { id: 'another' })
assert.equal(location.hash, '#writing')
assert.equal(entries.size, 0)
Hub.store = async () => {
  throw Error('offline')
}
await delivery.create(source)
assert.equal(Hub.packet.id, 'packet-2')
assert.equal(Hub.packetMeta.revision, 0)
assert.equal(entries.size, 1)
delivery = load()
session.userId = 'second'
assert.equal(delivery.restore('packet-2'), false)
session.userId = 'first'
allowed = false
assert.equal(delivery.restore('packet-2'), false)
allowed = true
assert.equal(delivery.restore('packet-2'), true)
const saved = Hub.packet
let times = 0
Hub.store = (kind, school, title, body, meta) => {
  times++
  assert.equal(body, saved)
  assert.equal(meta.id, 'packet-2')
  return new Promise((resolve) => {
    finish = resolve
  })
}
const button = { disabled: false, isConnected: true }
const saving = delivery.retry(button)
await delivery.retry(button)
assert.equal(times, 1)
Hub.routeToken++
Hub.packet = { id: 'unrelated' }
Hub.packetMeta = { id: 'unrelated', revision: 1 }
finish({ id: 'packet-2', revision: 1 })
await saving
assert.equal(Hub.packetMeta.id, 'unrelated')
assert.equal(entries.size, 0)
assert.equal(seen.length, 0)
Hub.store = async () => {
  throw Error('offline')
}
await delivery.create(source, () => false)
assert.equal(Hub.packet.id, 'unrelated')
assert.equal(entries.size, 1)
assert.equal(load().restore('packet-3'), true)
session.authenticated = false
await delivery.create(source)
assert.equal(entries.size, 1)
assert.equal(Hub.packet.id, 'packet-4')
console.log(
  'PASS: paper recovery after reload, independent identities, stale route completion, duplicate clicks, failed requests and guest memory only.',
)
