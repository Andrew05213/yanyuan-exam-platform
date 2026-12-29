import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import {
  editions,
  citation,
  catalogVersion,
  readingPair,
  editionLocation,
  relatedEditions,
} from '../lib/humanities/editions.ts'
import { entities, relations, sources, domainEntity, sourcesById } from '../app/literature/atlas/network.ts'
const fingerprint = (v) => createHash('sha256').update(JSON.stringify(v)).digest('hex')
const dirs = new Set(),
  ids = new Set()
let usable = 0,
  metadata = 0
for (const pair of editions) {
  assert.equal(readingPair(pair.id), pair)
  assert.ok(!ids.has(pair.id))
  ids.add(pair.id)
  if (pair.entity) assert.equal(domainEntity(pair.entity).kind, '作品')
  const first = pair.versions[0]
  assert.equal(first.role, '原文')
  for (const item of pair.versions) {
    assert.ok(!ids.has(item.id))
    ids.add(item.id)
    const ref = new URL(item.reference)
    assert.equal(ref.protocol, 'https:')
    if (item.sourceId) assert.equal(sourcesById.get(item.sourceId).url, item.reference)
    if (item.entity) {
      assert.ok(relatedEditions(item.entity).includes(pair))
      assert.ok(
        relations.some((r) => r.from === item.entity && r.to === pair.entity && r.source === item.sourceId),
      )
    }
    assert.ok(citation(pair, item).includes(item.edition))
    if (!item.fragments) {
      metadata++
      assert.equal(item.source, undefined)
      assert.equal(editionLocation(pair.id, item.id, 'a'), undefined)
      assert.throws(() => citation(pair, item, 'a'))
      continue
    }
    usable++
    assert.equal(new URL(item.source).protocol, 'https:')
    if (first !== item) dirs.add(first.language + '>' + item.language)
    assert.equal(new Set(item.fragments.map(([key]) => key)).size, item.fragments.length)
    for (const [key, value] of item.fragments) {
      assert.ok(value.trim().length)
      assert.equal(
        new URL(editionLocation(pair.id, item.id, key), 'https://test.invalid').searchParams.get('fragment'),
        key,
      )
      assert.ok(citation(pair, item, key).includes(item.locator))
    }
  }
}
assert.deepEqual([...dirs].sort(), ['ja>zh', 'zh>ja'])
assert.deepEqual([catalogVersion, usable, metadata], [1, 5, 2])
assert.equal(editionLocation('hana', 'xueer-ja-214057'), undefined)
assert.equal(editionLocation('guxiang', 'guxiang-pg-27166', 'a', 'hana-ws-2150454'), undefined)
assert.equal(editionLocation('guxiang', 'guxiang-sato-59433', '', 'guxiang-inoue-42939'), undefined)
assert.match(
  editionLocation('guxiang', 'guxiang-pg-27166', 'a', 'guxiang-inoue-42939'),
  /alongside=guxiang-inoue-42939#editions$/,
)
assert.equal(relatedEditions('unknown').length, 0)
assert.equal(relatedEditions('work:lu-xun-home')[0].versions.filter((v) => v.label === '故郷').length, 2)
console.log(
  'PASS: cited excerpts in both directions, exact editions, locators, bibliographic-only versions and unchanged source pointers.',
)
// An explicit release check against the pre-refactor data. The ordinary
// catalogue tests above continue to permit future, deliberate atlas additions.
if (process.argv.includes('--baseline')) {
  for (const [rows, expected] of [
    [entities, 'e0e4b7753d3e5e415eb67eb8bb731b3b878e60fa218d003cd3d6fbdee47e8b2e'],
    [relations, '4e0817e8958e6aad07fad8bd603175476938f0eae9430a6ece20b06b26ade3a7'],
    [sources, '5cac791c1ee5a9b1dc52f95c09af11b61d52756cbf8d2367a6a5588d78229e09'],
  ]) {
    assert.equal(fingerprint(rows.map((r) => JSON.stringify(r)).sort()), expected)
    console.log('PASS: identical serialized atlas row multiset', rows.length, expected)
  }
}
