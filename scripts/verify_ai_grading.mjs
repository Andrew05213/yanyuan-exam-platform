import assert from 'node:assert/strict';import {createRequire} from 'node:module';import {readFileSync,readdirSync} from 'node:fs';import path from 'node:path';import {randomBytes} from 'node:crypto';
const require=createRequire(import.meta.url),wr=createRequire(require.resolve('wrangler')),{Miniflare}=require(wr.resolve('miniflare')),{MockAgent}=require(wr.resolve('undici'));
const root=path.resolve(import.meta.dirname,'..'),serverRoot=path.join(root,'dist/server'),paths=readdirSync(serverRoot,{recursive:true}).filter(f=>/\.(m?js)$/.test(f)&&f!=='index.js');
const agent=new MockAgent();agent.disableNetConnect();
const mf=new Miniflare({modules:[{type:'ESModule',path:path.join(serverRoot,'index.js')},...paths.map(f=>({type:'ESModule',path:path.join(serverRoot,f)}))],modulesRoot:serverRoot,compatibilityDate:'2026-05-15',compatibilityFlags:['nodejs_compat'],bindings:{ADMIN_USER_IDS:'admin',AI_CREDENTIALS_ENCRYPTION_KEY:randomBytes(32).toString('base64')},d1Databases:['DB'],r2Buckets:['BUCKET'],fetchMock:agent});
let checks=0;const eq=(a,b)=>{assert.deepEqual(a,b);checks++;},key='fake-isolated-upstream-secret',admin={'oai-authenticated-user-id':'admin'};
async function call(route,user,body){const r=await mf.dispatchFetch('https://study.test'+route,{method:body?'POST':'GET',headers:{...(user?{'oai-authenticated-user-id':user}:{}),...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});const text=await r.text();assert.ok(!text.includes(key));return {status:r.status,body:JSON.parse(text)};}
const output={score:80,summary:'Evidence based review',criteria:[{name:'内容',max:40,score:32,reason:'Evidence'},{name:'结构',max:25,score:20,reason:'Evidence'},{name:'语言',max:35,score:28,reason:'Evidence'}],strengths:['Clear'],improvements:['More detail']};
const oralOutput={...output,criteria:['grammar','vocabulary','structure','depth','completion'].map(id=>({
 id,score:16,reason:'Evidence',evidence:'My oral answer',improvement:'Add an example.',
}))};
let requests=0;
function mock(result=output,usage={prompt_tokens:100,prompt_cache_hit_tokens:40,completion_tokens:20},delay=0){const scope=agent.get('https://api.deepseek.com').intercept({path:'/chat/completions',method:'POST'}).reply(()=>{requests++;return {statusCode:200,data:JSON.stringify({choices:[{finish_reason:'stop',message:{content:JSON.stringify(result)}}],usage})};});if(delay>0)scope.delay(delay);}
try{
 const db=await mf.getD1Database('DB');for(const f of readdirSync(path.join(root,'drizzle')).filter(f=>f.endsWith('.sql')).sort())for(const sql of readFileSync(path.join(root,'drizzle',f),'utf8').split('--> statement-breakpoint').map(s=>s.trim()).filter(Boolean))await db.prepare(sql).run();
 eq((await call('/api/ai-grading')).body.enabled,false);
 const p=(await call('/api/admin/providers','admin',{name:'QA DeepSeek',protocol:'openai-compatible',baseUrl:'https://api.deepseek.com',model:'qa-default-model',currency:'USD',enabled:true,apiKey:key,inputPrice:'2',cachedInputPrice:'0.5',outputPrice:'8'})).body.provider;
 eq((await call('/api/admin/providers','admin',{action:'select-default',id:p.id,expectedRevision:p.revision})).status,200);
 eq((await call('/api/ai-grading')).body.enabled,true);
 const record={id:'qa-written',kind:'written-attempt',schoolId:'pku',title:'QA',expectedRevision:0,payload:{packet:{subject:'英语',blocks:[{questions:[{id:1,kind:'translation',stem:'Translate',text:'Source',points:20},{id:2,kind:'mc',answer:'A',options:['a','b','c','d'],points:80}]}]},answers:{1:'My answer',2:'B'},objectiveScore:0,objectiveMax:80,pendingSubjective:1,total:null}};
 eq((await call('/api/archive','A',record)).status,201);
 const body={recordId:record.id,questionId:'1',requestId:'qa-request-writing-0001',expectedRevision:1};
 await db.prepare('UPDATE ai_providers SET is_default=0 WHERE id=?').bind(p.id).run();eq((await call('/api/ai-grading','A',body)).status,503);eq((await db.prepare('SELECT count(*) AS n FROM ai_usage_events').first()).n,0);await db.prepare('UPDATE ai_providers SET is_default=1 WHERE id=?').bind(p.id).run();
 eq((await call('/api/ai-grading',null,body)).status,401);eq((await call('/api/ai-grading','B',body)).status,404);
 eq((await call('/api/ai-grading','A',{...body,questionId:'2'})).status,400);eq(requests,0);
 mock();const result=await call('/api/ai-grading','A',body);eq(result.status,200);assert.equal(result.body.status,'succeeded',JSON.stringify({response:result.body,requests}));eq(result.body.result.applied,true);eq(requests,1);
 const saved=(await call('/api/archive?id='+record.id,'A')).body;eq(saved.payload.aiGrades['1'].assessment.score,80);eq(saved.payload.total,16);eq(saved.payload.objectiveScore,0);eq(saved.payload.pendingSubjective,0);
 eq((await call('/api/ai-grading','A',body)).body.status,'succeeded');eq(requests,1);
 eq((await call('/api/ai-grading?jobId='+result.body.jobId,'B')).status,404);
 const gradingHistory=await call('/api/ai-history','A');
 const trace=gradingHistory.body.items[0];
 eq(trace.source,{kind:'record',id:record.id,revision:'1'});
 eq(trace.status,'review');
 eq((await call('/api/ai-history?id='+trace.id,'A')).body.result.assessment.score,80);
 eq((await call('/api/ai-history?id='+trace.id,'admin')).status,404);

 const usage=await db.prepare('SELECT * FROM ai_usage_events').all();eq(usage.results.length,1);const event=usage.results[0];eq(event.user_id,'A');eq(event.input_tokens,100);eq(event.cached_input_tokens,40);eq(event.output_tokens,20);eq(event.estimated_cost_micros,'300');eq(event.status,'success');
 eq((await call('/api/archive','A',{...record,expectedRevision:saved.revision,payload:{...saved.payload,aiGrades:{1:{assessment:{score:100}}}}})).status,400);
 eq((await call('/api/archive','A',{id:'qa-oral',kind:'oral-attempt',schoolId:'pku',title:'Oral',payload:{answer:'My oral answer',item:{prompt:'Explain your choice'}},expectedRevision:0})).status,201);
 mock(oralOutput);const oral=await call('/api/ai-grading','A',{recordId:'qa-oral',requestId:'qa-request-oral-0001',expectedRevision:1});eq(oral.body.status,'succeeded');eq((await call('/api/archive?id=qa-oral','A')).body.payload.aiAssessment.assessment.score,80);eq(oral.body.result.assessment.criteria.length,5);eq(oral.body.result.assessment.criteria[0].evidence,'My oral answer');
 const essayText='My answer needs detail.';const review={summary:'Evidence',dimensions:[['审题与内容完成度',20],['论证与逻辑',25],['结构与衔接',15],['语法与句法',20],['词汇与表达',15],['拼写、标点与格式',5]].map(([name,max])=>({name,max,score:max,reason:'Evidence'})),total:100,priorities:['One','Two','Three'],sentences:[{original:essayText,languageIssue:'Evidence',logicIssue:'Evidence',minimalEdit:essayText,matureExpression:essayText}],paragraphs:[],vocabulary:[],optimizedText:essayText};
 eq((await call('/api/archive','B',{id:'qa-essay',kind:'essay',schoolId:'pku',title:'Essay',payload:{originalText:essayText,images:[],textConfirmed:true,prompt:'Write an argument'},expectedRevision:0})).status,201);
 mock(review);eq((await call('/api/ai-grading','B',{recordId:'qa-essay',requestId:'qa-request-essay-0001',expectedRevision:1})).body.status,'succeeded');eq((await call('/api/archive?id=qa-essay','B')).body.payload.firstReview.total,100);

 // Keep the same prose and prompt, but replace the original photograph
 // during a deliberately delayed mock review. No real provider is contacted.
 const essay={id:'qa-photo-snapshot',kind:'essay',schoolId:'pku',title:'Test',
   payload:{originalText:essayText,images:[],textConfirmed:true,prompt:'Write an argument'},expectedRevision:0}
 const photo=await mf.dispatchFetch('https://study.test/api/attachments',{method:'POST',headers:{'oai-authenticated-user-id':'B','Content-Type':'image/png'},body:new Uint8Array([137,80,78,71,13,10,26,10])})
 eq(photo.status,201)
 const attachment=await photo.json()
 eq((await call('/api/archive','B',essay)).status,201)
 const request={recordId:essay.id,requestId:'qa-photo-snapshot-request',expectedRevision:1}
 const priorRequests=requests
 mock(review,undefined,600)
 const pendingReview=call('/api/ai-grading','B',request)
 const until=Date.now()+10000
 while(requests===priorRequests&&Date.now()<until)await new Promise(r=>setTimeout(r,5))
 eq(requests,priorRequests+1)
 const amended={...essay,expectedRevision:1,payload:{...essay.payload,images:[{id:attachment.id}]}}
 eq((await call('/api/archive','B',amended)).status,200)
 const stalePhoto=await pendingReview
 eq(stalePhoto.body.status,'succeeded')
 eq(stalePhoto.body.result.applied,false)
 eq((await call('/api/ai-grading','B',request)).body.result.applied,false)
 eq((await call('/api/ai-grading','B',{...request,recordId:'qa-essay'})).status,409)
 eq(requests,priorRequests+1)
 const photoRevision=(await call('/api/archive?id='+essay.id,'B')).body
 eq(photoRevision.revision,2)
 eq(photoRevision.payload.firstReview,undefined)
 eq(photoRevision.payload.images[0].id,attachment.id)
 eq((await call('/api/archive','B',{...amended,expectedRevision:2,payload:{...amended.payload,originalText:'[辨认不清]'}})).status,400)
 mock({...review,delivery:{requestId:'forged'}})
 const newReview=await call('/api/ai-grading','B',{...request,expectedRevision:2,requestId:'qa-photo-rechecked'})
 eq(newReview.body.result.applied,true)
 const rechecked=(await call('/api/archive?id='+essay.id,'B')).body
 eq(rechecked.payload.firstReview.total,100)
 eq(rechecked.payload.firstReview.delivery,undefined)
 eq(rechecked.revision,3)
 console.log('PASS: photo replacement while grading, unrecognized text, retained job, stable retry and exact revision.')
 const needsReview={id:'qa-oral-replaced',kind:'oral-attempt',schoolId:'pku',title:'Replaced recording',
  payload:{answer:'Prior answer',answerNeedsReview:true,item:{prompt:'Explain your choice'}},expectedRevision:0};
 eq((await call('/api/archive','A',needsReview)).status,201);
 const blocked=await call('/api/ai-grading','A',{recordId:needsReview.id,expectedRevision:1,requestId:'qa-request-unconfirmed-0001'});
 eq(blocked.status,400);
 assert.match(blocked.body.error,/确认/);

 const current=(await call('/api/archive?id=qa-oral','A')).body;mock({...oralOutput,criteria:oralOutput.criteria.map(row=>({...row,evidence:'Invented evidence'}))});const failure=await call('/api/ai-grading','A',{recordId:'qa-oral',requestId:'qa-request-invalid-0001',expectedRevision:current.revision});eq(failure.body.status,'failed');const last=await db.prepare("SELECT status,input_tokens FROM ai_usage_events WHERE request_id=?").bind(failure.body.jobId).first();eq(last.status,'error');eq(last.input_tokens,100);
 mock(oralOutput,undefined,200);const before=requests,pending=call('/api/ai-grading','A',{recordId:'qa-oral',requestId:'qa-request-stale-0001',expectedRevision:current.revision});while(requests===before)await new Promise(r=>setTimeout(r,5));eq((await call('/api/archive','A',{id:current.id,kind:current.kind,schoolId:current.schoolId,title:current.title,expectedRevision:current.revision,payload:{...current.payload,answer:''}})).status,200);const stale=await pending;eq(stale.body.status,'succeeded');eq(stale.body.result.applied,false);eq((await call('/api/archive?id=qa-oral','A')).body.payload.answer,'');
 const totals=await call('/api/admin/usage?from=2026-01-01&to=2026-12-31','admin');eq(totals.status,200);assert.ok(totals.body.rows.some(r=>r.userId==='A')&&totals.body.rows.some(r=>r.userId==='B'));agent.assertNoPendingInterceptors();
 const rp=(await call('/api/admin/providers','admin',{name:'QA shared OpenAI',protocol:'openai-responses',baseUrl:'https://api.openai.com/v1',model:'qa-responses-model',currency:'USD',enabled:true,apiKey:key,inputPrice:'2',cachedInputPrice:'0.5',outputPrice:'8'})).body.provider;
 eq((await call('/api/admin/providers','admin',{action:'select-default',id:rp.id,expectedRevision:rp.revision})).status,200);eq((await call('/api/ai-grading')).body.enabled,true);
 const rr={...record,id:'qa-written-responses'};eq((await call('/api/archive','B',rr)).status,201);
 let responseRequests=0,requestBody;
 agent.get('https://api.openai.com').intercept({path:'/v1/responses',method:'POST'}).reply(options=>{responseRequests++;requestBody=new Response(options.body).json();return {statusCode:200,data:JSON.stringify({status:'completed',output:[{type:'message',role:'assistant',status:'completed',content:[{type:'output_text',text:JSON.stringify(output)}]}],usage:{input_tokens:100,input_tokens_details:{cached_tokens:40},output_tokens:20}})};});
 const rb={recordId:rr.id,questionId:'1',requestId:'qa-responses-written-0001',expectedRevision:1},response=await call('/api/ai-grading','B',rb);eq(response.body.status,'succeeded');eq(response.body.result.applied,true);eq((await requestBody).model,'qa-responses-model');
 const re=await db.prepare('SELECT * FROM ai_usage_events WHERE request_id=?').bind(response.body.jobId).first();eq(re.model,'qa-responses-model');eq(re.input_tokens,100);eq(re.cached_input_tokens,40);eq(re.output_tokens,20);eq(re.estimated_cost_micros,'300');eq((await call('/api/archive?id='+rr.id,'B')).body.payload.total,16);
 eq((await call('/api/ai-grading','B',rb)).body.status,'succeeded');eq(responseRequests,1);
 agent.assertNoPendingInterceptors();console.log('Passed '+checks+' real grading route checks: Chat/Responses, all subjective kinds, model and actual usage/prices, idempotency, privacy, invalid results and server-only grade writes.');
}finally{await mf.dispose();await agent.close();}
