import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync,readdirSync} from 'node:fs';
import path from 'node:path';
import {randomBytes} from 'node:crypto';

const require=createRequire(import.meta.url);
const wr=createRequire(require.resolve('wrangler'));
const {Miniflare}=require(wr.resolve('miniflare'));
const {MockAgent}=require(wr.resolve('undici'));
const mock=new MockAgent();mock.disableNetConnect();
const root=path.resolve('dist/server');
const files=readdirSync(root,{recursive:true}).filter(f=>/\.m?js$/.test(f)&&f!=='index.js');
const mf=new Miniflare({modules:['index.js',...files].map(f=>({type:'ESModule',path:path.join(root,f)})),modulesRoot:root,compatibilityDate:'2026-05-15',compatibilityFlags:['nodejs_compat'],d1Databases:['DB'],r2Buckets:['BUCKET'],fetchMock:mock,bindings:{ADMIN_USER_IDS:'qa-admin',AI_CREDENTIALS_ENCRYPTION_KEY:randomBytes(32).toString('base64')}});
const user='library-A',other='library-B';
async function request(endpoint,actor=user,body,options={}){
 const response=await mf.dispatchFetch('https://study.test/api/'+endpoint,{
  method:body?'POST':'GET',
  headers:{...(actor?{'oai-authenticated-user-id':actor}:{}),...options},
  body:body?JSON.stringify(body):undefined,
 });
 return {status:response.status,cache:response.headers.get('cache-control'),body:await response.json()};
}
const stamp=new Date().toISOString(),past='2020-01-01T00:00:00.000Z';
const task=(kind,extras)=>({action:'save',kind,enabled:true,intervalHours:6,revision:0,target:'',...extras});
const state=async (kind,actor=user)=>(await request('task-center?kind='+kind,actor)).body;
const scan=async (kind,expected)=>assert.deepEqual((await state(kind)).runs.map(r=>r.status),expected);

