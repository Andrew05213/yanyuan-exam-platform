import assert from 'node:assert/strict'
import { textDigest } from '../lib/humanities/parallel-bundle.ts'
export async function verifyEvidence({ db, call }) {
  const owner = 'proof-owner',
    stamp = new Date().toISOString()
  const source = { kind: 'note', id: 'proof-note' }
  const quote = '月月',
    content = '𠮷' + '月'.repeat(15) + '上弦月。' + '言'.repeat(2500) + '尾注'
  await db
    .prepare('INSERT INTO entries(user_id,id,title,content,updated_at) VALUES(?,?,?,?,?)')
    .bind(owner, source.id, '合成资料', content, stamp)
    .run()
  const create = await call(owner, '', { action: 'create', title: '定位', question: '同一句出现几次？' })
  const id = create.data.id,
    get = async () => (await call(owner, '?id=' + id)).data
  let revision = 1
  const send = (action, fields = {}, uid = owner) => call(uid, '', { action, id, revision, ...fields })
  async function write(action, fields) {
    const r = await send(action, fields)
    assert.equal(r.status, 200, JSON.stringify(r.data))
    revision++
  }
  await write('bench-hypothesis', { claim: '首处可能有不同功能' })
  const initial = await get(),
    hypothesis = initial.workbench.bench.hypotheses[0].id
  const match = { source, quote }
  const inspect = (fields = {}) => send('inspect-evidence', { ...match, ...fields })
  assert.equal((await send('inspect-evidence', match, 'someone-else')).status, 404)
  const page1 = (await inspect()).data
  assert.equal(page1.count, 14)
  assert.equal(page1.next, 12)
  assert.equal(page1.choices[0].start, 2)
  assert.equal(page1.choices[0].prefix, '𠮷')
  const page2 = (await inspect({ page: page1.next })).data
  assert.equal(page2.choices.length, 2)
  assert.equal(page2.next, null)
  assert.equal((await inspect({ quote: '尾注' })).data.choices[0].start, content.indexOf('尾注'))
  assert.equal((await inspect({ page: -1 })).status, 400)
  assert.equal((await inspect({ quote: '' })).status, 400)
  assert.equal((await get()).project.revision, revision)
  const item = { ...match, hypothesis, side: 'background', reason: '检验重复片段', locator: '开头' }
  for (const extra of [{}, { start: 2 }, { start: 0, sourceVersion: page1.version }, { side: 'invented' }])
    assert.equal((await send('bench-evidence', { ...item, ...extra })).status, 400)
  const chosen = { ...item, start: page2.choices[1].start, sourceVersion: page1.version }
  await write('bench-evidence', chosen)
  const judge = { hypothesis, confirmed: true, judgment: '只说明这一段' }
  assert.equal((await send('bench-update-hypothesis', judge)).status, 400)
  const first = (await get()).workbench
  const ev = first.bench.hypotheses[0].evidence[0]
  assert.equal(first.positions[ev.id].status, 'exact')
  assert.equal(ev.span.start, 15)
  assert.match(
    first.positions[ev.id].href,
    /from=15&to=17&digest=[a-f0-9]{64}&noteRevision=\d+#note\/proof-note/,
  )
  const text = '序\n\n𠮷冬星、冬星'
  const digest = await textDigest(text)
  const ptr = { kind: 'text', id: 'source-proof', revision: 1, passage: 'p2' }
  await db.prepare('INSERT INTO dh_content VALUES(?,?,?)').bind(owner, digest, text).run()
  await db
    .prepare('INSERT INTO dh_text_versions VALUES(?,?,?,?,?,?)')
    .bind(owner, ptr.id, 1, digest, JSON.stringify({ title: '合成原文', source: '测试文本' }), stamp)
    .run()
  const attr = { source: ptr, quote: '冬星' }
  const found = (await inspect(attr)).data
  assert.equal(found.count, 2)
  const start = text.lastIndexOf('冬星')
  assert.equal(found.choices[1].start, start)
  await write('bench-evidence', { ...item, ...attr, side: 'support', start, sourceVersion: found.version })
  await write('bench-update-hypothesis', judge)
  const view = (await get()).workbench
  const target = view.positions[view.bench.hypotheses[0].evidence[1].id]
  assert.equal(
    target.href,
    '/humanities?id=source-proof&revision=1&passage=p2&from=' +
      start +
      '&to=' +
      text.length +
      '&digest=' +
      digest,
  )
  await write('bench-evidence', { ...item, side: 'counter', quote: '尾注' })
  assert.equal((await get()).workbench.bench.hypotheses[0].confirmed, false)
  for (const [next, status] of [
    ['月月月', 'ambiguous'],
    ['某处月月', 'candidate'],
    ['从此无相同字样', 'missing'],
  ]) {
    await db
      .prepare('UPDATE entries SET content=?,revision=revision+1 WHERE id=? AND user_id=?')
      .bind(next, source.id, owner)
      .run()
    const bench = (await get()).workbench
    assert.equal(bench.positions[ev.id].status, status)
    assert.deepEqual(bench.bench.hypotheses[0].evidence[0].span, ev.span)
    assert.equal((await send('bench-update-hypothesis', judge)).status, 409)
    assert.equal((await send('bench-evidence', chosen)).status, 409)
  }
  await db
    .prepare('UPDATE dh_content SET body=? WHERE user_id=? AND digest=?')
    .bind('不符', owner, digest)
    .run()
  assert.equal((await inspect(attr)).status, 404)
  assert.equal((await get()).project.revision, revision)
  console.log(
    'PASS: overlapping and repeated quotations, full source paging, exact revision positions, support, objections, background and manual rechecking.',
  )
}
