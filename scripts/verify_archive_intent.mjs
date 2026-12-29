import vm from 'node:vm'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { webcrypto } from 'node:crypto'

const script = readFileSync('public/archive-intent.js', 'utf8') + '\nArchiveIntent'
const session = { authenticated: true, userId: 'example-A' }
const sessionData = new Map()
const enabled = {
  setItem: (k, v) => sessionData.set(k, v),
  getItem: (k) => sessionData.get(k) ?? null,
  removeItem: (k) => sessionData.delete(k),
}
let id = 0
function page(storage = enabled, crypto = webcrypto) {
  return vm.runInNewContext(script, {
    crypto,
    TextEncoder,
    sessionStorage: storage,
    PublicApp: { session },
    StudySession: { current: () => true },
    Hub: { id: (kind) => kind + '-example-' + ++id },
  })
}
const a = { answers: { 2: 'A', 3: 'D' }, text: 'Synthetic practice answer', part: 3 }
const b = { text: a.text, part: 3, answers: { 3: 'D', 2: 'A' } }
const kind = 'legacy-backup'
const first = page()
const [x, y] = await Promise.all([first.open(kind, a), first.open(kind, b)])
assert.equal(x.meta.id, y.meta.id)
assert.equal(JSON.stringify(x.value), JSON.stringify(y.value))
assert.equal(x.createdAt, y.createdAt)
assert.equal(sessionData.size, 1)
assert.ok(!JSON.stringify([...sessionData]).includes('Synthetic'))
assert.ok(!JSON.stringify([...sessionData]).includes('example-A'))
const retry = await page().open(kind, b)
assert.equal(retry.meta.id, x.meta.id)
assert.notEqual((await first.open(kind, { ...a, part: 4 })).meta.id, x.meta.id)
assert.notEqual((await first.open('preset', a)).meta.id, x.meta.id)
session.userId = 'example-B'
assert.equal(x.current(), false)
assert.notEqual((await first.open(kind, a)).meta.id, x.meta.id)
session.userId = 'example-A'
retry.finish()
const fresh = await page().open(kind, b)
assert.notEqual(fresh.meta.id, x.meta.id)
x.finish()
assert.equal((await page().open(kind, a)).meta.id, fresh.meta.id)
for (const limited of [page({}, {}), page({})]) {
  const request = await limited.open(kind, a)
  assert.equal(request.meta.id, (await limited.open(kind, a)).meta.id)
  request.finish()
  assert.notEqual(request.meta.id, (await limited.open(kind, a)).meta.id)
}
session.authenticated = false
await assert.rejects(() => first.open(kind, b), /登录/)
console.log(
  'PASS: canonical archive request keys, delayed acknowledgements, reload, storage denial and owner isolation.',
)
