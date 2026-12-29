import { renderStudy } from './render-study-test.mjs'
// Test owner-scoped summary and static page contract without production access.
import assert from 'node:assert/strict';
import {randomBytes,randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import {readFileSync,readdirSync} from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
const require=createRequire(import.meta.url),wrangler=createRequire(require.resolve('wrangler'));
const {Miniflare}=require(wrangler.resolve('miniflare')),{MockAgent}=require(wrangler.resolve('undici'));
const upstream=new MockAgent();upstream.disableNetConnect();
const root=path.resolve(import.meta.dirname,'..'),serverRoot=path.join(root,'dist/server');
const read=p=>readFileSync(path.join(root,p),'utf8');
const modules=readdirSync(serverRoot,{recursive:true}).filter(f=>/\.(m?js)$/.test(f)&&f!=='index.js');
const mf=new Miniflare({modules:[{type:'ESModule',path:path.join(serverRoot,'index.js')},...modules.map(f=>({type:'ESModule',path:path.join(serverRoot,f)}))],modulesRoot:serverRoot,compatibilityDate:'2026-05-15',compatibilityFlags:['nodejs_compat'],d1Databases:['DB'],r2Buckets:['BUCKET'],fetchMock:upstream,bindings:{ADMIN_USER_IDS:'qa-admin',AI_CREDENTIALS_ENCRYPTION_KEY:randomBytes(32).toString('base64')}});
async function call(user){const r=await mf.dispatchFetch('https://study.test/api/today',{headers:user?{'oai-authenticated-user-id':user,'oai-authenticated-user-email':user+'@qa.invalid'}:{}});return {status:r.status,body:await r.json(),cache:r.headers.get('cache-control')};}
try{
 const db=await mf.getD1Database('DB');
 for(const f of readdirSync(path.join(root,'drizzle')).filter(f=>f.endsWith('.sql')).sort())for(const sql of read('drizzle/'+f).split('--> statement-breakpoint').map(s=>s.trim()).filter(Boolean))await db.prepare(sql).run();
 const today=new Date(Date.now()+8*3600000).toISOString().slice(0,10),now=new Date().toISOString();
 for(const user of ['A','B']){
  await db.prepare("INSERT INTO entries(user_id,id,title,content,status,updated_at,review_on) VALUES(?,?,?,?,?,?,?)").bind(user,'same_note','Title '+user,'PRIVATE_BODY_'+user,'在读',now,today).run();
  await db.prepare("INSERT INTO archive_records(id,owner_id,kind,school_id,title,payload,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?)").bind('error-'+user,user,'error-set','pku','Archive '+user,JSON.stringify({secret:'PRIVATE_PAYLOAD_'+user}),now,now).run();
 }
 await db.prepare("INSERT INTO archive_records(id,owner_id,kind,school_id,title,payload,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?)")
  .bind('packet-B','B','packet','pku','Packet B','{}',now,now).run();
 for(const folder of ['archived','trash']){
  await db.prepare("INSERT INTO entries(user_id,id,title,content,status,updated_at,review_on,folder) VALUES(?,?,?,?,?,?,?,?)")
   .bind('A',folder,'Inactive '+folder,'Do not summarize','在读',now,today,folder).run();
 }
 assert.equal((await call(null)).status,401);
 const a=await call('A');assert.equal(a.status,200,JSON.stringify(a.body));assert.match(a.cache,/no-store/);
 assert.equal(a.body.today,today);assert.equal(a.body.dueCount,1);assert.equal(a.body.errorSets,1);assert.equal(a.body.notesUpdatedToday,1);assert.equal(a.body.recordsUpdatedToday,1);
 assert.equal(a.body.due[0].title,'Title A');assert.equal(a.body.recentRecords[0].title,'Archive A');assert.equal(a.body.recentRecords[0].id,'error-A');assert.equal(a.body.latestPacket,null);
 assert.deepEqual(a.body.recentNotes.map(note=>note.title),['Title A']);
 assert.ok(!JSON.stringify(a.body).includes('PRIVATE_'));assert.ok(!JSON.stringify(a.body).includes('Title B'));assert.ok(!JSON.stringify(a.body).includes('Archive B'));
 const b=await call('B');assert.equal(b.body.due[0].title,'Title B');assert.equal(b.body.latestPacket.id,'packet-B');
 // Metadata only. Include another owner's more recent paper and a stale
 // cloud draft for a submitted attempt, neither may be offered for resuming.
 const privateOwner='owner-agenda',other='other-agenda'
 const seedArchive=async(owner,id,kind,title,payload,at=now)=>{
  await db.prepare("INSERT INTO archive_records(id,owner_id,kind,school_id,title,payload,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?)")
   .bind(id,owner,kind,'pku',title,JSON.stringify(payload),at,at).run()
 }
 const attempt='written-attempt-00000000-0000-4000-8000-000000000001'
 const open={kind:'written',count:7,createdAt:now,blocks:['PRIVATE_QUESTION']}
 const testDraft={attemptId:attempt,answers:{1:'A',4:'PRIVATE_ANSWER',5:'   '},elapsedSeconds:312.7,index:1,position:'4',flags:['1','5'],paperDate:now}
 await seedArchive(privateOwner,'open-paper','packet','Open',open,new Date(Date.now()-86400000).toISOString())
 await seedArchive(privateOwner,'done-paper','packet','Completed',open)
 await seedArchive(privateOwner,attempt,'written-attempt','Submitted',{packet:{id:'done-paper'}})
 await seedArchive(other,'other-paper','packet','PRIVATE_PEER',open)
 for(const packet of ['open-paper','done-paper','other-paper']){
  await db.prepare("INSERT INTO exam_drafts(user_id,packet_id,revision,payload) VALUES(?,?,1,?)")
   .bind(privateOwner,packet,JSON.stringify({...testDraft,attemptId:packet==='done-paper'?attempt:attempt.slice(0,-1)+'2'})).run()
 }
 const start=new Date(Date.now()+8*3600000+86400000).toISOString().slice(0,10)+'T08:30'
 await db.prepare("INSERT INTO admissions_plans(user_id,payload,version,updated_at) VALUES(?,?,?,?)")
  .bind(privateOwner,JSON.stringify({year:Number(today.slice(0,4)),schoolIds:['pku','thu'],preferredSchool:'thu',language:'日语',evidence:['PRIVATE_BACKGROUND'],exams:[{schoolId:'thu',start:'2020-01-01T12:00',end:'2020-01-01T14:00'},{schoolId:'pku',start,end:start.slice(0,11)+'10:30',location:'PRIVATE_ADDRESS',from:'PRIVATE_LOCATION'}]}),'v1',now).run()
 const agenda=await call(privateOwner)
 assert.equal(agenda.status,200)
 assert.deepEqual(agenda.body.resume,{id:'open-paper',title:'Open',count:7,answered:2,flagged:2,position:4,elapsedSeconds:312})
 assert.equal(agenda.body.goal.selection.id,'thu')
 assert.equal(agenda.body.goal.selection.languageId,'ja')
 assert.equal(agenda.body.goal.selection.unavailable,false)
 assert.equal(agenda.body.goal.count,2)
 assert.equal(agenda.body.goal.exam.id,'pku')
 assert.equal(agenda.body.goal.exam.ongoing,false)
 assert.equal(agenda.body.goal.exam.start,start)
 assert.doesNotMatch(JSON.stringify(agenda.body),/PRIVATE_/)
 const peer=await call(other)
 assert.equal(peer.body.resume,null)
 assert.equal(peer.body.goal,null)
 await db.prepare("UPDATE exam_drafts SET payload='invalid' WHERE user_id=? AND packet_id='open-paper'").bind(privateOwner).run()
 assert.equal((await call(privateOwner)).body.resume,null)
 console.log('PASS: owner-only agenda, valid scheduled exams, answer-free progress, cross-account, stale, submitted and invalid draft exclusion.')
 const empty=await call('C');assert.equal(empty.body.dueCount,0);assert.deepEqual(empty.body.recentNotes,[]);
 for(const user of ['A','B']){
  const essay={originalText:'PRIVATE_FULL_ESSAY_'+user,firstReview:{priorities:['Fix logic '+user]}};
  const oral={item:{language:'English',prompt:'PRIVATE_PROMPT_'+user},nextStep:'Practice speaking '+user,answer:'PRIVATE_ANSWER_'+user};
  for(const [kind,payload] of [['essay',essay],['oral-attempt',oral]])await db.prepare('INSERT INTO archive_records(id,owner_id,kind,school_id,title,payload,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?)').bind(kind+'-'+user,user,kind,'pku','Review '+user,JSON.stringify(payload),now,now).run();
 }
 const subjective=async user=>{const r=await mf.dispatchFetch('https://study.test/api/subjective-review',{headers:user?{'oai-authenticated-user-id':user}:{}});return {status:r.status,body:await r.json(),cache:r.headers.get('cache-control')};};
 assert.equal((await subjective(null)).status,401);
 const reviewA=await subjective('A');assert.equal(reviewA.status,200);assert.match(reviewA.cache,/no-store/);assert.equal(reviewA.body.items.length,2);assert.deepEqual(new Set(reviewA.body.items.map(x=>x.focus)),new Set(['Fix logic A','Practice speaking A']));assert.ok(!JSON.stringify(reviewA.body).includes('PRIVATE_'));assert.ok(!JSON.stringify(reviewA.body).includes('Review B'));
 const reviewB=await subjective('B');assert.equal(reviewB.body.items.length,2);assert.ok(!JSON.stringify(reviewB.body).includes('Fix logic A'));
 assert.match(read('lan/gateway.mjs'),/'\/api\/subjective-review'/);
 const chief=async (user,query='')=>{
  const r=await mf.dispatchFetch('https://study.test/api/study-chief'+query,{headers:user?{'oai-authenticated-user-id':user}:{}});
  return {status:r.status,body:await r.json(),cache:r.headers.get('cache-control')};
 };
 assert.equal((await chief(null)).status,401);
 for(const source of ['training','notes','reading','calendar','plans','review','projects']){
  const response=await chief('A','?source='+source);
  assert.equal(response.status,200,source+': '+JSON.stringify(response.body));
  assert.match(response.cache,/no-store/);
 }
 assert.equal((await chief('A','?source=training&limit=100')).status,400);
 assert.equal((await chief('A','?source=training&beforeId=error-A')).status,400);
 const page=await chief('A','?source=training&limit=1');
 assert.equal(page.body.items.length,1);
 const next=await chief('A','?'+new URLSearchParams({source:'training',limit:'1',...page.body.next}));
 assert.equal(next.status,200);assert.notEqual(next.body.items[0].id,page.body.items[0].id);
 await db.prepare("INSERT INTO literature_reading_desks(user_id,work_id,revision,payload) VALUES('A','genji',2,'{}')").run();
 const reading=await chief('A','?source=reading');
 assert.equal(reading.body.items[0].changedAt,null);
 assert.equal(reading.body.items[0].href,'/literature?work=genji#reader');
 const future=new Date(Date.now()+10*86400000+8*3600000).toISOString().slice(0,16);
 await db.prepare("INSERT INTO admissions_plans(user_id,version,payload,updated_at) VALUES(?,?,?,?)")
   .bind('A','schedule-1',JSON.stringify({exams:[{schoolId:'pku',start:future,location:'PRIVATE_LOCATION'}]}),now).run();
 const work={packet:{subject:'英语',blocks:[{questions:[
  {id:1,stem:'Fixture question 1',tag:'语法',sourceId:'q1',answer:'B'},
  {id:2,stem:'Fixture question 2',tag:'语法',sourceId:'q2',answer:'D'},
 ]}]},answers:{1:'A',2:'A'}};
 await db.prepare("INSERT INTO archive_records(id,owner_id,kind,school_id,title,payload,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?)")
   .bind('training-A','A','written-attempt','pku','Private test',JSON.stringify(work),now,now).run();
 const overview=await chief('A');
 assert.equal(overview.status,200,JSON.stringify(overview.body));
 assert.deepEqual(overview.body.observed.first,{answered:2,correct:0});
 assert.deepEqual(overview.body.observed.repeat,{answered:0,correct:0});
 assert.equal(overview.body.exams[0].provenance,'user-entered');
 assert.equal(overview.body.focus[0].uniqueWrong,2);
 assert.equal(overview.body.focus[0].evidence[0].href,'/#attempt/training-A');
 assert.equal(overview.body.plan,null);
 assert.doesNotMatch(JSON.stringify(overview.body),/PRIVATE_|Review B|Fixture question/);
 assert.equal((await chief('B')).body.focus.length,0);
 assert.match(read('lan/gateway.mjs'),/'\/api\/study-chief'/);
 for(const [id,owner,currency,amount] of [
  ['cost-a1','A','USD','7000'],['cost-a2','A','USD',null],['cost-a3','A','CNY','11000'],['cost-b1','B','USD','99000'],
 ]){
  await db.prepare("INSERT INTO ai_usage_events(id,request_id,user_id,provider_id,provider_name,model,task,status,currency,input_tokens,output_tokens,estimated_cost_micros,pricing_snapshot,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)")
   .bind(id,id,owner,'fixture-provider','PRIVATE_PROVIDER','fixture','oral','success',currency,10,20,amount,'{}',now).run();
 }
 const usage=(await chief('A')).body.usage;
 assert.deepEqual(usage.find(row=>row.currency==='USD'),{currency:'USD',calls:2,unpriced:1,inputTokens:20,outputTokens:40,micros:'7000'});
 assert.equal(usage.find(row=>row.currency==='CNY').micros,'11000');
 assert.doesNotMatch(JSON.stringify(usage),/PRIVATE_PROVIDER|99000/);
 const diagnostics=await chief('A','?view=diagnostics&target=85&errors=10');
 assert.equal(diagnostics.status,200,JSON.stringify(diagnostics.body));
 assert.equal(diagnostics.body.weights.errors,10);
 const english=diagnostics.body.dimensions.find(item=>item.subject==='英语');
 assert.equal(english.percent,null);
 assert.equal(english.coverage,'insufficient');
 assert.deepEqual(english.distinct,{answered:2,correct:0});
 assert.equal(diagnostics.body.priorities[0].tag,'语法');
 assert.equal(diagnostics.body.priorities[0].factors.find(item=>item.key==='gap').contribution,null);
 assert.equal((await chief('B','?view=diagnostics')).body.priorities.length,0);
 assert.equal((await chief('A','?view=diagnostics&errors=11')).status,400);
 assert.doesNotMatch(JSON.stringify(diagnostics.body),/PRIVATE_|Fixture question/);
 const planning=await chief('A','?view=planning&mode=weekly');
 assert.equal(planning.status,200,JSON.stringify(planning.body));
 assert.equal(planning.body.days.length,7);
 assert.equal(planning.body.status,'preview');
 assert.ok(planning.body.days.some(item=>item.budgetMinutes===0&&item.tasks.length===0));
 const proposed=planning.body.days.flatMap(date=>date.tasks);
 assert.ok(proposed.length>0);
 assert.equal(new Set(proposed.map(task=>task.id)).size,proposed.length);
 const deniedItem=proposed[0].id;
 const filtered=await chief('A','?view=planning&mode=weekly&reject='+deniedItem);
 assert.ok(filtered.body.days.every(date=>date.tasks.every(task=>task.id!==deniedItem)));
 assert.equal((await chief('A','?view=planning&mode=unbounded')).status,400);
 assert.equal((await db.prepare("SELECT count(*) AS n FROM study_day_plans").first()).n,0);
 const post=async(user,body,api='study-chief',origin='https://study.test')=>{
  const response=await mf.dispatchFetch('https://study.test/api/'+api,{method:'POST',headers:{
   'oai-authenticated-user-id':user,'oai-authenticated-user-email':user+'@qa.invalid','Content-Type':'application/json',Origin:origin,
  },body:JSON.stringify(body)});
  return {status:response.status,body:await response.json()};
 };
 const setting=(await chief('A','?view=settings')).body;
 const value={...setting.value,watch:true,morning:'00:00',evening:'00:00',weekly:'00:00',lock:[proposed[0].id],
  statement:'我在学校戏剧社负责完成一部剧作的排练安排。'};
 assert.equal((await post('A',{action:'settings',revision:0,value},'study-chief','https://other.test')).status,403);
 const written=await post('A',{action:'settings',revision:0,value});
 assert.equal(written.status,200,JSON.stringify(written.body));
 assert.equal(written.body.revision,1);
 assert.equal((await post('A',{action:'settings',revision:0,value})).status,409);
 assert.deepEqual((await chief('A','?view=settings')).body.value.lock,value.lock);
 assert.equal((await chief('B','?view=settings')).body.value.statement,'');
 const interview=(await chief('A','?view=handoffs')).body.interview;
 assert.ok(interview.task&&interview.questions[0].excerpt.includes('戏剧社'),JSON.stringify(interview));
 const events=(await chief('A','?view=events')).body.items;
 assert.ok(events.some(event=>event.sourceId==='training-A'&&event.change==='saved'));
 assert.doesNotMatch(JSON.stringify(events),/PRIVATE_|Fixture question/);
 await db.prepare("DELETE FROM entries WHERE user_id='A' AND id='same_note'").run();
 assert.ok((await chief('A','?view=events')).body.items.some(event=>event.sourceId==='same_note'&&event.change==='deleted'));
 assert.ok((await chief('B','?view=events')).body.items.every(event=>event.sourceId!=='training-A'));
 assert.equal((await post('A',{action:'retry',kind:'morning'})).status,409);
 assert.equal((await post('A',{action:'save',kind:'chief',target:'daily',enabled:true,intervalHours:24,revision:0},'task-center')).status,200);
 const worker=await mf.getWorker();
 let tick=await worker.scheduled({scheduledTime:Date.now()+1500,cron:'*/15 * * * *'});
 assert.equal(tick.outcome,'ok');
 const logs=await db.prepare("SELECT slot,status,result FROM workspace_task_runs WHERE owner_id='A' AND kind='chief'").all();
 assert.ok(logs.results.some(row=>row.slot.startsWith('chief:morning:')&&row.status==='succeeded'),JSON.stringify(logs.results));
 assert.ok(logs.results.some(row=>row.slot.startsWith('chief:watch:')&&row.status==='succeeded'),JSON.stringify(logs.results));
 tick=await worker.scheduled({scheduledTime:Date.now()+2000,cron:'*/15 * * * *'});
 assert.equal(tick.outcome,'ok');
 assert.equal((await db.prepare("SELECT count(*) AS n FROM workspace_task_runs WHERE owner_id='A' AND slot LIKE 'chief:watch:%'").first()).n,1);
 assert.equal((await db.prepare("SELECT count(*) AS n FROM study_day_plans").first()).n,0);
 const registration=await post('qa-admin',{name:'QA',protocol:'openai-compatible',baseUrl:'https://api.deepseek.com',model:'chief-fixture',currency:'USD',
  enabled:true,apiKey:'chief-unsafe-to-print-test-key',inputPrice:'1',cachedInputPrice:'0',outputPrice:'1'},'admin/providers');
 assert.equal(registration.status,200,JSON.stringify(registration.body));
 const provider=registration.body.provider;
 assert.equal((await post('qa-admin',{action:'select-default',id:provider.id,expectedRevision:provider.revision},'admin/providers')).status,200);
 const firstQuote=(await post('A',{action:'ai'})).body.estimate;
 assert.ok(firstQuote.maxMicros>0);
 assert.equal((await post('A',{action:'ai',approve:true,quote:'wrong',requestId:randomUUID()})).status,409);
 assert.equal((await post('A',{action:'ai',approve:true,quote:firstQuote.quote,requestId:randomUUID()})).status,429);
 assert.equal((await post('A',{action:'settings',revision:1,value:{...value,requestMicros:firstQuote.maxMicros,dailyMicros:firstQuote.maxMicros}})).status,200);
 const quote=(await post('A',{action:'ai'})).body.estimate;
 const replyBody={choices:[{finish_reason:'stop',message:{content:JSON.stringify({suggestions:[{id:1,reason:'已保存错题',action:'短练后重做'}]})}}]};
 upstream.get('https://api.deepseek.com').intercept({path:'/chat/completions',method:'POST'}).reply(200,JSON.stringify(replyBody));
 const request={action:'ai',approve:true,quote:quote.quote,requestId:randomUUID()};
 const paid=await post('A',request);
 assert.equal(paid.status,200,JSON.stringify(paid.body));
 assert.equal(paid.body.suggestions[0].evidence[0].href,'/#attempt/training-A');
 assert.equal(paid.body.settledMicros,null);
 assert.equal((await post('A',{...request,requestId:randomUUID()})).status,429);
 assert.equal((await db.prepare("SELECT count(*) AS n FROM ai_usage_events WHERE task='study-chief' AND user_id='A'").first()).n,1);
 upstream.assertNoPendingInterceptors();
 console.log('PASS: Study Chief revision safety, private statement, study events, cron and deduplication, explicit model approval and conservative budget.');
 console.log('PASS: Study Chief evidence, private paging, first and repeat separation, dated priorities and no private content leakage.');
 const html=read('public/index.html'),app=read('public/app.js')+read('public/study-router.js'),study=read('app/literature/study.tsx'),gateway=read('lan/gateway.mjs');
 assert.match(html,/data-view="today"/);assert.match(html,/today\.js\?v=[a-f0-9]{12}/);assert.match(html,/href="\/reading-notes"/);
 assert.match(html,/academic-mobile-dock/);assert.match(app,/view\s*===\s*'today'/);assert.ok(study.includes('location.replace("/reading-notes"'));assert.match(gateway,/'\/api\/today'/);
 const ctx=vm.createContext({escapeHTML:s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])),encodeURIComponent});
 vm.runInContext(read('public/workflow-app.js'),ctx);
 vm.runInContext(read('public/today.js'),ctx);ctx.fixture={...a.body,due:[{id:'note_test',title:'<script>bad</script>',reviewOn:today}]};
 const flow=vm.runInContext('StudyFlow',ctx);
 const rendered=renderStudy('Records',{data:ctx.fixture,kinds:flow.kindNames(),recordLink:r=>flow.recordLink(r)});assert.ok(rendered.includes('&lt;script&gt;'));assert.ok(!rendered.includes('<script>'));assert.ok(rendered.includes('/reading-notes#note/note_test'));assert.ok(rendered.includes('#mistake/error-A'));
 console.log('PASS: today summary ownership, calendar and counts, metadata-only response, escaped UI, navigation and gateway route.');
}finally{await mf.dispose();await upstream.close();}
