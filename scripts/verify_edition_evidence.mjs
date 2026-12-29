import assert from 'node:assert/strict'
import { entities, relations, sources, definitions } from '../app/literature/atlas/network.ts'
import { createStarIndex } from '../app/literature/atlas/star-index.ts'
import {
  editionEvidenceEntities as entries, editionEvidenceRelations as edges, editionEvidenceSources as records,
  editionEvidenceBridges as bridges, editionEvidenceDefinitions as terms,
} from '../app/literature/atlas/edition-evidence.ts'

const hosts = new Set(['www.shinchosha.co.jp', 'ci.nii.ac.jp', 'ndlsearch.ndl.go.jp', 'www.chikumashobo.co.jp',
  'www.penguin.co.uk', 'www.penguinrandomhouse.com', 'iucat.iu.edu'])
const catalogue = new Map(records.map(s => [s.id, s]))
const added = new Map(entries.map(n => [n.id, n]))
assert.equal(catalogue.size, records.length)
assert.equal(added.size, entries.length)
assert.equal(new Set(records.map(s => s.url)).size, records.length)
for (const s of records) {
  const url = new URL(s.url)
  assert.equal(url.protocol, 'https:')
  assert.ok(hosts.has(url.hostname) && !url.search && !url.hash && url.pathname !== '/', s.url)
  assert.match(s.id, /^ee-/)
  assert.ok(s.locator && s.title && s.publisher && s.year && s.editor, s.id)
  assert.ok(edges.some(e => e.source === s.id), s.id)
}

// Works both with the independent layer and after network.ts incorporates it.
const byId = new Map([...entities, ...entries].map(n => [n.id, n]))
const triple = e => JSON.stringify([e.from, e.to, e.type])
const seen = new Set(relations.filter(e => !catalogue.has(e.source)).map(triple))
const attached = new Set()
const expectedBridges = []
const accepted = { ...definitions, ...terms }
for (const e of edges) {
  assert.ok(!seen.has(triple(e)), triple(e))
  seen.add(triple(e))
  assert.notEqual(e.from, e.to)
  assert.ok(byId.has(e.from) && byId.has(e.to), triple(e))
  assert.ok(catalogue.has(e.source) && e.locator.trim() && e.evidence.trim(), triple(e))
  assert.equal(e.review, 'source-checked')
  assert.ok(accepted[e.type], e.type)
  attached.add(e.from)
  attached.add(e.to)
  if (['选本收录', '结集收录'].includes(e.type)) {
    assert.equal(e.to, 'work:' + e.source)
    assert.equal(byId.get(e.to).language, 'ja')
    assert.match(e.from, /^work:/)
  } else if (['译自', '选译收录'].includes(e.type)) {
    assert.equal(e.from, 'translation:' + e.source)
    assert.equal(byId.get(e.from).versionLanguage, 'en')
    assert.match(e.to, /^work:/)
    expectedBridges.push(['en', 'ja', e.from, e.to, e.type])
  } else if (['翻译', '编纂', '作序'].includes(e.type)) {
    assert.equal(e.to, 'translation:' + e.source)
    assert.match(e.from, /^author:/)
  }
}
for (const n of entries) {
  assert.match(n.id, /^(work|translation|author):ee-/)
  assert.ok(attached.has(n.id), n.id)
}
assert.deepEqual(bridges, expectedBridges)
assert.deepEqual([entries.length, edges.length, records.length, bridges.length], [72, 150, 50, 32])

// Use the live index on the new evidence in isolation, so an existing common
// author cannot accidentally satisfy a test for a path through an anthology.
const query = createStarIndex([...attached].map(id => byId.get(id)), edges, records, bridges)
const local = (id, type) => query(new URLSearchParams({ stars: 'local', id, type })).edges
const route = query(new URLSearchParams({
  stars: 'path', id: 'work:aozora-424', target: 'work:aozora-416', type: '选本收录',
}))
assert.equal(route.total, 2)
assert.ok(route.edges.every(e => e.to === 'work:ee-lemon' && e.citation.url.endsWith('/BN0936670X')))
assert.equal(local('work:ee-lemon', '选本收录').length, 5)
const kappa = local('work:aozora-69', '译自')
assert.equal(kappa.length, 2)
assert.deepEqual(kappa.map(e => local(e.from, '翻译')[0].left.name).sort(), ['Geoffrey Bownas', '塩尻清市'])
assert.equal(local('translation:ee-buds', '翻译').length, 2)
assert.equal(local('translation:ee-penguin-japan', '翻译').length, 0)
assert.equal(local('translation:ee-penguin-japan', '编纂')[0].left.name, 'Jay Rubin')
assert.equal(local('translation:ee-rashomon-rubin', '选译收录').length, 7)
assert.equal(local('translation:ee-rashomon-rubin', '作序')[0].from, 'author:catalog:research_9')
const izu = local('translation:ee-izu', '翻译')[0]
assert.equal(izu.from, 'author:edward-seidensticker')
assert.match(izu.locator, /第 1 篇/)
assert.equal(izu.citation.title, 'The Izu Dancer and Other Stories')
assert.equal(local('author:aozora-64', '师承')[0].left.name, '半井桃水')
assert.equal(local('author:catalog:research_15', '师承')[0].left.name, '尾崎红叶')
for (const s of sources) if (catalogue.has(s.id)) assert.equal(catalogue.get(s.id).url, s.url)
console.log('Edition evidence verified', { entities: entries.length, edges: edges.length, sources: records.length, bridges: bridges.length })
