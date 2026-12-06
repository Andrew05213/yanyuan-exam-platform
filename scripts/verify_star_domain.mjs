import assert from "node:assert/strict";
import {entities,relations,sources} from "../app/literature/atlas/network.ts";
import {queryStars} from "../app/literature/atlas/star-domain.ts";
import {bridgePairs} from "../app/literature/atlas/star-index.ts";
const tally=values=>Object.fromEntries([...Map.groupBy(values,x=>x)].map(([k,v])=>[k,v.length]));
const editions=new Set(["work:song-offerings","work:nights-english-2021"]);
console.log(JSON.stringify({
 entities:entities.length,byKind:tally(entities.map(n=>n.kind)),relations:relations.length,sources:sources.length,
 originalLanguage:tally(entities.filter(n=>n.kind==="作品"&&!editions.has(n.id)).map(n=>n.language??"und")),
 versionLanguages:tally(entities.filter(n=>n.kind==="译本"||n.kind==="版本").map(n=>n.versionLanguage??"und")),byEvidenceStatus:tally(relations.map(e=>e.status)),
 explicitlyIdentifiedBridges:bridgePairs.length
},null,2));
const query=p=>queryStars(new URLSearchParams(p));
const path=(id,target)=>query({stars:"path",id,target}).edges;
assert.deepEqual(path("author:tagore","author:yeats").map(e=>e.type),["翻译","作序"]);
assert.deepEqual(path("author:kawabata","work:everlasting-sorrow").map(e=>e.type),["自述亲近","文学影响"]);
assert.equal(query({stars:"search",q:"Soseki"}).nodes[0].id,"author:soseki");
assert.ok(query({stars:"search",lang:"ja",kind:"作品"}).nodes.length<=12);
assert.deepEqual(path("work:catalog:world_en-hamlet","work:catalog:world_sa-shakuntala"),[]);
assert.throws(()=>query({stars:"search",page:"Infinity"}));
for(const b of query({stars:"overview"}).bridges)assert.ok(b.edge.citation.locator&&b.edge.citation.url);


const home=path("work:lu-xun-home","edition:aozora:59433");
assert.deepEqual(home.map(e=>e.type),["译自","版本收录"]);
assert.equal(home[0].left.id,"translation:aozora:59433");
assert.equal(home[0].citation.license,"CC BY 4.0（书目卡元数据）");
assert.equal(query({stars:"local",id:"work:lu-xun-home"}).edges.filter(e=>e.type==="译自").length,2);
assert.equal(query({stars:"local",id:"work:poe-rue-morgue"}).edges.filter(e=>e.type==="译自").length,2);
assert.equal(query({stars:"local",id:"author:catalog:research_13"}).edges.filter(e=>e.to==="translation:aozora:2076").length,1);
assert.equal(query({stars:"search",q:"岡倉天心"}).nodes[0].id,"author:okakura-kakuzo");
assert.equal(query({stars:"local",id:"work:catalog:research_17"}).focus.workId,"research_17");
const goldBug=path("work:poe-gold-bug","edition:aozora:2525");
assert.deepEqual(goldBug.map(e=>e.type),["译自","版本收录"]);
assert.equal(goldBug[0].right.originalLanguage,"en");
assert.equal(goldBug[0].left.versionLanguage,"ja");
assert.equal(goldBug[0].citation.url,"https://www.aozora.gr.jp/cards/000094/card2525.html");
assert.equal(query({stars:"search",q:"The Gold-Bug",kind:"作品"}).nodes[0].id,"work:poe-gold-bug");
assert.equal(query({stars:"search",q:"こがねむし",kind:"译本"}).nodes[0].id,"translation:aozora:2525");
assert.equal(query({stars:"local",id:"translation:aozora:2525",type:"翻译"}).edges[0].left.id,"author:aozora-95");
const goldDigital=query({stars:"local",id:"edition:aozora:2525",type:"数字化底本"}).edges;
assert.equal(goldDigital.length,1);
assert.match(goldDigital[0].right.name,/黒猫・黄金虫.*93刷/);
const printEdges=query({stars:"local",id:goldDigital[0].right.id}).edges;
assert.equal(printEdges.filter(e=>e.type==="底本出版").length,1);
assert.equal(printEdges.find(e=>e.type==="底本出版").left.name,"新潮社");
assert.ok(printEdges.some(e=>e.type==="版本收录"&&e.to==="translation:aozora:2525"));
for(const [id,card,language] of [
 ["work:aozora-43555",43555,"fr"],
 ["work:aozora-55891",55891,"de"],
]){
 const edges=path(id,"edition:aozora:"+card);
 assert.deepEqual(edges.map(e=>e.type),["译自","版本收录"]);
 assert.equal(edges[0].right.originalLanguage,language);
 assert.equal(edges[0].left.versionLanguage,"ja");
 assert.ok(edges[0].citation.url.endsWith("card"+card+".html"));
}
assert.equal(query({stars:"search",q:"Die Verwandlung",kind:"作品"}).nodes[0].id,"work:catalog:world_de-metamorphosis");
