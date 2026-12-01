// Isolated compiled-worker integration, no production DB or users.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync,readdirSync} from 'node:fs';
import path from 'node:path';
const require=createRequire(import.meta.url);
const {Miniflare}=require(createRequire(require.resolve('wrangler')).resolve('miniflare'));
const root=path.resolve('dist/server');
const paths=readdirSync(root,{recursive:true}).filter(f=>/\.m?js$/.test(f)&&f!=='index.js');
const mf=new Miniflare({modules:['index.js',...paths].map(f=>({type:'ESModule',path:path.join(root,f)})),modulesRoot:root,compatibilityDate:'2026-05-15',compatibilityFlags:['nodejs_compat'],d1Databases:['DB'],r2Buckets:['BUCKET']});
import {importCorpus,findPassages,blankPassage,validateDesk,passageAnchor,annotationStale,citationText} from '../lib/literature-reading-desk.ts';
const url='https://study.test/api/literature/reading-desk?work=world_en-hamlet';
function call(user,b,origin){return mf.dispatchFetch(url,{method:b?'PUT':'GET',headers:{...(user?{'oai-authenticated-user-id':user,'oai-authenticated-user-email':user+'@qa.invalid'}:{}),...(b?{'Content-Type':'application/json'}:{}),...(origin?{Origin:origin}:{})},body:b?JSON.stringify(b):undefined});}
try{
 const db=await mf.getD1Database('DB');await db.prepare(readFileSync('drizzle/0029_literature_reading_desks.sql','utf8')).run();
 const p={...blankPassage('p1'),original:'Synthetic original',translation:'合成测试译文',originalSource:'QA original p.1',translationSource:'QA translation p.2',annotation:'QA note'};p.anchor=passageAnchor(p);
 const desk={schema:1,position:p.id,passages:[p]};assert.deepEqual(validateDesk(desk),desk);assert.equal(annotationStale(p),false);assert.equal(annotationStale({...p,original:'changed'}),true);assert.ok(citationText('QA',{...p,original:'changed'}).includes('旧选段版本'));
 assert.equal(validateDesk({...desk,position:'missing'}),null);assert.equal(validateDesk({...desk,passages:[p,p]}),null);assert.equal(validateDesk({...desk,passages:[{...p,originalSource:''}]}),null);
 const bundle=JSON.stringify({workId:"test",desk});
 assert.equal(importCorpus("test",desk,bundle),desk);
 assert.throws(()=>importCorpus("other",desk,bundle),/作品/);
 assert.throws(()=>importCorpus("test",{...desk,passages:[{...p,annotation:"different"}]},bundle),/同编号/);
 const imported=importCorpus("test",{schema:1,position:"",passages:[]},bundle);
 assert.deepEqual(imported,desk);
 const external={id:"paragraph",original:"Corpus example",originalSource:"Fixture p.2",annotation:"Note"};
 const merged=importCorpus("test",desk,JSON.stringify({workId:"test",passages:[external]}));
 assert.equal(merged.passages.length,2);
 assert.equal(annotationStale(merged.passages[1]),false);
 assert.throws(()=>importCorpus("test",desk,JSON.stringify({workId:"test",passages:[{...external,originalSource:""}]})),/来源/);
 assert.deepEqual(findPassages(imported,"Ｓynthetic"),[p]);
 assert.deepEqual(findPassages(imported,"合成"),[p]);
 assert.equal((await call(null)).status,401);assert.equal((await call('A',{revision:0,desk})).status,400);
 assert.equal((await call('A',{revision:0,desk,rightsConfirmed:true},'https://other.invalid')).status,403);
 assert.equal((await call('A',{revision:0,desk,rightsConfirmed:true})).status,200);
 const a=await call('A');assert.match(a.headers.get('cache-control'),/no-store/);assert.deepEqual(await a.json(),{revision:1,desk});assert.deepEqual(await (await call('B')).json(),{revision:0,desk:null});
 const updated={...desk,passages:[{...p,translation:'updated'}]};
 const writes=await Promise.all([call('A',{revision:1,desk:updated,rightsConfirmed:true}),call('A',{revision:1,desk,rightsConfirmed:true})]);assert.deepEqual(writes.map(r=>r.status).sort(),[200,409]);
 assert.equal((await call('A',{revision:0,desk,rightsConfirmed:true})).status,409);
 assert.equal((await call('B',{revision:0,desk:{schema:1,position:'',passages:[]},rightsConfirmed:false})).status,200);
 assert.equal((await (await call('A')).json()).revision,2);console.log('PASS: aligned excerpts, source metadata, stale annotation, rights confirmation, strict owner scope and concurrent save.');
}finally{await mf.dispose();}
