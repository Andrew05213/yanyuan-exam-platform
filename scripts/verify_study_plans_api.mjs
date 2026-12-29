import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync,readdirSync} from 'node:fs';
import path from 'node:path';
const require=createRequire(import.meta.url),{Miniflare}=require(createRequire(require.resolve('wrangler')).resolve('miniflare'));
const root=path.resolve('dist/server'),modules=['index.js',...readdirSync(root,{recursive:true}).filter(f=>/\.m?js$/.test(f)&&f!=='index.js')];
const mf=new Miniflare({modules:modules.map(f=>({type:'ESModule',path:path.join(root,f)})),modulesRoot:root,compatibilityDate:'2026-05-15',compatibilityFlags:['nodejs_compat'],d1Databases:['DB'],r2Buckets:['BUCKET']});
const date=new Date(Date.now()+8*3600000).toISOString().slice(0,10);
async function call(user,b,extra={}){const r=await mf.dispatchFetch('https://study.test/api/study-plans'+(b?'':'?date='+date),{method:b?'POST':'GET',headers:{...(user?{'oai-authenticated-user-id':user,'oai-authenticated-user-email':user+'@qa.invalid'}:{}),...(b?{'Content-Type':'application/json'}:{}),...extra},body:b?JSON.stringify({date,...b}):undefined});return {status:r.status,body:await r.json(),cache:r.headers.get('cache-control')};}
try{
 const db=await mf.getD1Database('DB');for(const f of readdirSync('drizzle').filter(f=>f.endsWith('.sql')&&f<'0036').sort())for(const q of readFileSync('drizzle/'+f,'utf8').split('--> statement-breakpoint').map(s=>s.trim()).filter(Boolean))await db.prepare(q).run();
 const query=async(user,params)=>{
   const r=await mf.dispatchFetch('https://study.test/api/study-plans?'+new URLSearchParams({date,...params}),{headers:{'oai-authenticated-user-id':user}})
   return {status:r.status,body:await r.json()}
 }
 const record=(owner,id,stamp)=>db.prepare("INSERT INTO archive_records(id,owner_id,kind,school_id,title,payload,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?)").bind(id,owner,'error-set','pku','Group '+id,'{"raw":"unlisted body"}',stamp,stamp)
 await record('OLDER','old-only',new Date().toISOString()).run()
 const pre=(await call('OLDER')).body
 const oldTask=pre.candidates.find(c=>c.sourceId==='old-only')
 const future=new Date(Date.parse(date+'T00:00:00Z')+86400000).toISOString().slice(0,10)
 const oldSave=await call('OLDER',{action:'reschedule',taskId:oldTask.id,due:future,rescheduleVersion:null})
 assert.equal(oldSave.status,200,JSON.stringify(oldSave.body))
 for(const file of readdirSync('drizzle').filter(f=>f.endsWith('.sql')&&f>='0036').sort())
   for(const statement of readFileSync('drizzle/'+file,'utf8').split('--> statement-breakpoint').map(x=>x.trim()).filter(Boolean))await db.prepare(statement).run()
 const after=(await call('OLDER')).body.candidates[0]
 assert.deepEqual([after.due,after.rescheduleVersion],[future,oldSave.body.rescheduleVersion])
 assert.equal((await db.prepare("SELECT source_id AS id FROM study_review_reschedules WHERE user_id='OLDER'").first()).id,null)
 assert.equal((await call('OLDER',{action:'reschedule',taskId:after.id,due:date,rescheduleVersion:after.rescheduleVersion})).status,200)
 assert.equal((await db.prepare("SELECT source_id AS id FROM study_review_reschedules WHERE user_id='OLDER'").first()).id,'old-only')
 for(const user of ['A','B'])await db.prepare("INSERT INTO entries(user_id,id,title,content,status,updated_at,review_on) VALUES(?,?,?,?,?,?,?)").bind(user,'same_note','Title '+user,'PRIVATE_BODY_'+user,'在读',new Date().toISOString(),date).run();
 assert.equal((await call(null)).status,401);
 const a=await call('A');assert.equal(a.status,200,JSON.stringify(a.body));assert.match(a.cache,/no-store/);assert.equal(a.body.candidates.length,1);assert.equal(a.body.candidates[0].title,'Title A');assert.ok(!JSON.stringify(a.body).includes('PRIVATE_BODY'));assert.ok(!JSON.stringify(a.body).includes('Title B'));const id=a.body.candidates[0].id;
 const body={version:null,budgetMinutes:45,selected:[id],manual:[{id:'manual-fixture',title:'English reading',subject:'英语',track:'通用',minutes:20,priority:1}]};
 assert.equal((await call('A',{action:'preview',...body},{Origin:'https://elsewhere.invalid'})).status,403);
 const preview=await call('A',{action:'preview',...body});assert.equal(preview.status,200,JSON.stringify(preview.body));assert.equal(preview.body.plan.tasks.length,2);assert.equal((await call('A')).body.version,null);
 let saved=await call('A',{action:'save',...body});assert.equal(saved.status,200,JSON.stringify(saved.body));let version=saved.body.version;assert.equal((await call('A',{action:'save',...body})).status,409);
 assert.equal((await call('B')).body.version,null);assert.equal((await call('B',{action:'delete',version,confirm:true})).status,409);
 const feedback={action:'feedback',version,taskId:id,status:'done',actualMinutes:12,note:'Reviewed',outcome:'good'};
 const race=await Promise.all([call('A',feedback),call('A',feedback)]);assert.deepEqual(race.map(x=>x.status).sort(),[200,409]);saved=race.find(x=>x.status===200);version=saved.body.version;
 assert.equal(saved.body.plan.tasks[0].review.level,1);assert.equal(saved.body.plan.tasks[0].actualMinutes,12);
 const read=await call('A');assert.equal(read.body.weekStats.done,1);assert.equal(read.body.weekStats.actualMinutes,12);assert.equal(read.body.weekStats.tracks['阅读研究'].actual,12);assert.equal(read.body.monthStats.done,1);assert.equal(read.body.monthStats.actualMinutes,12);assert.equal(read.body.monthStats.days,1);assert.equal(read.body.monthStart,date.slice(0,7)+'-01');assert.ok(read.body.monthEnd>=date);assert.equal((await call('B')).body.monthStats.actualMinutes,null);assert.deepEqual(read.body.attempts,[]);assert.ok(read.body.candidates[0].due>date);
 assert.equal((await call('A',{action:'save',...body,version,budgetMinutes:0})).status,409);
 assert.equal((await call('A',{action:'feedback',version,taskId:id,status:'done',actualMinutes:12,evidenceId:'nonexistent'})).status,404);
 await db.prepare("INSERT INTO archive_records(id,owner_id,kind,school_id,title,payload,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?)").bind('attempt-B','B','written-attempt','pku','B attempt','{}',new Date().toISOString(),new Date().toISOString()).run();
 assert.equal((await call('A',{action:'feedback',version,taskId:id,status:'done',actualMinutes:12,evidenceId:'attempt-B'})).status,404);
 await db.prepare("INSERT INTO archive_records(id,owner_id,kind,school_id,title,payload,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?)").bind('attempt-A','A','written-attempt','pku','A attempt','{}',new Date().toISOString(),new Date().toISOString()).run();
 assert.deepEqual((await call('A')).body.attempts.map(a=>a.id),['attempt-A']);
 const linked=await call('A',{action:'feedback',version,taskId:id,status:'done',actualMinutes:12,evidenceId:'attempt-A',note:'Reviewed'});assert.equal(linked.status,200,JSON.stringify(linked.body));version=linked.body.version;assert.equal(linked.body.plan.tasks[0].evidence.id,'attempt-A');
 const extra=await call('A',{action:'extra',version,id:'extra-fixture',title:'Extra',subject:'英语',track:'通用',actualMinutes:null,note:'Recorded'});assert.equal(extra.status,200,JSON.stringify(extra.body));version=extra.body.version;
 const ref=await call('A',{action:'reflection',version,challenge:'Time',judgment:'Focus',next:'Review'});assert.equal(ref.status,200,JSON.stringify(ref.body));version=ref.body.version;
 assert.equal((await call('A')).body.plan.reflection.next,'Review');assert.equal((await call('B')).body.plan.reflection.next,'');
 assert.equal((await call('A',{action:'delete',version,confirm:true})).status,200);
 assert.equal((await call('A')).body.version,null);assert.equal((await db.prepare("SELECT count(*) AS n FROM entries").first()).n,2);
 const rest=await call('A',{action:'save',version:null,budgetMinutes:0,selected:[id],manual:[]});assert.equal(rest.status,200);assert.equal(rest.body.plan.tasks.length,0);
 const task={action:'add-task',id:'manual-quick',title:'  阅读一篇  ',minutes:15};
 assert.equal((await call('A',{...task,version:rest.body.version})).status,400);
 const added=await call('A',{...task,version:rest.body.version,expandBudget:true});
 assert.equal(added.status,200,JSON.stringify(added.body));
 assert.equal(added.body.plan.tasks[0].title,'阅读一篇');
 assert.equal(added.body.plan.budgetMinutes,15);
 assert.equal((await call('A',{...task,version:rest.body.version,expandBudget:true})).status,409);
 const recorded=await call('A',{action:'feedback',version:added.body.version,taskId:task.id,status:'done',actualMinutes:12,note:'已复习'});
 const second=await call('A',{...task,id:'manual-quick-2',title:'听力练习',minutes:5,version:recorded.body.version,expandBudget:true});
 assert.equal(second.status,200,JSON.stringify(second.body));
 assert.equal(second.body.plan.budgetMinutes,25);
 assert.deepEqual(second.body.plan.tasks[0],recorded.body.plan.tasks[0]);
 assert.equal(second.body.plan.tasks[1].breakBefore,5);
 const reduced=await call('A',{action:'set-budget',version:second.body.version,budgetMinutes:0});
 assert.equal(reduced.status,200,JSON.stringify(reduced.body));
 assert.equal(reduced.body.plan.budgetMinutes,0);
 assert.deepEqual(reduced.body.plan.tasks,second.body.plan.tasks);
 assert.equal((await call('A',{action:'set-budget',version:second.body.version,budgetMinutes:50})).status,409);
 assert.equal((await call('A',{action:'set-budget',version:reduced.body.version,budgetMinutes:-5})).status,400);
 assert.equal((await call('A')).body.plan.budgetMinutes,0);
 assert.equal((await call('B')).body.plan.tasks.length,0);
 const now=new Date().toISOString();await db.prepare("INSERT INTO archive_records(id,owner_id,kind,school_id,title,payload,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?)").bind('error-fixture','A','error-set','pku','Review mistakes','{}',now,now).run();
 const candidate=(await call('A')).body.candidates.find(x=>x.kind==='error-review'&&x.sourceId==='error-fixture');assert.ok(candidate);assert.equal(candidate.href,'#mistake/error-fixture');assert.ok(!(await call('B')).body.candidates.some(x=>x.sourceId==='error-fixture'));
 const later=new Date(Date.parse(date+'T00:00:00Z')+3*86400000).toISOString().slice(0,10);const schedule=await call('A',{action:'reschedule',taskId:candidate.id,due:later,rescheduleVersion:null});assert.equal(schedule.status,200,JSON.stringify(schedule.body));assert.equal((await call('A')).body.candidates.find(x=>x.id===candidate.id).due,later);assert.equal((await call('B',{action:'reschedule',taskId:candidate.id,due:later,rescheduleVersion:null})).status,404);
 {
 // A task older than the window is looked up under the current principal, stays reachable
 // for feedback, and returns once due even with newer unscheduled records on file.
 const epoch='2020-10-01T12:00:00.000Z',focus='first-error'
 await record('QUEUE',focus,epoch).run()
 await db.batch(Array.from({length:65},(_,i)=>record('QUEUE','recent-'+i,now)))
 const ordinary=await call('QUEUE')
 assert.equal(ordinary.body.candidates.length,40)
 assert.equal(ordinary.body.more.errors,true)
 assert.equal(ordinary.body.candidates.some(s=>s.sourceId===focus),false)
 const extraPage=await query('QUEUE',{queue:'error-review',offset:40})
 assert.equal(extraPage.body.items.length,26)
 assert.equal(extraPage.body.next,null)
 const all=ordinary.body.candidates.concat(extraPage.body.items)
 assert.equal(new Set(all.map(s=>s.id)).size,66)
 assert.equal(JSON.stringify(all).includes('unlisted body'),false)
 const linked=await query('QUEUE',{reviewError:focus})
 const source=linked.body.candidates.find(s=>s.sourceId===focus)
 assert.equal(source.href,'#mistake/'+focus)
 assert.equal((await query('B',{reviewError:focus})).body.candidates.some(s=>s.sourceId===focus),false)
 for(const params of [{reviewError:'..'},{queue:'private'},{queue:'note-review',offset:'-1'}])assert.equal((await query('QUEUE',params)).status,400)
 const one={action:'reschedule',taskId:source.id,reviewError:focus,due:date,rescheduleVersion:null,requestId:crypto.randomUUID()}
 assert.equal((await call('B',one)).status,404)
 assert.equal((await call('QUEUE',{...one,requestId:'bad'})).status,400)
 const receipts=await Promise.all(Array.from({length:3},()=>call('QUEUE',one)))
 assert.deepEqual(receipts.map(r=>r.status),[200,200,200])
 assert.equal(new Set(receipts.map(r=>r.body.rescheduleVersion)).size,1)
 assert.equal((await call('QUEUE',{...one,due:later})).status,409)
 assert.equal((await call('QUEUE',{...one,requestId:crypto.randomUUID()})).status,409)
 const rediscovered=await call('QUEUE')
 assert.equal(rediscovered.body.candidates[0].sourceId,focus)
 const form={version:null,budgetMinutes:30,selected:[source.id],manual:[],reviewError:focus}
 const preview=await call('QUEUE',{action:'preview',...form})
 const saved=await call('QUEUE',{action:'save',...form,token:preview.body.token})
 assert.equal(saved.status,200)
 const reviewed=await call('QUEUE',{action:'feedback',taskId:source.id,status:'done',actualMinutes:15,version:saved.body.version,note:'Check',outcome:'good'})
 assert.equal(reviewed.status,200)
 assert.equal((await call('QUEUE')).body.candidates.find(s=>s.sourceId===focus).due,later)
 assert.equal((await call('QUEUE',{action:'feedback',taskId:source.id,status:'done',actualMinutes:15,version:reviewed.body.version,outcome:'good'})).status,400)
 assert.equal((await db.prepare("SELECT count(*) n FROM study_review_events WHERE user_id='QUEUE'").first()).n,1)
 console.log('PASS: old and upgraded scheduling, direct source after 65 newer groups, second page, replay, owner isolation, one feedback event.')
 }
 console.log('PASS: private study planner, real source, preview, budget/rest, revision race, review schedule, weekly stats, extra records, reflection and deletion.');
}finally{await mf.dispose();}
