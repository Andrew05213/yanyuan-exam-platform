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
const call=(user,query="",body)=>mf.dispatchFetch("https://study.test/api/humanities"+query,{
 method:body?"POST":"GET",headers:user?{"oai-authenticated-user-id":user}:{},body:body?JSON.stringify(body):undefined
});
try{
 const db=await mf.getD1Database("DB");
 for(const sql of readFileSync("drizzle/0030_humanities.sql","utf8").split("--> statement-breakpoint"))await db.prepare(sql.trim()).run();
 const doc={id:"sample",revision:0,action:"save",metadata:{title:"Moon",domainEntity:"work:genji",author:"QA",source:"Fixture",tags:"",language:"und",format:"paste"},body:"The moon, the moon.\nThe sea."};
 assert.equal((await call(null)).status,401);
 assert.equal((await call("a","",{...doc,body:""})).status,400);
 assert.equal((await call("a","",doc)).status,200);
 assert.equal((await call("a","",doc)).status,409);
 assert.equal((await call("b","?id=sample&revision=1")).status,404);
 const r=await call("a","",{id:"sample",revision:1,action:"statistics",exclude:true,custom:[]});
 assert.equal(r.status,200,await r.clone().text());
 const {run}=await r.json(),saved=await (await call("a","?run="+run)).json();
 assert.deepEqual(saved.result.rows.find(r=>r.word==="moon").hits.map(h=>h.start),[4,14]);
 assert.equal((await call("b","?run="+run)).status,404);
 const archive="?archive=1&entity="+encodeURIComponent("work:genji");
 assert.deepEqual((await (await call("a",archive)).json()).reports.map(item=>item.id),[run]);
 assert.deepEqual((await (await call("b",archive)).json()).reports,[]);
 assert.equal((await call("a","",{...doc,metadata:{...doc.metadata,domainEntity:"missing"}})).status,400);
 assert.equal((await call("a","",{...doc,revision:1,body:"The sun."})).status,200);
 assert.equal((await (await call("a","?id=sample&revision=1")).json()).doc.body,doc.body);
 assert.equal((await call("a","",{id:"sample",revision:2,action:"delete"})).status,200);
 assert.equal((await call("a","?run="+run)).status,404);
 console.log("PASS compiled Worker and D1: owner isolation, edits, grounding, stale writes, cascade deletion");
}finally{await mf.dispose();}
