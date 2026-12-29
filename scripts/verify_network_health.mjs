import assert from 'node:assert/strict'
import { entities, relations, sources } from '../app/literature/atlas/network.ts'
import { mainnetEdges, mainnetNodes } from '../app/literature/atlas/star-domain.ts'
import { measureNetworkHealth, networkHealthBaseline } from '../app/literature/atlas/network-health.ts'

const paper = Object.freeze({ id: 'book', title: '样本', url: 'https://example.org/book', locator: '卷上' })
const bibliography = [
  paper,
  { ...paper, id: 'section', locator: '   ' },
  { ...paper, id: 'guide', url: '/literature?entity=guide#relations' },
  { ...paper, id: 'unsafe', url: 'javascript:alert(1)' },
  { ...paper, id: 'invalid', url: 'https://' },
  { ...paper, id: 'untrusted', url: '//example.org/item' },
  { ...paper, id: 'blank', title: '  ' },
]
const ids = (...keys) => keys.map((id) => Object.freeze({ id }))
const edge = (from, to, changes) => Object.freeze({
  from, to, type: '引用', source: 'book', evidence: '定位于样本', status: '有资料支持', ...changes,
})
const sample = (nodes, edges) => measureNetworkHealth(nodes, edges, bibliography)

// A second citation, another relation type and reverse traversal all share
// the same neighbor pair. The loop contributes twice only to the raw degree.
const nodes = Object.freeze(ids('a', 'b', 'c', 'd', 'e', 'f'))
const edges = Object.freeze([
  edge('a', 'b'),
  edge('a', 'b', { source: 'section', locator: '第 3 页', review: 'source-checked' }),
  edge('b', 'a'), edge('a', 'b', { type: '改编' }),
  edge('b', 'c'), edge('c', 'c'), edge('e', 'f'),
])
const health = sample(nodes, edges)
assert.deepEqual(health, {
  nodes: 6, records: 7, distinctRelations: 6, neighborPairs: 3,
  isolated: 1, singleNeighbor: 4, medianNeighbors: 1, meanNeighbors: 1,
  components: 3, largestComponent: 3, meanDegree: 14 / 6,
  sourced: 7, external: 7, located: 7, edgeLocated: 1,
  sourceRate: 1, locatorRate: 1, usableRecords: 7, editorial: 0, pending: 0,
  eligibleRelations: 6, sourceChecked: 1, selfLoops: 1, projections: 0,
})
assert.deepEqual(sample([...nodes].reverse(), [...edges].reverse()), health)
const path = sample(ids('a', 'b', 'c', 'd'), [edge('b', 'a'), edge('b', 'c'), edge('d', 'c')])
assert.equal(path.medianNeighbors, 1.5)
assert.equal(path.largestComponent, 4)
assert.equal(sample(ids('a', 'a|b', 'c', 'b|c'), [edge('a|b', 'c'), edge('a', 'b|c')]).distinctRelations, 2)
const loop = sample(ids('z'), [edge('z', 'z')])
assert.equal(loop.meanDegree, 2)
assert.equal(loop.isolated, 1)
assert.equal(loop.neighborPairs, 0)
assert.equal(sample(ids('a', 'b', 'c'), []).components, 3)
assert.ok(Object.values(sample([], [])).every((value) => value === 0))
assert.throws(() => sample(ids('a', 'a'), []), /实体 ID/)
assert.throws(() => measureNetworkHealth([], [], [paper, paper]), /来源 ID/)
assert.throws(() => sample(ids('a'), [edge('a', 'missing')]), /端点/)
assert.throws(() => sample(nodes, [edge('a', 'b', { type: ' ' })]), /类型/)

// Keep the raw denominator even when a source cannot be used. None of these
// rows can connect the two endpoints or mask a gap in the measured network.
const bad = sample(ids('a', 'b'), [
  ...['missing', 'unsafe', 'invalid', 'untrusted', 'blank'].map((source) => edge('a', 'b', { source })),
  edge('a', 'b', { source: 'section', locator: ' ' }),
  edge('a', 'b', { evidence: '\t' }),
])
assert.equal(bad.records, 7)
assert.equal(bad.sourceRate, 2 / 7)
assert.equal(bad.locatorRate, 1 / 7)
assert.equal(bad.usableRecords, 0)
assert.equal(bad.distinctRelations, 0)
assert.equal(bad.components, 2)
assert.equal(bad.neighborPairs, 0)

