import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync,readdirSync} from 'node:fs';
import path from 'node:path';

const require=createRequire(import.meta.url);
const {Miniflare}=require(createRequire(require.resolve('wrangler')).resolve('miniflare'));
const root=path.resolve(import.meta.dirname,'..'),server=path.join(root,'dist/server');
const modules=['index.js',...readdirSync(server,{recursive:true}).filter(f=>/\.(m?js)$/.test(f)&&f!=='index.js')];
const mf=new Miniflare({
  modules:modules.map(f=>({type:'ESModule',path:path.join(server,f)})),
  modulesRoot:server,compatibilityDate:'2026-05-15',compatibilityFlags:['nodejs_compat'],d1Databases:['DB'],r2Buckets:['BUCKET'],
});
async function call(method,user,body,extra={}){
  const response=await mf.dispatchFetch('https://study.test/api/admissions',{
    method,body:body===undefined?undefined:JSON.stringify(body),
    headers:{...(user?{'oai-authenticated-user-id':user,'oai-authenticated-user-email':user+'@qa.invalid'}:{}),
      ...(body!==undefined?{'Content-Type':'application/json','Origin':'https://study.test'}:{}),...extra},
  });
  return {status:response.status,data:await response.json(),cache:response.headers.get('cache-control')};
}
try{
  const db=await mf.getD1Database('DB');
  for(const file of readdirSync(path.join(root,'drizzle')).filter(x=>x.endsWith('.sql')).sort()){
    for(const sql of readFileSync(path.join(root,'drizzle',file),'utf8').split('--> statement-breakpoint').map(s=>s.trim()).filter(Boolean))await db.prepare(sql).run();
  }
  const plan={year:2027,language:'日语',qualification:'confirmed',examRegistration:'yes',schoolIds:['pku','thu'],
    exams:[
      {schoolId:'thu',start:'2027-01-15T10:30',end:'2027-01-15T11:30',location:'北京考点乙',from:'私人考点甲',travelMinutes:45},
      {schoolId:'pku',start:'2027-01-15T09:00',end:'2027-01-15T10:00',location:'私人考点甲',from:'',travelMinutes:null},
    ]};
  assert.equal((await call('GET',null)).status,401);
  assert.equal((await call('POST','A',{...plan,year:1900})).status,400);
  assert.equal((await call('POST','A',{...plan,exams:[{...plan.exams[0],start:'2027-02-29T10:30'}]})).status,400);
  assert.equal((await call('POST','A',plan,{Origin:'https://other.invalid'})).status,403);
  const preview=await call('POST','A',plan);
  assert.equal(preview.status,200,JSON.stringify(preview.data));
  assert.equal(preview.data.analysis.conflicts[0].status,'conflict');
  assert.ok(preview.data.analysis.results.every(x=>x.status==='conditional'&&x.historical));
  assert.equal((await call('GET','A')).data.plan,null);
  // Six independent synthetic decisions, all through the compiled HTTP route.
  const profiles=[
    ['A',{qualification:'denied'},a=>assert.ok(a.results.every(s=>s.status==='excluded'))],
    ['B',{qualification:'pending'},a=>assert.equal(a.path,'parallel_keep_gaokao')],
    ['C',{schoolIds:['zju','speit'],city:'上海',exams:[]},a=>assert.equal(a.results[0].id,'speit')],
    ['D',{language:'',schoolIds:['ruc'],exams:[],trainingFocus:'reading'},a=>assert.equal(a.results[0].task.type,'reading')],
    ['E',{profile:Array.from({length:10},()=>[null,null])},a=>assert.deepEqual([a.scores[0].lower,a.scores[0].upper],[0,100])],
    ['F',{profile:Array.from({length:10},()=>[2,null]),evidence:Array.from({length:10},()=>['E3','E1'])},a=>assert.equal(a.scores[0].quality,.5)],
  ];
  for(const [name,fields,verify] of profiles){
    const saved=await call('PUT','fixture-'+name,{plan:{...plan,...fields},version:null});
    assert.equal(saved.status,200,JSON.stringify(saved.data));
    verify((await call('GET','fixture-'+name)).data.analysis);
    assert.equal((await call('DELETE','fixture-'+name,undefined,{'If-Match':saved.data.version})).status,200);
  }
  const choice={...plan,schoolIds:['pku','gdufs'],exams:[],language:'泰语',field:'法学'};
  const matched=(await call('POST','A',choice)).data.analysis.results;
  assert.equal(matched[0].id,'gdufs');assert.ok(matched[0].reasons.some(r=>r.includes('泰语＋法学')));
  assert.equal((await call('POST','A',{...choice,preferredSchool:'pku'})).data.analysis.results[0].id,'pku');
  assert.equal((await call('POST','A',{...choice,preferredSchool:'thu'})).status,400);
  assert.equal((await call('POST','A',{...plan,evidence:[['E4']]})).status,400);
  const unsupported=(await call('POST','A',{...plan,exams:[],schoolIds:['thu'],language:'法语'})).data.analysis.results[0];
  assert.equal(unsupported.trainingLanguageUnavailable,true);
  assert.equal(unsupported.trainingLanguageId,null);
  assert.equal(unsupported.task,undefined);
  const scopes=(await call('POST','A',{...plan,exams:[],schoolIds:['whu','speit','sisu'],language:'德语'})).data.analysis.results;
  for(const school of scopes){
    assert.equal(school.trainingLanguageId,'de');
    assert.equal(school.hasSchoolHub,true);
    assert.ok(['reading','personal'].includes(school.task.type));
  }
  const original=async user=>mf.dispatchFetch('https://study.test/api/admissions?format=original',{headers:user?{'oai-authenticated-user-id':user}:{}})
  assert.equal((await original(null)).status,401)
  for(const raw of ['{broken:中文','{"year":1900,"other":42}']){
     await db.prepare("INSERT INTO admissions_plans (user_id,version,payload,updated_at) VALUES('legacy','old',?,'time')").bind(raw).run()
     assert.equal((await call('GET','legacy')).status,422)
     assert.equal((await call('PUT','legacy',{plan,version:null})).status,409)
     assert.equal((await original('B')).status,404)
     const backup=await original('legacy')
     assert.match(backup.headers.get('cache-control'),/no-store/)
     assert.equal((await backup.json()).payload,raw)
     await db.prepare("DELETE FROM admissions_plans WHERE user_id='legacy'").run()
  }
  const init={plan,version:null,requestId:crypto.randomUUID()}
  const replays=await Promise.all([1,2,3,4].map(()=>call('PUT','recover',init)))
  assert.ok(replays.every(r=>r.status===200))
  assert.equal(new Set(replays.map(r=>r.data.version)).size,1)
  assert.equal(new Set(replays.map(r=>r.data.updatedAt)).size,1)
  assert.equal(replays.filter(r=>r.data.replayed).length,3)
  assert.equal((await call('PUT','recover',{...init,plan:{...plan,language:'法语'}})).status,409)
  assert.equal((await call('PUT','recover',{...init,requestId:crypto.randomUUID()})).status,409)
  assert.equal((await call('PUT','recover',{...init,requestId:'bad'})).status,400)
  const revision={...init,version:replays[0].data.version,plan:{...plan,language:'英语'},requestId:crypto.randomUUID()}
  const edited=await call('PUT','recover',revision)
  assert.equal(edited.status,200)
  assert.equal((await call('PUT','recover',revision)).data.version,edited.data.version)
  assert.equal((await call('PUT','recover',init)).status,409)
  assert.equal((await call('PUT','B',revision)).status,409)
  assert.equal((await call('DELETE','recover',undefined,{'If-Match':edited.data.version})).status,200)
  console.log('PASS: conditional save, request replay, changed payload rejection, stale-parent and cross-account refusals.')
  const created=await call('PUT','A',{plan,version:null,ownerId:'B'});
  assert.equal(created.status,200,JSON.stringify(created.data));
  assert.match(created.cache,/no-store/);
  assert.equal((await call('GET','B')).data.plan,null);
  assert.equal((await call('PUT','B',{plan,version:created.data.version})).status,409);
  assert.equal((await call('DELETE','B',undefined,{'If-Match':created.data.version})).status,409);
  assert.equal((await call('GET','A')).data.plan.exams[0].travelMinutes,45);
  const updates=await Promise.all([1,2].map(i=>call('PUT','A',{plan:{...plan,language:i===1?'法语':'日语'},version:created.data.version})));
  assert.deepEqual(updates.map(r=>r.status).sort(),[200,409]);
  const saved=await call('GET','A');
  assert.equal((await call('DELETE','A',undefined,{'If-Match':created.data.version})).status,409);
  assert.equal((await call('DELETE','A',undefined,{'If-Match':saved.data.version})).status,200);
  assert.equal((await call('GET','A')).data.plan,null);
  assert.equal((await db.prepare('SELECT count(*) AS count FROM admissions_plans').first()).count,0);
  console.log('PASS: admission plans validate input, keep historical policies conditional, check schedules, enforce account isolation and version concurrent saves and deletion.');
}finally{await mf.dispose();}
