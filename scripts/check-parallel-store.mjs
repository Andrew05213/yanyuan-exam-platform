import assert from 'node:assert/strict'
import { checkReadingBundle } from '../lib/humanities/parallel-bundle.ts'
import { textDigest } from '../lib/humanities/parallel-bundle.ts'
export async function verifyParallelStore({ call, save, db }) {
  const source = await save('alice', 'parallel-s', '同名', 'zh', '第一行\n星、星\n两行')
  const translation = await save('alice', 'parallel-t', '同名', 'ja', '星の\n星。\n第二行')
  const first = { ...source, digest: await textDigest('第一行\n星、星\n两行') }
  const other = { ...translation, digest: await textDigest('星の\n星。\n第二行') }
  const protocol = {
    version: 1,
    mode: 'cross-language',
    workTitle: '测试对照',
    question: '如何标注重复词？',
    selection: '合成样本文字',
    hypothesis: '',
    scope: 'selected',
    limits: '仅测试',
    terms: ['星', 'の'],
    note: '私有记录',
    groups: [
      { source: ['p1'], first: { ids: [], state: 'pending' }, note: '' },
      { source: ['p2'], first: { ids: ['p1', 'p2'], state: 'confirmed' }, note: '一对二' },
    ],
    evidence: [{ side: 0, passage: 'p2', start: 6, quote: '星', role: 'background', comment: '第二次' }],
  }
  const input = {
    ...source,
    action: 'comparisonSave',
    requestId: crypto.randomUUID(),
    protocol,
    documents: [first, other],
  }
  const post = (body) => call('alice', '', body)
  assert.equal((await call('bob', '', input)).status, 404)
  assert.equal((await post({ ...input, requestId: null })).status, 400)
  assert.equal(
    (await post({ ...input, documents: [first, { ...other, digest: 'b'.repeat(64) }] })).status,
    409,
  )
  assert.equal(
    (await post({ ...input, protocol: { ...protocol, evidence: [{ ...protocol.evidence[0], start: 5 }] } }))
      .status,
    400,
  )
  const responses = await Promise.all(Array.from({ length: 4 }, () => post(input)))
  for (const r of responses) assert.equal(r.status, 200, await r.clone().text())
  const results = await Promise.all(responses.map((r) => r.json()))
  const { run, createdAt } = results[0]
  assert.deepEqual([...new Set(results.map((x) => x.run))], [run])
  assert.deepEqual([...new Set(results.map((x) => x.createdAt))], [createdAt])
  assert.equal(results.filter((r) => r.replayed).length, 3)
  assert.equal((await post({ ...input, protocol: { ...protocol, note: 'different' } })).status, 409)
  const saved = await (await call('alice', '?run=' + run)).json()
  assert.equal(saved.kind, 'comparison')
  assert.equal(saved.result.reading.evidence[0].start, 6)
  assert.equal(saved.result.alignments[1].first.parts.length, 2)
  assert.equal((await call('bob', '?run=' + run)).status, 404)
  const archive = await (await call('alice', '?archive=1')).json()
  assert.ok(archive.reports.some((r) => r.id === run && r.documents.length === 2))
  const exportBody = { action: 'comparisonExport', run, confirm: true }
  assert.equal((await post({ ...exportBody, confirm: false })).status, 400)
  assert.equal((await call('bob', '', exportBody)).status, 404)
  const download = await post(exportBody)
  assert.equal(download.status, 200)
  assert.match(download.headers.get('Cache-Control'), /no-store/)
  const bundle = await checkReadingBundle(await download.json())
  assert.equal(bundle.reading.documents[0].metrics[0].count, 2)
  assert.doesNotMatch(JSON.stringify(bundle), /alice|user_id|noteIds/)
  const next = '新文本'
  assert.equal(
    (
      await post({
        ...translation,
        action: 'save',
        metadata: { title: '修改', author: 'QA', source: '测试', tags: '', language: 'ja', format: 'paste' },
        body: next,
      })
    ).status,
    200,
  )
  assert.deepEqual(await (await post(exportBody)).json(), bundle)
  const secondTranslation = { ...other, revision: 2, digest: await textDigest(next) }
  const variant = {
    ...input,
    id: other.id,
    documents: [other, secondTranslation],
    requestId: crypto.randomUUID(),
    protocol: {
      ...protocol,
      mode: 'editions',
      groups: [{ source: ['p1', 'p2'], first: { ids: ['p1'], state: 'confirmed' }, note: '' }],
      evidence: [],
    },
  }
  const editionRun = await (await post(variant)).json()
  assert.ok(editionRun.run)
  assert.equal((await post({ ...variant, action: 'removeRun', run: editionRun.run })).status, 200)
  assert.equal((await post({ ...exportBody, run: editionRun.run })).status, 404)
  assert.equal((await post({ action: 'delete', id: translation.id, revision: 2 })).status, 200)
  assert.equal((await post(exportBody)).status, 404)
  assert.equal((await call('alice', '?run=' + run)).status, 404)
  assert.equal((await post(input)).status, 404)
  assert.equal((await db.prepare('SELECT count(*) n FROM dh_analyses WHERE id=?').bind(run).first()).n, 0)
  console.log(
    'PASS: comparison replay, owner and digest protection, exact positions, immutable revisions, explicit private export, source withdrawal and archive.',
  )
}
