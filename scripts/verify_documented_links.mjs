import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { additions, documented, documents, crossings } from '../app/literature/atlas/documented-links.ts'
import { definitions, entities, relations, sources, queryNetwork } from '../app/literature/atlas/network.ts'
import { mainnetNodes, mainnetEdges, queryStars } from '../app/literature/atlas/star-domain.ts'
import { exchangeIndex, relationKey } from '../app/literature/atlas/exchange.ts'
import { recordHref } from '../app/literature/atlas/relation-evidence.ts'
import { measureSelectedWorks } from '../app/literature/atlas/selection-metrics.ts'
import { domainResponse } from '../app/literature/atlas/domain-response.ts'

// Independently computed at fd3f20a, before the documentary supplement.
const baseline = [
  "32205631c3606c7460a84d3ba36d46979bae4d3a9d63dfa488542e738ae94254",
  "86a3d2b94d2f11f4b7ddc41628bdcef0a2c485861b0c91067b18be2f1e03b72b",
  "93cffda2a2f974bf1f1645e092d3f53b74a063a51e4c88ef1fd61c42b86afd17",
  "0e0b2394236f096cfcd867b30cc85c69ca6a6d79c6be3ec1432f14ac34dc35e2",
  "a3d1ad84731fabc5610608b222d96fbdded64938f56d2481124f919c54a0e26d",
  "51c143a0e72eae5a5e1b66905318c6f7dd82a5d5802f05bb5889c1893c418aa4"
]
const hash = values => createHash('sha256').update(JSON.stringify(values.sort())).digest('hex')
const oldEdges = mainnetEdges.filter(e => !documented.includes(e))
const oldStars = new Set(oldEdges.flatMap(e => [e.from, e.to]))
const picked = measureSelectedWorks(mainnetNodes,mainnetEdges)
const sourceIds = new Set(documents.map(s => s.id))
const addedIds = new Set(additions.map(n => n.id))
const raw = relations.filter(e => !documented.includes(e))
assert.deepEqual([
  hash([...oldStars]),
  hash(oldEdges.map(x => JSON.stringify([x.from,x.to,x.type,x.source]))),
  hash([...picked.owners.keys()]),
  hash(entities.filter(n => !addedIds.has(n.id)).map(n => n.id)),
  hash(raw.map(x => JSON.stringify([x.from,x.to,x.type,x.source,x.year]))),
  hash(sources.filter(s => !sourceIds.has(s.id)).map(s => s.id)),
], baseline)
assert.equal(entities.length,7710+additions.length)
assert.equal(relations.length,10998+documented.length)
assert.equal(sources.length,2380+documents.length)
assert.equal(mainnetEdges.length,1324+documented.length)
assert.equal(mainnetNodes.length,new Set([...oldStars,...documented.flatMap(e=>[e.from,e.to])]).size)
assert.equal(new Set(entities.map(n=>n.id)).size,entities.length)
assert.equal(new Set(sources.map(n=>n.id)).size,sources.length)
assert.equal(new Set(documented.map(relationKey)).size,documented.length)
const prior = new Set(raw.map(relationKey))
const inMain = new Set(mainnetEdges.map(relationKey))
const origin = 'https://reading.invalid'
const markers = new Set()
for (const e of documented) {
  const key = relationKey(e)
  assert.ok(!prior.has(key), 'duplicate relationship '+key)
  assert.ok(inMain.has(key) && e.from!==e.to && definitions[e.type], key)
  assert.ok(sourceIds.has(e.source) && e.locator?.trim() && e.evidence.trim() && e.status.trim(),key)
  assert.equal(e.review,'source-checked')
  assert.doesNotMatch(e.status,/待复核|相似推断|自动生成/)
  const url = new URL(recordHref(e),origin)
  assert.equal(url.hash,'#relations')
  const p = url.searchParams
  p.set('id',p.get('entity'))
  p.delete('entity')
  const found = queryNetwork(p)
  assert.equal(found.total,1)
  const back = found.edges[0]
  assert.deepEqual([back.left.id,back.right.id,back.citation.id,back.type,back.locator],
    [e.from,e.to,e.source,e.type,e.locator])
  for(const link of [back.citation.url,...(e.referenceUrl ? [e.referenceUrl] : [])]){
    const ref = new URL(link)
    assert.equal(ref.protocol,'https:')
    assert.ok(!ref.username && !ref.password && !ref.hostname.endsWith('.invalid'))
  }
  assert.ok(back.citation.locator && back.citation.title && back.citation.publisher)
  markers.add(e.source)
}
assert.deepEqual(markers,sourceIds)
assert.ok(additions.every(n=>documented.some(e=>e.from===n.id||e.to===n.id)))
const exchange = params => queryStars(new URLSearchParams({stars:'exchange',...params}))
function pages(filter={}) {
  const { total } = exchange(filter)
  const result = []
  for (let page=0; page*12<total;page++){
    const chunk = exchange({...filter,page})
    assert.equal(chunk.total,total)
    assert.ok(chunk.edges.length<=12)
    result.push(...chunk.edges)
  }
  assert.equal(new Set(result.map(relationKey)).size,total)
  return result
}
const rows = pages()
assert.deepEqual([additions.length, documents.length, documented.length], [178,87,404])
assert.deepEqual([mainnetNodes.length, mainnetEdges.length], [1447,1728])
assert.equal(rows.length,120)
assert.equal(rows.filter(e=>sourceIds.has(e.source)).length,99)
assert.deepEqual([picked.summary.creditedWorks,picked.summary.withLiteraryConnection,picked.summary.withBranches],[600,397,112])
assert.equal(queryStars(new URLSearchParams({stars:'overview'})).exchangeTotal,rows.length)
const seen = new Map(rows.map(e=>[relationKey(e),e.fromLanguage]))
for(const [fromLang,toLang,from,to,type] of crossings) {
  if([fromLang,toLang].sort().join()!=='ja,zh')continue
  assert.equal(seen.get(relationKey({from,to,type})),fromLang)
}
assert.equal(pages({lang:'ja'}).length+pages({lang:'zh'}).length, rows.length)
const grass = pages({q:'草枕 长恨歌',type:'引用',lang:'ja'})
assert.equal(grass.length,1)
assert.match(grass[0].locator,/温泉水滑洗凝脂/)
assert.ok(pages({q:'增田涉',lang:'ja',type:'译自'}).some(e=>e.to==='work:rx-history'))
assert.equal(exchange({q:'不存在的资料-id-9317'}).total,0)
for (const params of [{lang:'en'},{type:'同作者'},{page:'-1'},{page:'1.5'},{page:'NaN'}]){
  const url = origin+'/?'+new URLSearchParams({stars:'exchange',...params})
  assert.equal(domainResponse(new Request(url)).status,400)
}
// A place or an author's nationality is not a work language.
assert.equal(exchangeIndex([{id:'a',kind:'作家',country:'日本'},{id:'b',kind:'作品',language:'zh'}],
  [{from:'a',to:'b',type:'评论与推介'}],[],[]).total,0)
