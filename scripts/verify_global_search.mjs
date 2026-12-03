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

const url='https://study.test/api/global-search';
const call=(user,params)=>mf.dispatchFetch(url+'?'+new URLSearchParams(params),{headers:user?{'oai-authenticated-user-id':user,'oai-authenticated-user-email':user+'@qa.invalid'}:{}});
async function data(user,params){const r=await call(user,params);assert.equal(r.status,200,await r.clone().text());assert.match(r.headers.get('cache-control'),/no-store/);return r.json();}
try{
 const db=await mf.getD1Database('DB');for(const f of readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort())for(const sql of readFileSync('drizzle/'+f,'utf8').split('--> statement-breakpoint').map(s=>s.trim()).filter(Boolean))await db.prepare(sql).run();
 const now=new Date().toISOString();
 for(let i=0;i<18;i++)await db.prepare("INSERT INTO entries(user_id,id,title,content,status,updated_at) VALUES(?,?,?,?,?,?)").bind('A','n'+i,'SearchFixture '+i,'literal 100%','在读',now).run();
 await db.prepare("INSERT INTO entries(user_id,id,title,content,status,updated_at) VALUES(?,?,?,?,?,?)").bind('B','foreign','SearchFixture foreign','PRIVATE_B','在读',now).run();
 await db.prepare("UPDATE entries SET folder='trash' WHERE user_id='A' AND id='n0'").run();
 assert.equal((await call(null,{q:'SearchFixture'})).status,401);assert.equal((await call('A',{q:'',category:'notes'})).status,400);
 const first=(await data('A',{q:'SearchFixture',category:'notes'})).groups[0];assert.equal(first.items.length,15);assert.equal(first.next,15);
 const second=(await data('A',{q:'SearchFixture',category:'notes',offset:'15'})).groups[0];assert.equal(second.items.length,2);assert.equal(second.next,null);assert.equal(new Set([...first.items,...second.items].map(x=>x.id)).size,17);assert.ok(!JSON.stringify(first).includes('foreign'));
 assert.equal((await data('A',{q:'PRIVATE_B',category:'notes'})).groups[0].items.length,0);
 assert.equal((await data('A',{q:'%',category:'notes'})).groups[0].items.length,15);
 const lit=(await data('A',{q:'Hamlet',category:'literature',language:'en'})).groups[0];assert.ok(lit.items.some(x=>x.id==='world_en-hamlet'));
 assert.equal((await data('A',{q:'Hamlet',category:'literature',language:'ja'})).groups[0].items.length,0);
 const row={id:'ai-fixture-a',title:'BankFixture',subject:'英语',section:'reading',difficulty:'进阶',questions:[{stem:'A unique stem',tag:'Topic',answer:'PRIVATE_ANSWER',analysis:'PRIVATE_ANALYSIS'}]};
 await db.prepare("INSERT INTO question_bank(id,owner_id,subject,section,difficulty,source,review_status,payload,revision,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)").bind(row.id,'A',row.subject,row.section,row.difficulty,'ai','pending',JSON.stringify(row),1,now,now).run();
 const bank=(await data('A',{q:'unique stem',category:'bank'})).groups[0];assert.equal(bank.items.length,1);assert.ok(!JSON.stringify(bank).includes('PRIVATE_ANSWER'));assert.ok(!JSON.stringify(bank).includes('PRIVATE_ANALYSIS'));assert.equal((await data('B',{q:'unique stem',category:'bank'})).groups[0].items.length,0);
 assert.equal((await data('A',{q:'PRIVATE_ANSWER',category:'bank'})).groups[0].items.length,0);
 // Exercise the same visibility predicate through actual project API mutations.
 const codes={A:crypto.randomUUID(),B:crypto.randomUUID()};
 for(const u of ['A','B'])await db.prepare("INSERT INTO research_memberships(user_id,id,role,state,change_id,created_at,updated_at) VALUES(?,?,'member','active',?,?,?)").bind(u,codes[u],crypto.randomUUID(),now,now).run();
 const post=async(u,endpoint,b)=>{const r=await mf.dispatchFetch('https://study.test/api/'+endpoint,{method:'POST',headers:{'oai-authenticated-user-id':u,'oai-authenticated-user-email':u+'@qa.invalid','Content-Type':'application/json','Origin':'https://study.test'},body:JSON.stringify(b)});const value=await r.json();assert.ok(r.ok,JSON.stringify(value));return value;};
 const created=await post('A','research-projects',{action:'create',title:'ProjectFixture',question:'PRIVATE_PROJECT_QUESTION'});
 const projectHits=async u=>(await data(u,{q:'ProjectFixture',category:'projects'})).groups[0].items;
 assert.equal((await projectHits('A'))[0].id,created.id);assert.deepEqual(await projectHits('B'),[]);
 await post('A','research-projects',{action:'invite',id:created.id,revision:1,code:codes.B});
 const invited=await projectHits('B');assert.equal(invited.length,1);assert.ok(!JSON.stringify(invited).includes('PRIVATE_PROJECT_QUESTION'));
 await post('B','research-projects',{action:'respond',id:created.id,revision:2,accept:true});
 assert.equal((await projectHits('B')).length,1);
 await db.prepare("UPDATE research_memberships SET state='suspended' WHERE user_id='B'").run();assert.deepEqual(await projectHits('B'),[]);
 await post('A','references',{version:null,action:'create',kind:'article',title:'ReferenceFixture',authors:['Author'],year:'2024',venue:'Journal',status:'reading',tags:['topic'],noteIds:[],projectIds:[]});
 const ownRef=(await data('A',{q:'ReferenceFixture',category:'references'})).groups[0].items;assert.equal(ownRef.length,1);assert.ok(ownRef[0].href.includes('openReference='));
 assert.equal((await data('B',{q:'ReferenceFixture',category:'references'})).groups[0].items.length,0);
 const all=await data('A',{q:'SearchFixture'});assert.equal(all.groups.length,13);
 const workHits=(await data("A",{q:"雪国",category:"literary-entities"})).groups[0].items;
 assert.ok(workHits.some(r=>r.id==="work:kawabata:雪国"));
 assert.equal((await data("A",{q:"北京大学",category:"admissions"})).groups[0].items[0].href,"/?admissionSchool=pku#admissions");const entity=(await data("A",{q:"Natsume Sōseki",category:"literary-entities"})).groups[0].items;assert.ok(entity.some(r=>r.id==="author:soseki"));console.log('PASS: global search authentication, literal keyword, pagination, private note and question isolation, trash exclusion, metadata filters and no answer exposure.');
}finally{await mf.dispose();}
