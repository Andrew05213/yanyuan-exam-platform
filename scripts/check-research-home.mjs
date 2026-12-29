import assert from 'node:assert/strict'
export async function verifyResearchHomeApi({ db, call }) {
  const path = '/api/integration?mode=research-home'
  const owner = 'home-owner',
    other = 'home-other'
  const stamp = '2026-01-11T16:01:17.000Z'
  const seedProject = async (actor, status = 'active', title = '合成课题') => {
    const id = crypto.randomUUID()
    const data = {
      id,
      title,
      ownerId: actor,
      status,
      revision: 1,
      question: '同一段中的译词如何变化？',
      description: 'hidden_description',
      workbench: { draft: 'hidden_report' },
    }
    await db
      .prepare('INSERT INTO research_projects VALUES(?,?,?,?,?,?)')
      .bind(id, actor, JSON.stringify(data), status, 1, stamp)
      .run()
    return id
  }
  const visible = await seedProject(owner)
  await seedProject(other, 'active', 'hidden_other_project')
  await seedProject(owner, 'archived', 'hidden_archived_project')
  const position = async (uid, work, position = 'b') => {
    const payload = {
      schema: 1,
      position,
      passages: [{ id: 'a' }, { id: 'b', original: 'hidden_original', annotation: 'hidden_annotation' }],
    }
    await db
      .prepare('INSERT INTO literature_reading_desks VALUES(?,?,?,?)')
      .bind(uid, work, 2, JSON.stringify(payload))
      .run()
  }
  await position(owner, 'kokoro')
  await position(owner, 'makura')
  await position(owner, 'hojoki', 'missing')
  await position(owner, 'material_removed')
  await position(other, 'kokoro')
  await db
    .prepare("INSERT INTO materials(user_id,id,data,deleted,updated_at) VALUES(?,?,'{}',1,?)")
    .bind(owner, 'material_removed', stamp)
    .run()
  for (const [uid, work, seenAt] of [
    [owner, 'kokoro', stamp],
    [other, 'makura', '2099-01-01T00:00:00.000Z'],
  ]) {
    await db
      .prepare(
        "INSERT INTO workspace_activity(owner_id,kind,target_id,revision,seen_at) VALUES(?,'work',?,0,?)",
      )
      .bind(uid, work, seenAt)
      .run()
  }
  const docs = []
  for (const [id, d] of [
    ['source-a', 'a'],
    ['source-b', 'b'],
  ]) {
    const digest = d.repeat(64)
    await db.prepare("INSERT INTO dh_content VALUES(?,?,'hidden_body')").bind(owner, digest).run()
    await db
      .prepare("INSERT INTO dh_text_versions VALUES(?,?,1,?,'{}',?)")
      .bind(owner, id, digest, stamp)
      .run()
    docs.push({ id, digest, revision: 1 })
  }
  const save = async (id, documents) =>
    db
      .prepare("INSERT INTO dh_analyses VALUES(?,?,?,1,'comparison',?,?)")
      .bind(
        owner,
        id,
        docs[0].id,
        JSON.stringify({ documents, workTitle: '标题 ' + id, reading: { note: 'hidden_evidence' } }),
        stamp,
      )
      .run()
  await save('valid', docs)
  await save('hidden_orphan', [docs[0], { ...docs[1], revision: 2 }])
  await save('hidden_mismatch', [docs[0], { ...docs[1], digest: docs[0].digest }])
  assert.equal((await call(null, path)).status, 401)
  const { body, status, cache } = await call(owner, path + '&owner=' + other)
  assert.equal(status, 200)
  assert.match(cache, /private, no-store/)
  assert.deepEqual(Object.keys(body).sort(), ['comparisons', 'positions', 'projects'])
  assert.deepEqual(body.projects, [
    { id: visible, title: '合成课题', question: '同一段中的译词如何变化？', updatedAt: stamp },
  ])
  assert.deepEqual(
    body.positions.map((p) => [p.workId, p.revision, p.passage, p.ordinal, p.total, p.seenAt]),
    [
      ['kokoro', 2, 'b', 2, 2, stamp],
      ['makura', 2, 'b', 2, 2, null],
    ],
  )
  assert.deepEqual(body.comparisons, [{ id: 'valid', title: '标题 valid', createdAt: stamp }])
  assert.doesNotMatch(JSON.stringify(body), /hidden_/)
  const foreign = (await call(other, path)).body
  assert.equal(foreign.positions[0].seenAt, null)
  assert.equal(foreign.comparisons.length, 0)
  assert.ok(!JSON.stringify(foreign).includes(visible))
  await db.prepare('DELETE FROM dh_text_versions WHERE user_id=? AND text_id=?').bind(owner, docs[1].id).run()
  await db.prepare("UPDATE research_projects SET status='archived' WHERE id=?").bind(visible).run()
  const changed = (await call(owner, path)).body
  assert.deepEqual(changed.comparisons, [])
  assert.deepEqual(changed.projects, [])
  console.log(
    'PASS: research homepage returns private owner metadata only, last opened positions, active questions, verified comparison sources and withdrawal.',
  )
}
