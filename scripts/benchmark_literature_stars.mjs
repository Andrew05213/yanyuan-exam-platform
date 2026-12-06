import assert from "node:assert/strict";
import {performance} from "node:perf_hooks";
import {importCatalog} from "../app/literature/atlas/catalog-import.ts";
import {createStarIndex} from "../app/literature/atlas/star-index.ts";

// Generated identifiers never enter an application import or a persisted store.
export function syntheticCatalog(){
 const nodes=[],claims=[],bridges=[];
 const langs=["ja","en","zh","fr"];
 const source={id:"test:synthetic",title:"合成压测 · 无史料",publisher:"本地测试生成器",url:"https://example.invalid/synthetic",locator:"generated fixture",version:"deterministic-v1",license:"test fixture",licenseUrl:"https://example.invalid/fixture-license"};
 const actor=i=>"author:test-"+i;
 function node(kind,id,name,language){nodes.push({id,kind,name,language,aliases:["Fixture "+id]});}
 function claim(from,to,predicate){claims.push({from,to,predicate,source:source.id,locator:"fixture row "+claims.length,evidence:"合成压测关系",origin:"catalog",review:"checked"});}
 for(let i=0;i<320;i++)node("person",actor(i),"合成作者 "+i);
 for(let i=0;i<1000;i++){
  const work="work:test-"+i,tr="translation:test-"+i,ed="edition:test-"+i;
  const original=langs[i%4],translated=langs[(i+1)%4];
  node("work",work,"合成作品 "+i,original);node("translation",tr,"合成译本 "+i,translated);node("edition",ed,"合成版本 "+i,translated);
  claim(actor(0),work,"authorship");
  for(let j=0;j<6;j++)claim(actor(1+(i+j*31)%319),work,"authorship");
  claim(actor(1+i%319),tr,"translates");claim(tr,work,"translationOf");claim(ed,tr,"editionOf");
  if(i<7)bridges.push([translated,original,tr,work,"译自"]);
 }
 const batch={id:"synthetic:10000",mode:"synthetic",nodes,claims,sources:[source]};
 const start=performance.now(),catalog=importCatalog([batch],"synthetic");
 const imported=performance.now();
 assert.equal(catalog.entities.length,3320);assert.equal(catalog.relations.length,10000);assert.equal(catalog.pending.length,0);
 const query=createStarIndex(catalog.entities,catalog.relations,catalog.sources,bridges);
 return {query,importMs:imported-start,indexMs:performance.now()-imported};
}

if(process.argv[1]&&new URL(import.meta.url).pathname===process.argv[1]){
 const {query,importMs,indexMs}=syntheticCatalog(),metrics={};
 for(const [name,params] of Object.entries({
  overview:{stars:"overview"},cluster:{stars:"cluster",lang:"ja",kind:"作品",page:"12"},
  search:{stars:"search",q:"Fixture work:test-99"},local:{stars:"local",id:"author:test-0",page:"82"},
  path:{stars:"path",id:"edition:test-0",target:"edition:test-999"}
 })){
  const q=new URLSearchParams(params),run=()=>query(q),sample=run(),times=[];
  for(let i=0;i<20;i++)run();
  for(let i=0;i<300;i++){const start=performance.now();run();times.push(performance.now()-start);}
  times.sort((a,b)=>a-b);
  const bytes=Buffer.byteLength(JSON.stringify(sample)),items=(sample.edges??sample.nodes??sample.bridges).length;
  assert.ok(bytes<32000);assert.ok(items<=12);
  if(name==="path")assert.equal(items,6);if(name==="local")assert.equal(sample.total,1000);
  metrics[name]={p50Ms:+times[150].toFixed(4),p95Ms:+times[285].toFixed(4),bytes,items};
 }
 console.log(JSON.stringify({synthetic:{authors:320,originals:1000,translations:1000,editions:1000,edges:10000},importMs:+importMs.toFixed(2),indexMs:+indexMs.toFixed(2),metrics},null,2));
}
