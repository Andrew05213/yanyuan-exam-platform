import assert from 'node:assert/strict'
import { queryNetwork, relations, withEvidence } from '../app/literature/atlas/network.ts'
import { queryStars } from '../app/literature/atlas/star-domain.ts'
import { domainResponse } from '../app/literature/atlas/domain-response.ts'
import { transmissionRoutes } from '../app/literature/atlas/transmission-data.ts'
import {
  recordHref,
  provenance,
  walk,
  traceDates,
  traceText,
  editionLinks,
} from '../app/literature/atlas/relation-evidence.ts'
const query = (fields) => queryNetwork(new URLSearchParams(fields))
const star = (id, target) => queryStars(new URLSearchParams({ stars: 'path', id, target })).edges
const replay = (e) => {
  const address = new URL(recordHref(e), 'https://study.invalid')
  const q = address.searchParams
  q.set('id', q.get('entity'))
  q.delete('entity')
  return q
}
assert.equal(new Set(relations.map(recordHref)).size, relations.length)
for (const edge of relations) {
  assert.ok(edge.evidence.trim())
  assert.ok(provenance(edge).limit)
  const q = replay(edge)
  assert.ok([...q.values()].every((v) => v.length <= 200))
}
const dates = relations.filter((e) => e.from === 'author:lao-she' && e.to === 'place:beijing')
assert.ok(dates.length >= 2)
for (const edge of dates) {
  const q = replay(edge)
  assert.deepEqual(queryNetwork(q).edges, [withEvidence(edge)])
  for (const k of ['id', 'recordType', 'recordTo', 'recordSource', 'recordYear']) {
    const missing = new URLSearchParams(q)
    missing.delete(k)
    assert.throws(() => queryNetwork(missing))
    assert.equal(domainResponse(new Request('https://study.invalid/?' + missing)).status, 400)
    const duplicate = new URLSearchParams(q)
    duplicate.append(k, q.get(k))
    assert.throws(() => queryNetwork(duplicate))
  }
}
const tagore = 'author:tagore',
  yeats = 'author:yeats'
const sequence = star(tagore, yeats)
assert.deepEqual(
  walk(tagore, sequence, yeats).map((x) => x.back),
  [false, true],
)
assert.throws(() => walk(tagore, sequence.slice(1), yeats))
assert.throws(() => walk(tagore, sequence, 'work:genji'))
assert.deepEqual(traceDates(sequence[0]), { event: '1912', source: '1913' })
assert.equal(query({ id: tagore, target: yeats, direction: 'out' }).edges.length, 0)
assert.throws(() => query({ id: yeats, direction: 'unknown' }))
const a = 'work:lu-xun-home',
  b = 'translation:aozora:59433'
const [version] = star(a, b)
assert.equal(walk(a, [version], b)[0].back, true)
assert.equal(version.type, '译自')
assert.equal(provenance(version).kind, '译介记录')
assert.equal(query({ id: a, target: b, direction: 'in', type: '译自' }).total, 1)
assert.equal(query({ id: a, target: b, direction: 'out', type: '译自' }).total, 0)
assert.equal(query({ id: b, target: a, direction: 'out', type: '译自' }).total, 1)
assert.deepEqual(queryNetwork(replay(version)).edges, [
  withEvidence(relations.find((e) => e.from === b && e.to === a)),
])
const links = editionLinks([a, b])
assert.equal(links.length, 2)
assert.ok(links.every((link) => link.label.includes('仅译本书目')))
assert.ok(editionLinks([b])[0].href.includes('edition=guxiang-sato-59433'))
assert.ok(editionLinks(['work:catalog:akutagawa'])[0].label.includes('对读节选'))
assert.deepEqual(editionLinks(['work:does-not-exist']), [])
const influence = query({ id: 'work:everlasting-sorrow', target: 'work:genji' }).edges[0]
assert.equal(provenance(influence).kind, '影响主张')
assert.equal(traceDates(influence).event, '未载')
assert.equal(traceDates(influence).source, '2019')
assert.equal(provenance(relations.find((e) => e.type === '主题对读')).kind, '编辑选读')
assert.equal(provenance(relations.find((e) => e.type === '引用')).kind, '文本关联')
for (const route of transmissionRoutes) {
  const { steps } = query({ transmission: route.id }).route
  assert.equal(walk(steps[0].from, steps, steps.at(-1).to).length, steps.length)
  const text = traceText(steps, '反驳', '个人判断样本', '尚缺直接引文')
  assert.ok(text.includes('个人判断样本') && text.includes('尚缺直接引文'))
  for (const step of steps) assert.ok(text.includes(recordHref(step)) && text.includes(step.citation.url))
}
console.log(
  'PASS: unique relation links, directional routing, distinction between source and event dates, archival scope, edition links and reproducible private notes.',
)