try{
 const db=await mf.getD1Database('DB');
 for(const file of readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort()){
  for(const sql of readFileSync('drizzle/'+file,'utf8').split('--> statement-breakpoint').map(s=>s.trim()).filter(Boolean))await db.prepare(sql).run();
 }
 await db.prepare("INSERT INTO entries(user_id,id,title,content,status,work_id,review_on,updated_at) VALUES(?,?,?,?,?,?,?,?)").bind(user,'own-note','源氏物語','Original note','在读','genji','2020-01-01',stamp).run();
 await db.prepare("INSERT INTO entries(user_id,id,title,content,status,updated_at) VALUES(?,?,?,?,?,?)").bind(other,'other-note','源氏物語','Private note','在读',stamp).run();
 await db.prepare("INSERT INTO study_day_plans(user_id,day,version,payload,updated_at) VALUES(?,?,?,?,?)").bind(user,new Date(Date.now()+8*3600000).toISOString().slice(0,10),'fixture','{"tasks":[{"status":"planned"},{"status":"done"}]}',stamp).run();
 const project='8fc92743-2576-495d-b8ac-a31dedce4c52';
 await db.prepare("INSERT INTO research_projects(id,owner_id,payload,status,revision,updated_at) VALUES(?,?,?,?,?,?)").bind(project,user,JSON.stringify({title:'源氏物語',milestones:[{done:false},{done:true}],workbench:{reports:[{id:'test-r',report:{title:'Saved report'},at:stamp}]}}),'active',1,stamp).run();
 await db.prepare("INSERT INTO question_bank(id,owner_id,subject,section,payload,created_at,updated_at) VALUES(?,?,?,?,?,?,?)").bind('qb-test',user,'英语','reading','{"title":"Bank fixture"}',stamp,stamp).run();
 const up=await mf.dispatchFetch('https://study.test/api/humanities?mode=original',{method:'POST',headers:{'oai-authenticated-user-id':user,'X-File-Name':'original.txt'},body:'源氏物語'});
 assert.equal(up.status,200);
 const {id:fileId}=await up.json();

 assert.equal((await request('library-center',null)).status,401);
 assert.equal((await request('task-center',null)).status,401);
 assert.equal((await request('library-center?category=__proto__')).status,400);
 assert.equal((await request('task-center?kind=unknown')).status,400);
 const doc={id:'sample',revision:0,action:'save',metadata:{fileId,title:'源氏物語',author:'紫式部',source:'Public fixture',tags:'物哀',language:'ja',format:'txt'},body:'源氏物語\n\nもののあわれと歌を読む。'};
 const suggested=await request('humanities',user,{action:'suggest',title:doc.metadata.title,author:doc.metadata.author,filename:'original.txt',body:doc.body});
 assert.equal(suggested.status,200,JSON.stringify(suggested.body));
 assert.equal(suggested.body.language.id,'ja');
 assert.ok(suggested.body.works.some(r=>r.id==='work:genji'));
 assert.deepEqual(suggested.body.notes.map(r=>r.id),['own-note']);
 assert.deepEqual(suggested.body.projects.map(r=>r.id),[project]);
 assert.deepEqual((await request('humanities')).body,[]);
 assert.equal((await request('humanities',user,{...doc,metadata:{...doc.metadata,noteIds:['other-note']}})).status,400);
 const saved=await request('humanities',user,{...doc,metadata:{...doc.metadata,noteIds:['own-note'],domainEntity:'work:genji'}});
 assert.equal(saved.status,200,JSON.stringify(saved.body));
 const exact=await request('humanities?id=sample&revision=1');
 assert.deepEqual(exact.body.doc.metadata.noteIds,['own-note']);
 const analysis=await request('humanities',user,{action:'statistics',id:'sample',revision:1,exclude:true,custom:[]});
 assert.equal(analysis.status,200,JSON.stringify(analysis.body));

 for(const [category,href] of Object.entries({
  files:'/api/humanities?original='+fileId,
  notes:'/reading-notes#note/own-note',
  works:'/literature?work=genji#reader',
  analyses:'/humanities?run='+analysis.body.run,
  reports:'/?openProject='+project+'&openReport=test-r#projects',
  training:'/?bankItem=qb-test#studio',
 })){
  const data=await request('library-center?category='+category);
  assert.equal(data.status,200,category+' '+JSON.stringify(data.body));
  assert.equal(data.cache,'private, no-store');
  assert.ok(data.body.items.some(item=>item.href===href),category+' '+JSON.stringify(data.body));
  const foreign=await request('library-center?category='+category,other);
  assert.ok(!foreign.body.items.some(item=>item.href===href));
 }
 assert.equal((await request('library-center?category=references')).status,200);
 assert.equal((await request('library-center?category=notes&q=missing')).body.items.length,0);

 assert.equal((await request('task-center',user,task('study'),{Origin:'https://unrelated.example'})).status,403);
 assert.equal((await request('task-center',user,task('admissions',{target:'https://unrelated.example'}))).status,400);
 assert.equal((await request('task-center',other,task('document',{target:'sample'}))).status,404);
 assert.equal((await request('task-center',other,task('review'))).status,200);
 const competing=await Promise.all([request('task-center',user,task('study')),request('task-center',user,task('study'))]);
 assert.deepEqual(competing.map(x=>x.status).sort(),[200,409]);
 const run={action:'run',kind:'study',revision:1};
 const starts=await Promise.all([request('task-center',user,run),request('task-center',user,run)]);
 assert.deepEqual(starts.map(x=>x.status).sort(),[200,409]);
 await scan('study',['succeeded']);
 assert.match((await state('study')).runs[0].result.message,/1 项/);
 assert.deepEqual((await state('study',other)).runs,[]);

 assert.equal((await request('task-center',user,task('review'))).status,200);
 await db.prepare("UPDATE workspace_tasks SET next_at=? WHERE kind='review'").bind(past).run();
 await Promise.all([request('task-center',user,{action:'due'}),request('task-center',user,{action:'due'})]);
 await scan('review',['succeeded']);
 assert.match((await state('review')).runs[0].result.message,/1 条/);
 assert.deepEqual((await state('review',other)).runs,[]);
 const worker=await mf.getWorker();
 const alarm=await worker.scheduled({scheduledTime:Date.now(),cron:'*/15 * * * *'});
 assert.equal(alarm.outcome,'ok');
 assert.equal((await state('review',other)).runs.length,1);

 assert.equal((await request('task-center',user,task('document',{target:'sample'}))).status,200);
 assert.equal((await request('task-center',user,{id:'ignored',kind:'document',action:'run',revision:1})).status,200);
 assert.match((await state('document')).runs[0].result.href,/suggest=1/);
 assert.equal((await request('humanities',user,{action:'delete',id:'sample',revision:1})).status,200);
 await db.prepare("UPDATE workspace_tasks SET next_at=? WHERE owner_id=? AND kind='document'").bind(past,user).run();
 assert.equal((await request('task-center',user,{action:'due'})).status,200);
 assert.ok((await state('document')).runs.some(r=>r.status==='failed'&&r.result.message.includes('文档')));
 assert.equal((await request('task-center',user,task('document',{target:'sample',enabled:false,revision:1}))).status,200);
 assert.equal((await request('task-center',user,{action:'run',kind:'document',revision:2})).status,409);

 for(const kind of ['research','quality']){
  assert.equal((await request('task-center',user,task(kind))).status,200);
  assert.equal((await request('task-center',user,{action:'run',kind,revision:1})).status,200);
  await scan(kind,['succeeded']);
 }
 assert.equal((await request('task-center',user,task('chief',{target:'freeform'}))).status,400);
 assert.equal((await request('task-center',user,task('chief',{target:'weekly'}))).status,200);
 await db.prepare("UPDATE workspace_tasks SET next_at=? WHERE owner_id=? AND kind='chief'").bind(past,user).run();
 const proposed=await worker.scheduled({scheduledTime:Date.now(),cron:'*/15 * * * *'});
 assert.equal(proposed.outcome,'ok');
 const chiefRuns=(await state('chief')).runs;
 assert.equal(chiefRuns.length,1);
 assert.equal(chiefRuns[0].status,'succeeded',JSON.stringify(chiefRuns));
 assert.deepEqual(chiefRuns[0].result.proposal,{mode:'weekly',date:new Date(Date.now()+8*3600000).toISOString().slice(0,10),count:1,costUsd:0,status:'preview'});
 assert.deepEqual((await state('chief',other)).runs,[]);
 assert.equal((await request('task-center',user,task('chief',{target:'weekly',enabled:false,revision:1}))).status,200);
 assert.equal((await request('task-center',user,{action:'run',kind:'chief',revision:2})).status,409);
 const aiTask=task('ai',{target:'Shakespeare'});
 assert.equal((await request('task-center',user,aiTask)).status,400);
 assert.equal((await request('task-center',user,{...aiTask,confirm:true})).status,200);
 const admin=(body)=>request('admin/providers','qa-admin',body,{'Content-Type':'application/json','Origin':'https://study.test','oai-authenticated-user-email':'qa-admin@qa.invalid'});
 const configured=await admin({name:'Test Provider',protocol:'openai-compatible',baseUrl:'https://api.deepseek.com',model:'qa-model',currency:'USD',enabled:true,apiKey:'mock-secret',inputPrice:'2',cachedInputPrice:'0.5',outputPrice:'8'});
 assert.equal(configured.status,200,JSON.stringify(configured.body));
 assert.equal((await admin({action:'select-default',id:configured.body.provider.id,expectedRevision:configured.body.provider.revision})).status,200);
 const model=mock.get('https://api.deepseek.com');
 function mockResponse(value){
  model.intercept({path:'/chat/completions',method:'POST'}).reply(200,JSON.stringify({choices:[{finish_reason:'stop',message:{content:JSON.stringify(value)}}],usage:{prompt_tokens:100,completion_tokens:30}}));
 }
 const questionFixture={items:[{title:'Shakespeare and the stage',text:'',questions:[{stem:'Which Shakespeare play takes place in Verona and dramatizes a rivalry between two families?',options:['Hamlet','Romeo and Juliet','Macbeth','King Lear'],answer:'B',analysis:'The Montagues and Capulets are the rival families in the Verona setting of Romeo and Juliet.',tag:'Shakespeare'}]}]};
 const auditFixture={reviews:[{n:1,ok:true,answer:'B',reason:'The Capulets and Montagues belong to Romeo and Juliet.'}]};
 mockResponse(questionFixture);
 mockResponse(auditFixture);
 await db.prepare("UPDATE workspace_tasks SET next_at=? WHERE owner_id=? AND kind='ai'").bind(past,user).run();
 const generated=await worker.scheduled({scheduledTime:Date.now(),cron:'*/15 * * * *'});
 assert.equal(generated.outcome,'ok');
 const aiRuns=(await state('ai')).runs;
 assert.equal(aiRuns[0]?.status,'succeeded',JSON.stringify(aiRuns));
 const question=new URL(aiRuns[0].result.href,'https://study.test').searchParams.get('scheduledQuestion');
 const recovered=await request('ai-questions?result=1&requestId='+question);
 assert.equal(recovered.body.reviewStatus,'pending');
 assert.equal(recovered.body.items[0].title,'Shakespeare and the stage');
 assert.equal((await request('ai-questions?result=1&requestId='+question,other)).body.items,null);
 assert.equal((await request('library-center?category=training&q=Shakespeare')).body.items.length,0);

 // Run simultaneous legitimate submissions against the actual API, with a fake provider.
 const showcase='qa-showcase', origin={'Content-Type':'application/json','Origin':'https://study.test'};
 const submit=(id,actor=showcase)=>request('ai-questions',actor,{
  requestId:id,subject:'英语',topic:'Shakespeare',difficulty:'进阶',type:'literary',count:1,
 },origin);
 const settings=await request('ai-questions',showcase);
 assert.deepEqual(settings.body.limits,{maxCountPerRequest:10,maxPerWindow:10,windowSeconds:600,maxPerDay:30});
 let generationCalls=0,auditCalls=0,rejectAudit=false;
 model.intercept({path:'/chat/completions',method:'POST'}).reply(200,async options=>{
  const payload=await new Response(options.body).json();
  const isAudit=payload.messages[0].content.startsWith('你是独立审题员。');
  if(isAudit)auditCalls++;else generationCalls++;
  const value=isAudit?(rejectAudit?{reviews:[]}:auditFixture):questionFixture;
  return JSON.stringify({
   choices:[{finish_reason:'stop',message:{content:JSON.stringify(value)}}],
   usage:{prompt_tokens:100,completion_tokens:30},
  });
 }).persist();
 const submissions=await Promise.all(Array.from({length:12},(_,i)=>submit('showcase-fixture-'+i)));
 const admitted=submissions.filter(x=>x.status===200);
 const limited=submissions.filter(x=>x.status===429);
 assert.equal(admitted.length,10,JSON.stringify(submissions.map(x=>[x.status,x.body.error])));
 assert.equal(limited.length,2);
 assert.ok(limited.every(x=>x.body.limit.reason==='window'&&x.body.retryAfterSeconds>0));
 assert.deepEqual([generationCalls,auditCalls],[10,10]);
 const existing=admitted[0].body.requestId;
 for(const retry of await Promise.all([submit(existing),submit(existing)])){
  assert.equal(retry.status,200);
  assert.equal(retry.body.deduplicated,true);
 }
 const urlForResult='ai-questions?result=1&requestId='+existing;
 assert.equal((await request(urlForResult,showcase)).body.items[0].title,questionFixture.items[0].title);
 assert.equal((await request(urlForResult,other)).body.items,null);
 assert.deepEqual([generationCalls,auditCalls],[10,10]);
 const aged=new Date(Date.now()-11*60_000).toISOString();
 await db.prepare("UPDATE ai_question_jobs SET created_at=? WHERE owner_id=?").bind(aged,showcase).run();
 assert.equal((await submit('showcase-fixture-window-reset')).status,200);
 assert.deepEqual([generationCalls,auditCalls],[11,11]);
 const denied='qa-daily-limit';
 for(let i=0;i<30;i++){
  await db.prepare("INSERT INTO ai_question_jobs(id,owner_id,request_hash,status,model,created_at,updated_at) VALUES(?,?,?,'failed',?,?,?)")
   .bind('old-fixture-'+i,denied,'old-hash','qa-model',aged,aged).run();
 }
 const daily=await submit('showcase-fixture-daily',denied);
 assert.equal(daily.status,429);
 assert.equal(daily.body.limit.reason,'daily');
 assert.deepEqual([generationCalls,auditCalls],[11,11]);

 rejectAudit=true;
 const invalid='showcase-fixture-audit-rejected';
 const failed=await submit(invalid);
 assert.equal(failed.status,422);
 assert.match(failed.body.error,/独立审题未完成.*本次未保存题目/);
 const stateAfterFailure=await request('ai-questions?result=1&requestId='+invalid,showcase);
 assert.equal(stateAfterFailure.body.progress.stage,'failed');
 assert.equal(stateAfterFailure.body.progress.recordedCalls,2);
 assert.equal(stateAfterFailure.body.progress.failedCalls,1);
 assert.equal(stateAfterFailure.body.items,null);
 assert.deepEqual([generationCalls,auditCalls],[12,12]);
 console.log('PASS: exactly 10 of 12 simultaneous batches; no model calls for blocked/duplicate/recovery requests; rolling and daily caps; failed audit never returns questions.');

 const pool=mock.get('https://bkzs.pku.edu.cn'),url='/zslb/bss/index.htm';
 pool.intercept({path:url}).reply(200,'<h1>北京大学招生通知公告页面，用于检查真实 HTML 文本的基线 123456789</h1>');
 assert.equal((await request('task-center',user,task('admissions',{target:'pku'}))).status,200);
 assert.equal((await request('task-center',user,{action:'run',kind:'admissions',revision:1})).status,200);
 await scan('admissions',['succeeded']);
 assert.match((await state('admissions')).runs[0].result.message,/基线/);
 pool.intercept({path:url}).reply(503,'unavailable');
 await db.prepare("UPDATE workspace_tasks SET next_at=? WHERE owner_id=? AND kind='admissions'").bind(past,user).run();
 assert.equal((await request('task-center',user,{action:'due'})).status,200);
 assert.ok((await state('admissions')).runs.some(r=>r.status==='failed'&&r.result.message.includes('503')));
 mock.assertNoPendingInterceptors();
 console.log('PASS: private library, confirmed upload suggestions, task ownership, deduplication, cron, pause and error records.');
}finally{await mf.dispose();await mock.close();}