const old = measureSelectedWorks(mainnetNodes.filter(n=>oldStars.has(n.id)),oldEdges)
const byId = new Map(mainnetNodes.map(n=>[n.id,n]))
const selected = [...old.owners.keys()]
const gaps = (stats,lang)=>selected.filter(id=>(!lang||byId.get(id).originalLanguage===lang)&&!stats.neighbors.has(id))
assert.deepEqual([gaps(old).length,gaps(old,'ja').length,gaps(old,'zh').length],[289,74,33])
assert.ok(gaps(old).every(id=>!picked.neighbors.has(id)||documented.some(e=>e.from===id||e.to===id)))
assert.ok(gaps(picked,'ja').length<74 && gaps(picked,'zh').length<33)
const count = items=>Object.fromEntries([...Map.groupBy(items,e=>e.type)].map(([k,v])=>[k,v.length]))
console.log('EXCHANGE_METRICS '+JSON.stringify({
  additions:additions.length, documents:documents.length, added:documented.length, byType:count(documented),
  direct:rows.length, newCrossings:rows.filter(e=>sourceIds.has(e.source)).length,
  ja:pages({lang:'ja'}).length, zh:pages({lang:'zh'}).length, selection:picked.summary,
  gapsJa:gaps(picked,'ja').length,gapsZh:gaps(picked,'zh').length,
}))
console.log('PASS: original catalog and 600 signed identities intact, exact evidence links and bilingual filters.')
