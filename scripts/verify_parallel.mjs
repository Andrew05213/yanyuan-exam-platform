import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync, rmSync, copyFileSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { spawnSync } from 'node:child_process'
import { anchor, locateQuote, reviewAnchor, parallelReading } from '../lib/humanities/parallel.ts'
import {
  textDigest,
  computeReading,
  readingBundle,
  checkReadingBundle,
} from '../lib/humanities/parallel-bundle.ts'
const material = async (id, language, body, revision = 1) => ({
  id,
  revision,
  body,
  digest: await textDigest(body),
  metadata: {
    title: '同名资料',
    language,
    author: 'QA',
    translator: '测试',
    source: '隔离样本',
    filename: 'do-not-export',
    noteIds: ['private-annotation'],
  },
  user_id: 'ignored-account',
})
const a = await material(
  'source',
  'zh',
  '序章\r\n\r\n　月月月。\r\n第二问\n' + '隔段\n'.repeat(64) + '𠮷月、月。',
)
const b = await material('translation', 'ja', '月あかり\n第二の問い\n月月月月\n\n𠮷')
const c = await material('another', 'ja', '序\n月。\n月。月。')
const alt = await material('source', 'zh', '月。月。\n序章', 2)
const side = (ids, state = 'confirmed') => ({ ids, state })
const proposal = {
  version: 1,
  mode: 'cross-language',
  workTitle: '合成对读',
  question: '逐字计数能呈现何种差异？',
  hypothesis: '',
  selection: '测试拆分与合并段',
  limits: '合成文本',
  scope: 'selected',
  groups: [
    { source: ['p2'], first: side(['p1', 'p2'], 'suggested'), note: '' },
    { source: ['p3', 'p67'], first: side(['p3']), note: '并段' },
    { source: ['p68'], first: side([], 'pending'), note: '' },
  ],
  terms: ['月', '月月', '𠮷', 'x', '第二问隔段'],
  evidence: [
    {
      side: 0,
      passage: 'p68',
      start: a.body.lastIndexOf('月'),
      quote: '月',
      role: 'counter',
      comment: '重复字只标末次',
    },
    {
      side: 1,
      passage: 'p3',
      start: b.body.lastIndexOf('月'),
      quote: '月',
      role: 'support',
      comment: '仅核对这一处',
    },
  ],
  note: '记录',
}
const run = (patch = {}, docs = [a, b]) => parallelReading(docs, { ...proposal, ...patch })
const result = run()
assert.equal(result.documents[0].selected, 4)
assert.equal(result.documents[0].paragraphCount, 68)
assert.deepEqual(
  result.documents[0].metrics.map((m) => m.count),
  [5, 1, 1, 0, 0],
)
assert.deepEqual(
  result.documents[1].metrics.map((m) => m.count),
  [5, 2, 0, 0, 0],
)
assert.equal(result.status[0].suggested, 1)
assert.equal(result.status[0].confirmed, 1)
assert.equal(result.status[0].pending, 1)
assert.equal(result.evidence[0].prefix.endsWith('𠮷月、'), true)
assert.equal(result.evidence[0].suffix, '。')
const all = run({ scope: 'whole', terms: ['隔段', '𠮷', '序章', '月。'] })
assert.deepEqual(
  all.documents[0].metrics.map((m) => m.count),
  [64, 1, 1, 2],
)
assert.equal(all.documents[0].metrics[0].truncated, true)
assert.equal(all.documents[0].metrics[0].hits.length, 20)
assert.equal(all.documents[1].metrics[1].count, 1)
assert.equal(locateQuote(a, '月月').count, 2)
assert.equal(locateQuote(a, '隔段').candidates.length, 20)
assert.equal(reviewAnchor(result.evidence[0], alt).state, 'ambiguous')
assert.equal(reviewAnchor(result.evidence[0], a).state, 'exact')
assert.equal(reviewAnchor({ ...result.evidence[0], end: 10 }, a).state, 'invalid')
assert.equal(reviewAnchor(result.evidence[0], b).state, 'other')
assert.equal(reviewAnchor(result.evidence[0], await material('source', 'zh', '月', 2)).state, 'candidate')
assert.equal(reviewAnchor(result.evidence[0], await material('source', 'zh', '无', 2)).state, 'missing')
assert.throws(() => anchor(a, 'p68', a.body.indexOf('𠮷') + 1, '𠮷'[1]))
assert.throws(() => anchor(a, 'p68', a.body.indexOf('月'), '月'))
assert.throws(() => anchor(a, 'p2', a.body.indexOf('月'), '错误'))
assert.equal(
  run({ mode: 'editions', evidence: [], groups: [{ source: ['p68'], first: side(['p1']), note: '' }] }, [
    a,
    alt,
  ]).documents[1].revision,
  2,
)
for (const status of ['omission', 'no-equivalent']) {
  const tr = run(
    {
      mode: 'translation-versions',
      evidence: [],
      groups: [{ source: ['p68'], first: side(['p1', 'p3']), second: side([], status), note: '测试说明' }],
    },
    [a, b, c],
  )
  assert.equal(tr.status[1][status], 1)
  assert.equal(tr.documents[2].measured, 0)
}
for (const patch of [
  { mode: 'editions' },
  { groups: [] },
  { question: '' },
  { scope: 'unknown' },
  { terms: ['月', '月'] },
  { terms: [' '] },
  { terms: ['a\nb'] },
  { groups: [...proposal.groups, proposal.groups[0]] },
  { evidence: [{ ...proposal.evidence[0], side: 1 }] },
  { evidence: [{ ...proposal.evidence[0], role: 'unsupported' }] },
  { evidence: [{ ...proposal.evidence[0], passage: 'p1', quote: '序', start: 0 }] },
])
  assert.throws(() => run(patch))
