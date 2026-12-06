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

