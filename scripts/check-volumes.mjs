import assert from 'node:assert/strict'
import { planBook, splitBook } from '../lib/humanities/chapters.ts'

export async function verifyVolumes({ call, db }) {
  for (const sample of [
    '甲'.repeat(31999) + '𠮷'.repeat(4000),
    '乙'.repeat(31999) + '\r\n未完',
    '测试\r\n'.repeat(60000),
    '丙'.repeat(32000) + '   ',
    '甲\r\n乙\n丙',
    '正文'.repeat(128000),
  ]) {
    const parts = splitBook(sample)
    assert.equal(parts.map((p) => p.body).join(''), sample)
    assert.ok(
      parts.every(
        (p) => !/[\ud800-\udfff]/u.test(p.body) && p.body.length <= 32000 && !p.body.endsWith('\r'),
      ),
    )
  }
  assert.throws(() => splitBook('文'.repeat(256001)))
  assert.throws(() => splitBook('文\0文'))
  assert.throws(() => splitBook('文\ud800'))
  const body = '序\r\n' + '合成测试。'.repeat(4600) + '\n第二章\n' + '本文'.repeat(17000) + '\n尾声'
  const plan = await planBook(body)
  assert.equal(plan.parts.length, 3)
  assert.ok(plan.parts[1].body.startsWith('第二章'))
  const payload = {
    body,
    confirm: true,
    requestId: crypto.randomUUID(),
    parts: plan.parts.map((p) => p.digest),
    version: plan.version,
    digest: plan.digest,
    metadata: {
      title: '测试文档',
      author: 'QA',
      language: 'zh',
      format: 'paste',
      rights: '合成材料',
      source: '测试',
    },
  }
  const owner = 'books-fixture'
  const create = (v, user = owner) => call(user, '?mode=volumes', v)
  const count = async (user) =>
    (await db.prepare('SELECT count(*) AS n FROM dh_text_versions WHERE user_id=?').bind(user).first()).n
  assert.equal((await create({ ...payload, confirm: false })).status, 400)
  assert.equal((await create({ ...payload, body: body + '\n' })).status, 409)
  assert.equal((await create({ ...payload, parts: payload.parts.slice(1) })).status, 409)
  assert.equal(await count(owner), 0)
  const accepted = await Promise.all([create(payload), create(payload)])
  for (const response of accepted) assert.equal(response.status, 200, await response.clone().text())
  const [saved, again] = await Promise.all(accepted.map((r) => r.json()))
  assert.deepEqual(saved, again)
  assert.equal(await count(owner), 3)
  const [one, two, three] = saved.documents
  const read = { action: 'exportVolumes', confirm: true, id: two.id }
  assert.equal((await call('another', '', read)).status, 404)
  assert.equal((await call(owner, '', { ...read, confirm: false })).status, 400)
  const material = await (await call(owner, '', read)).json()
  assert.equal(material.body, body)
  assert.deepEqual(material.items, saved.documents)
  assert.equal(
    (await create({ ...payload, metadata: { ...payload.metadata, source: 'changed' } })).status,
    409,
  )
  const edit = await call(owner, '', {
    ...one,
    action: 'save',
    body: '补校',
    metadata: { ...payload.metadata, tags: '' },
  })
  assert.equal(edit.status, 200)
  assert.deepEqual(await (await call(owner, '', read)).json(), material)
  assert.equal((await call(owner, '', { action: 'delete', id: three.id, revision: 1 })).status, 200)
  assert.equal((await call(owner, '', read)).status, 404)
  assert.equal((await create(payload)).status, 409)
  assert.equal(await count(owner), 3)
  assert.equal((await create(payload, 'another')).status, 200)
  assert.equal((await (await call('another', '', read)).json()).body, body)
  console.log(
    'PASS: lossless chapter/line splits, surrogate pairs and CRLF, ordered digests, owner-scoped batch replay, original export and partial deletion.',
  )
}
