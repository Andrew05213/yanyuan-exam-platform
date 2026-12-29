import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
export async function verifyOriginalIntake({ mf, db, call }) {
  const bucket = await mf.getR2Bucket('BUCKET')
  const user = 'file-fixture'
  const upload = (name, body, owner = user) =>
    mf.dispatchFetch('https://study.test/api/humanities?mode=original', {
      method: 'POST',
      headers: { 'oai-authenticated-user-id': owner, 'X-File-Name': encodeURIComponent(name) },
      body,
    })
  const size = async () => (await bucket.list({ prefix: 'humanities/' })).objects.length
  const start = await size()
  const replay = await Promise.all([0, 1, 2, 3].map(() => upload('卷一.txt', '秋月')))
  const ids = await Promise.all(replay.map((r) => r.json()))
  assert.equal(new Set(ids.map((o) => o.id)).size, 1)
  assert.equal(ids.filter((o) => o.replayed).length, 3)
  assert.equal(await size(), start + 1)
  const [file] = ids
  const read = await call(user, '?original=' + file.id)
  assert.equal(await read.text(), '秋月')
  assert.match(read.headers.get('Content-Disposition'), /attachment/)
  assert.match(read.headers.get('Cache-Control'), /no-store/)
  assert.equal((await call('unrelated', '?original=' + file.id)).status, 404)
  const sha = (text) => createHash('sha256').update(text).digest('hex')
  const oldId = 'research-file-' + sha(JSON.stringify([user, sha('old'), 'old.txt']))
  const key = 'humanities/' + oldId
  await bucket.put(key, 'old')
  await db
    .prepare(
      "INSERT INTO attachments (id,owner_id,object_key,filename,mime,size,created_at) VALUES(?,?,?,'old.txt','text/plain; charset=utf-8',3,'legacy')",
    )
    .bind(oldId, user, key)
    .run()
  const old = await (await upload('old.txt', 'old')).json()
  assert.equal(old.replayed, true)
  assert.equal(old.id, oldId)
  assert.equal(await (await call(user, '?original=' + oldId)).text(), 'old')
  await db
    .prepare(
      `INSERT INTO attachments(id,owner_id,object_key,filename,mime,size,created_at)
   SELECT 'limit-'||key,?,'humanities/limit-'||key,'stub','text/plain',1,'fixture' FROM json_each(?)`,
    )
    .bind(user, JSON.stringify(Array(97).fill(0)))
    .run()
  const outcomes = await Promise.all(['left', 'right', 'last'].map((x) => upload(x + '.txt', x)))
  assert.deepEqual(outcomes.map((x) => x.status).sort(), [200, 409, 409])
  assert.equal(await size(), start + 3)
  assert.equal((await upload('old.txt', 'old')).status, 200)
  for (const bad of ['bad', 'longer']) {
    await bucket.put(key, bad, { customMetadata: { hezhiContent: sha('old') } })
    const invalid = await call(user, '?original=' + oldId)
    assert.equal(invalid.status, 409)
    assert.ok(!(await invalid.text()).includes(bad))
    assert.equal((await upload('old.txt', 'old')).status, 409)
    assert.equal(await (await bucket.get(key)).text(), bad)
    assert.equal((await call('unrelated', '?original=' + oldId)).status, 404)
  }
  await bucket.delete(key)
  assert.equal((await call(user, '?original=' + oldId)).status, 404)
  assert.equal((await upload('old.txt', 'old')).status, 503)
  const doc = {
    id: 'once',
    revision: 0,
    requestId: crypto.randomUUID(),
    action: 'save',
    metadata: {
      fileId: file.id,
      title: '测试',
      source: '测试',
      language: 'zh',
      author: '',
      tags: '',
      format: 'txt',
    },
    body: '秋月',
  }
  const first = await Promise.all(Array.from({ length: 4 }, () => call(user, '', doc)))
  for (const r of first) assert.equal(r.status, 200, await r.clone().text())
  const receipts = await Promise.all(first.map((x) => x.json()))
  assert.equal(receipts.filter((x) => x.replayed).length, 3)
  assert.deepEqual([...new Set(receipts.map((x) => x.digest))], [sha(doc.body)])
  assert.equal((await call(user, '', { ...doc, requestId: 'bad' })).status, 400)
  assert.equal((await call(user, '', { ...doc, body: '其他' })).status, 409)
  assert.equal((await call(user, '', { ...doc, metadata: { ...doc.metadata, title: '其他' } })).status, 409)
  assert.equal((await call(user, '', { ...doc, revision: 1 })).status, 409)
  assert.equal(
    (await call(user, '', { ...doc, revision: 1, requestId: crypto.randomUUID(), body: '后续编辑' })).status,
    200,
  )
  const late = await (await call(user, '', doc)).json()
  assert.equal(late.revision, 1)
  assert.equal(late.latest, 2)
  assert.equal(late.replayed, true)
  assert.equal((await call('unrelated', '', doc)).status, 404)
  assert.equal(
    (await db.prepare('SELECT count(*) n FROM dh_content WHERE user_id=?').bind(user).first()).n,
    2,
  )
  console.log(
    'PASS: immutable original files, old deterministic references, concurrent R2 quota, text receipts, late replay and attachment owner isolation.',
  )
}