// Neither shared authorship nor membership of one anthology attests a
// direct connection. A co-membership walk must not enter the denominator.
const through = sample(ids('a', 'b', 'writer', 'collection'), [
  edge('writer', 'a', { type: '创作' }), edge('writer', 'b', { type: '创作' }),
  edge('collection', 'a', { type: '结集收录' }), edge('collection', 'b', { type: '结集收录' }),
  edge('a', 'b', { type: '同作者' }), edge('a', 'b', { type: '同一选集' }),
  edge('b', 'a', { projected: true }),
])
assert.equal(through.projections, 3)
assert.equal(through.records, 4)
assert.equal(through.distinctRelations, 4)
assert.equal(through.neighborPairs, 4)
assert.equal(through.meanNeighbors, 2)

const mixed = sample(nodes, [
  edge('a', 'b', { type: '主题对读', review: 'source-checked' }),
  edge('a', 'c', { type: '导读节点', source: 'guide' }),
  edge('a', 'd', { type: '目录署名' }),
  edge('a', 'e', { status: '有资料支持，待复核', review: 'source-checked' }),
  edge('a', 'f', { review: 'source-checked' }),
])
assert.equal(mixed.editorial, 2)
assert.equal(mixed.pending, 2)
assert.equal(mixed.external, 4)
assert.equal(mixed.sourced, 5)
assert.equal(mixed.eligibleRelations, 1)
assert.equal(mixed.sourceChecked, 1)

function assertCoverage(layer, result) {
  const baseline = networkHealthBaseline[layer]
  for (const key of [
    'nodes', 'records', 'distinctRelations', 'neighborPairs', 'largestComponent',
    'sourced', 'external', 'located', 'edgeLocated', 'eligibleRelations', 'sourceChecked',
  ]) {
    assert.ok(result[key] >= baseline[key], layer + ' ' + key + ' dropped below #153')
  }
  const branching = (data) => data.nodes - data.isolated - data.singleNeighbor
  assert.ok(branching(result) >= branching(baseline), layer + ' lost nodes with several neighbors')
  assert.ok(result.isolated <= baseline.isolated, layer + ' gained isolated nodes')
  assert.ok(result.components <= baseline.components + result.nodes - baseline.nodes, layer + ' fragmented')
  assert.equal(result.meanDegree, result.records * 2 / result.nodes)
  assert.equal(result.meanNeighbors, result.neighborPairs * 2 / result.nodes)
  assert.equal(result.projections, 0, layer + ' contains a projected shortcut')
  assert.equal(result.selfLoops, 0, layer + ' contains a self-loop')
  assert.equal(result.usableRecords, result.records, layer + ' contains an unsupported record')
  assert.equal(result.sourceRate, 1)
  assert.equal(result.locatorRate, 1)
}

// Run the same pure function on the two public datasets, never on path
// search results, layouts, or auxiliary bibliographic cards.
const catalog = measureNetworkHealth(entities, relations, sources)
const mainnet = measureNetworkHealth(mainnetNodes, mainnetEdges, sources)
assertCoverage('catalog', catalog)
assertCoverage('mainnet', mainnet)
assert.equal(mainnet.distinctRelations, mainnet.records)
assert.equal(mainnet.eligibleRelations, mainnet.records)
assert.equal(mainnet.external, mainnet.records)
assert.equal(mainnet.editorial + mainnet.pending, 0)
assert.throws(() => assertCoverage('catalog', { ...catalog, usableRecords: catalog.records - 1 }), /unsupported/)
assert.throws(() => assertCoverage('mainnet', { ...mainnet, neighborPairs: 0 }), /neighborPairs/)

const summary = JSON.stringify({ catalog, mainnet }, (_, value) =>
  typeof value === 'number' && !Number.isInteger(value) ? Number(value.toFixed(6)) : value)
assert.ok(Buffer.byteLength(summary) < 2048)
console.log('ATLAS_METRICS ' + summary)
