import assert from 'node:assert/strict'
export async function verifyProjectReceipts({ call, db }) {
  const actor = 'project-owner',
    other = 'other-project'
  const create = {
    action: 'create',
    title: '测试',
    question: '待核实的研究问题',
    requestId: crypto.randomUUID(),
  }
  const createOne = (op = create) => call(actor, '', op)
  assert.equal((await createOne({ ...create, requestId: 'bad' })).status, 400)
  const starts = await Promise.all(Array.from({ length: 4 }, () => createOne()))
  const id = starts[0].data.id
  assert.ok(id)
  assert.equal(starts.filter((r) => r.status === 201).length, 1)
  assert.equal(starts.filter((r) => r.status === 200 && r.data.replayed).length, 3)
  assert.equal(new Set(starts.map((x) => x.data.id)).size, 1)
  assert.equal((await createOne({ ...create, title: '同号不同题' })).status, 409)
  const another = await call(other, '', create)
  assert.equal(another.status, 201)
  assert.notEqual(another.data.id, id)
  const item = {
    action: 'bench-hypothesis',
    claim: '尚待验证',
    id,
    revision: 1,
    requestId: crypto.randomUUID(),
  }
  assert.equal((await call(other, '', item)).status, 404)
  const writes = await Promise.all(Array.from({ length: 4 }, () => createOne(item)))
  assert.equal(writes.filter((x) => x.status === 200).length, 4)
  assert.equal(writes.filter((x) => x.data.replayed).length, 3)
  assert.equal((await createOne({ ...item, claim: '同号异文' })).status, 409)
  assert.equal((await createOne({ ...item, revision: 2 })).status, 409)
  const view = (await call(actor, '?id=' + id)).data
  assert.equal(view.project.revision, 2)
  assert.equal(view.workbench.bench.hypotheses.length, 1)
  assert.doesNotMatch(JSON.stringify(view), /createdWith|lastWrite/)
  assert.equal((await createOne()).data.revision, 2)
  assert.equal((await createOne({ ...item, requestId: crypto.randomUUID(), revision: 2 })).status, 200)
  assert.equal((await createOne(item)).status, 409)
  assert.equal(
    (await db.prepare('SELECT count(*) AS n FROM research_projects WHERE owner_id=?').bind(actor).first()).n,
    1,
  )
  console.log(
    'PASS: concurrent private project creation and judgment retry, owner-scoped tokens, conflicting requests and stale parents.',
  )
}