for (const change of [
  { source: [] },
  { source: ['p0'] },
  { source: ['p3', 'p2'] },
  { source: ['p02'] },
  { first: side([]) },
  { first: side(['p1'], 'pending') },
  { first: side(['p1', 'p1']) },
  { first: side([], 'omission') },
  { first: side(['p8']) },
  { first: side(['p2'], 'unknown') },
  { second: side(['p1']) },
])
  assert.throws(() => run({ groups: [{ ...proposal.groups[0], ...change }], evidence: [] }))
assert.throws(() => run({ mode: 'editions' }, [a, a]))
assert.throws(() => run({ mode: 'translation-versions' }, [a, b, a]))
await assert.rejects(computeReading([a, { ...b, body: b.body + '!' }], proposal), /摘要/)
const stamp = { run: 'cmp-' + crypto.randomUUID(), createdAt: '2026-01-01T00:00:00.000Z' }
const packageData = await readingBundle(stamp, [a, b], result)
assert.doesNotMatch(JSON.stringify(packageData), /private-annotation|ignored-account|do-not-export/)
assert.deepEqual(await checkReadingBundle(JSON.parse(JSON.stringify(packageData))), packageData)
for (const tamper of [
  (f) => f.reading.documents[0].metrics[0].count++,
  (f) => (f.sources[0].body += '.'),
  (f) => (f.reading.protocol.groups[1].note += '.'),
  (f) => f.reading.evidence[0].start--,
  (f) => (f.sources[0].metadata.title += '.'),
  (f) => (f.extra = 'no'),
  (f) => (f.checksum = 'bad'),
]) {
  const fake = structuredClone(packageData)
  tamper(fake)
  await assert.rejects(checkReadingBundle(fake))
}
const dir = mkdtempSync(join(tmpdir(), 'hz-check-'))
try {
  for (const file of [
    'scripts/recheck-comparison.mjs',
    'lib/humanities/parallel.ts',
    'lib/humanities/statistics.ts',
    'lib/humanities/parallel-bundle.ts',
  ]) {
    mkdirSync(join(dir, file, '..'), { recursive: true })
    copyFileSync(resolve(file), join(dir, file))
  }
  const target = join(dir, 'comparison.json')
  const cli = () =>
    spawnSync(
      process.execPath,
      ['--experimental-strip-types', join(dir, 'scripts/recheck-comparison.mjs'), target],
      { cwd: dir, encoding: 'utf8', env: {} },
    )
  writeFileSync(target, JSON.stringify(packageData, null, 2))
  const clean = cli()
  assert.equal(clean.status, 0, clean.stderr)
  assert.deepEqual(JSON.parse(clean.stdout).counts, [
    [5, 1, 1, 0, 0],
    [5, 2, 0, 0, 0],
  ])
  writeFileSync(target, JSON.stringify({ ...packageData, checksum: 'invalid' }))
  const broken = cli()
  assert.notEqual(broken.status, 0)
  assert.doesNotMatch(broken.stdout + broken.stderr, /同名资料|月月|隔段/)
} finally {
  rmSync(dir, { recursive: true, force: true })
}
console.log(
  'PASS: versioned evidence, reordered, split and merged paragraphs, Unicode offsets, contested gaps, source changes and independent offline reproduction.',
)
