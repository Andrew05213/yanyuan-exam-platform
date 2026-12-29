import {verifyParallelStore} from './check-parallel-store.mjs'
// Isolated compiled Worker/D1 regression for cross-language and translation comparison.
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {readFileSync,readdirSync} from "node:fs";
import path from "node:path";
const require=createRequire(import.meta.url);
const {Miniflare}=require(createRequire(require.resolve("wrangler")).resolve("miniflare"));
const root=path.resolve("dist/server");
const paths=readdirSync(root,{recursive:true}).filter(f=>/\.m?js$/.test(f)&&f!=="index.js");
const mf=new Miniflare({modules:["index.js",...paths].map(f=>({type:"ESModule",path:path.join(root,f)})),
 modulesRoot:root,compatibilityDate:"2026-05-15",compatibilityFlags:["nodejs_compat"],d1Databases:["DB"],r2Buckets:["BUCKET"]});
const call=(user,query="",body)=>mf.dispatchFetch("https://study.test/api/humanities"+query,{
 method:body?"POST":"GET",headers:user?{"oai-authenticated-user-id":user}:{},body:body?JSON.stringify(body):undefined
});
async function save(user,id,title,language,body){
 const result=await call(user,"",{id,revision:0,action:"save",
  metadata:{title,author:"QA",source:"synthetic fixture",tags:"",language,format:"paste"},body});
 assert.equal(result.status,200,await result.clone().text());
 return {id,revision:1};
}
try{
 const db=await mf.getD1Database("DB");
 for(const sql of readFileSync("drizzle/0030_humanities.sql","utf8").split("--> statement-breakpoint")){
  if(sql.trim())await db.prepare(sql.trim()).run();
 }
 assert.equal((await call(null)).status,401);
  // Explicit acquisition, stable immutable first revision and two independent
  // owners. No source text is accepted from the client for curated editions.
  const adopt={action:"adoptEditions",catalogVersion:1,pair:"hana",confirm:true}
  assert.equal((await call(null,"",adopt)).status,401)
  assert.equal((await call('source-owner',"",{...adopt,confirm:false})).status,400)
  assert.equal((await call('source-owner',"",{...adopt,pair:'guxiang'})).status,400)
  assert.equal((await call('source-owner',"",{...adopt,catalogVersion:2})).status,409)
  const [one,two]=await Promise.all([call('source-owner',"",{...adopt,body:'spoof'}),call('source-owner',"",adopt)])
  assert.equal(one.status,200,await one.clone().text())
  assert.equal(two.status,200,await two.clone().text())
  const original=await one.json()
  assert.deepEqual(await two.json(),original)
  const count=async user=>(await db.prepare("SELECT count(*) AS n FROM dh_text_versions WHERE user_id=?").bind(user).first()).n
  assert.equal(await count('source-owner'),2)
  const target=original.documents[1]
  const url="?id="+target.id+"&revision=1"
  assert.equal((await call('outsider',url)).status,404)
  const {doc:initial}=await (await call('source-owner',url)).json()
  assert.equal(initial.metadata.editionRef.pair,"hana")
  assert.ok(initial.body.startsWith("一說起"))
  assert.equal(initial.digest,target.digest)
  assert.equal(initial.metadata.translator,'鲁迅')
  assert.equal((await call('source-owner',"",{action:'save',id:target.id,revision:1,metadata:initial.metadata,body:'private revision'})).status,200)
  assert.deepEqual(await (await call('source-owner',"",adopt)).json(),original)
  assert.equal(await count('source-owner'),3)
  const newer=await (await call('source-owner',url.replace('revision=1','revision=2'))).json()
  assert.equal(newer.doc.body,'private revision')
  assert.equal(newer.doc.metadata.editionRef,undefined)
  await save('other-owner',target.id,'同编号的独立手稿','zh','independent')
  assert.equal((await call('other-owner',"",adopt)).status,409)
  assert.equal(await count('other-owner'),1)
  assert.equal((await (await call('other-owner',url)).json()).doc.body,'independent')
  assert.equal((await call('other-owner',"",{...adopt,pair:'xue-er'})).status,200)
  assert.equal(await count('other-owner'),3)
  console.log('PASS: permission-checked acquisition of two public excerpts, concurrent retries, unrelated document conflict and preserved private edits.')
 await verifyParallelStore({call,save,db})
 const source=await save("alice","source","月光原文","zh","月光照亮庭院。\n归人尚未回来。");
 const japanese=await save("alice","japanese","日文版本","ja","月明かりが庭を照らす。\n帰る人はまだ戻らない。");
 const sameLanguage=await save("alice","same-language","另一份中文文本","zh","庭院里没有月光。\n归人仍未出现。");
 const englishA=await save("alice","english-a","English translation A","en","Moonlight lights the garden.\nThe traveler has not returned.");
 const englishB=await save("alice","english-b","English translation B","en","The moonlight illuminates the garden.\nThe traveler did not return.");
 const review=await call("alice","",{...japanese,action:"literaryReview",items:[{
  id:"moon",kind:"imagery",name:"月明かり",category:"光影",
  explanation:"月光意象在庭院空间中建立了清冷氛围。",
  keywords:["月明かり"],links:[],note:"人工确认",status:"confirmed",
  evidence:[{passage:"p1",quote:"月明かりが庭を照らす。"}]
 }]});
 assert.equal(review.status,200,await review.clone().text());
 const cross=await call("alice","",{id:source.id,revision:source.revision,action:"comparisonSave",
  mode:"cross-language",workTitle:"月光与归人",documents:[source,japanese],
  alignments:[{sourcePassage:"p1",firstPassage:"p1"},{sourcePassage:"p2",firstPassage:"p2"}],
  keywordMappings:[{left:"月光",right:"月明かり",note:"人工核对"}],note:"双语对照"});
 assert.equal(cross.status,200,await cross.clone().text());
 const crossData=await cross.json();
 const saved=await (await call("alice","?run="+crossData.run)).json();
 assert.equal(saved.kind,"comparison");
 assert.equal(saved.result.documents.length,2);
 assert.equal(saved.result.keywordMappings[0].leftOccurrences[0].start,0);
 assert.equal(saved.result.alignments[0].source.text,"月光照亮庭院。");
 assert.equal(saved.result.findings.length,1);
 assert.equal(saved.result.findings[0].items[0].evidence[0].quote,"月明かりが庭を照らす。");
 assert.equal((await call("bob","?run="+crossData.run)).status,404);
 assert.equal((await call("bob","?id=source&revision=1")).status,404);
 const translation=await call("alice","",{id:source.id,revision:source.revision,action:"comparisonSave",
  mode:"translation-versions",workTitle:"Moonlight",documents:[source,englishA,englishB],
  alignments:[{sourcePassage:"p1",firstPassage:"p1",secondPassage:"p1"},
   {sourcePassage:"p2",firstPassage:"p2",secondPassage:"p2"}],
  keywordMappings:[{left:"Moonlight",right:"moonlight",note:"大小写差异"}],note:"比较两个译本"});
 assert.equal(translation.status,200,await translation.clone().text());
 const translationData=await translation.json();
 const translated=await (await call("alice","?run="+translationData.run)).json();
 assert.equal(translated.result.documents.length,3);
 assert.ok(translated.result.alignments[0].translationDiff.leftRemoved.length>0);
 assert.ok(translated.result.alignments[0].translationDiff.rightAdded.length>0);
 for(const row of translated.result.alignments){
  const diff=row.translationDiff;
  for(const span of diff.leftRemoved)assert.equal(row.first.text.slice(span.start,span.end),span.text);
  for(const span of diff.rightAdded)assert.equal(row.second.text.slice(span.start,span.end),span.text);
 }
 const badSameLanguage=await call("alice","",{id:source.id,revision:1,action:"comparisonSave",
  mode:"cross-language",workTitle:"Bad",documents:[source,sameLanguage],
  alignments:[{sourcePassage:"p1",firstPassage:"p1"}],keywordMappings:[],note:""});
 assert.equal(badSameLanguage.status,400);
 const badTranslation=await call("alice","",{id:source.id,revision:1,action:"comparisonSave",
  mode:"translation-versions",workTitle:"Bad",documents:[source,englishA,japanese],
  alignments:[{sourcePassage:"p1",firstPassage:"p1",secondPassage:"p1"}],keywordMappings:[],note:""});
 assert.equal(badTranslation.status,400);
 const badPassage=await call("alice","",{id:source.id,revision:1,action:"comparisonSave",
  mode:"cross-language",workTitle:"Bad",documents:[source,japanese],
  alignments:[{sourcePassage:"p9",firstPassage:"p1"}],keywordMappings:[],note:""});
 assert.equal(badPassage.status,400);
 const badKeyword=await call("alice","",{id:source.id,revision:1,action:"comparisonSave",
  mode:"cross-language",workTitle:"Bad",documents:[source,japanese],
  alignments:[{sourcePassage:"p1",firstPassage:"p1"}],
  keywordMappings:[{left:"不存在",right:"月明かり"}],note:""});
 assert.equal(badKeyword.status,400);
 const duplicate=await call("alice","",{id:source.id,revision:1,action:"comparisonSave",
  mode:"cross-language",workTitle:"Bad",documents:[source,japanese],
  alignments:[{sourcePassage:"p1",firstPassage:"p1"},{sourcePassage:"p1",firstPassage:"p2"}],
  keywordMappings:[],note:""});
 assert.equal(duplicate.status,400);
 const changed=await call("alice","",{id:source.id,revision:1,action:"save",
  metadata:{title:"Changed",author:"QA",source:"fixture",tags:"",language:"zh",format:"paste"},
  body:"新的文本版本。"});
 assert.equal(changed.status,200);
 assert.equal((await call("alice","?run="+crossData.run)).status,200,
  "saved comparison remains linked to immutable original revision");
 console.log("PASS comparison API: exact source evidence, private versions, frequencies, paragraph alignment, LCS diff and validation");
}finally{await mf.dispose();}
