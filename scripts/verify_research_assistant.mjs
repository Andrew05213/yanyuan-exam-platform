// Isolated D1, fake configured provider and synthetic notes; no real model calls.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync,readdirSync} from 'node:fs';
import path from 'node:path';
import {randomBytes} from 'node:crypto';
import {parseResearch,parseExpansion,sourceSelection,makeEvidence} from '../lib/research-assistant-contract.ts';
const require=createRequire(import.meta.url),wr=createRequire(require.resolve('wrangler'));
const {Miniflare}=require(wr.resolve('miniflare')),{MockAgent}=require(wr.resolve('undici'));
const root=path.resolve(import.meta.dirname,'..'),server=path.join(root,'dist/server');
const modules=readdirSync(server,{recursive:true}).filter(x=>/\.(m?js)$/.test(x)&&x!=='index.js');
const mock=new MockAgent();mock.disableNetConnect();
const mf=new Miniflare({modules:[{type:'ESModule',path:path.join(server,'index.js')},...modules.map(x=>({type:'ESModule',path:path.join(server,x)}))],modulesRoot:server,compatibilityDate:'2026-05-15',compatibilityFlags:['nodejs_compat'],bindings:{ADMIN_USER_IDS:'admin',AI_CREDENTIALS_ENCRYPTION_KEY:randomBytes(32).toString('base64')},d1Databases:['DB'],r2Buckets:['BUCKET'],fetchMock:mock});
const endpoint='/api/literature/research-ai',community='/api/literature/community',network='/api/literature/network',interactions='/api/literature/interactions',secret='qa-provider-secret-only';
async function call(route,user,body,method=body?'POST':'GET',extra={}){
 const response=await mf.dispatchFetch('https://study.test'+route,{method,headers:{...(user?{'oai-authenticated-user-id':user,'oai-authenticated-user-email':user+'@qa.invalid'}:{}),...(body?{'Content-Type':'application/json','Origin':'https://study.test'}:{}),...extra},body:body?JSON.stringify(body):undefined});
 const text=await response.text();assert.ok(!text.includes(secret));return {status:response.status,data:JSON.parse(text),cache:response.headers.get('cache-control')};
}
const ai=(user,body)=>call(endpoint,user,body);
async function save(user,id,content){const r=await call('/api/literature/entries',user,{id,title:'研究 '+id,content,status:'在读',language:'日语'},'PUT');assert.equal(r.status,200,JSON.stringify(r.data));return r.data.updated_at;}
let requests=0;const inspections=[];
async function decodeBody(raw){
 if(typeof raw==="string")return raw;
 if(raw&&typeof raw.getReader==="function"){
  const reader=raw.getReader(),decoder=new TextDecoder();let text="";
  try{while(true){const {done,value}=await reader.read();if(done)break;text+=decoder.decode(value,{stream:true});}return text+decoder.decode();}
  finally{reader.releaseLock();}
 }
 if(Buffer.isBuffer(raw)||ArrayBuffer.isView(raw))return Buffer.from(raw.buffer,raw.byteOffset,raw.byteLength).toString("utf8");
 if(raw instanceof ArrayBuffer)return Buffer.from(raw).toString("utf8");
 throw Error("Unexpected mock body type: "+raw?.constructor?.name);
}
function stub(result,inspect,delay=0,onRequest){
 const response=mock.get('https://api.deepseek.com').intercept({path:'/chat/completions',method:'POST'}).reply(opts=>{
  requests++;if(onRequest)onRequest();
  if(inspect)inspections.push(decodeBody(opts.body).then(text=>{inspect(text);return null;}).catch(e=>e.message));
  return {statusCode:200,data:JSON.stringify({choices:[{finish_reason:'stop',message:{content:JSON.stringify(result)}}],usage:{prompt_tokens:100,prompt_cache_hit_tokens:40,completion_tokens:20}})};
 });if(delay)response.delay(delay);
}
const answer={findings:[{statement:'材料支持一个观点。',evidence:[{source:'S1',quote:'物哀'}]}],limitations:['仅有片段，不能核验全文。'],questions:['如何比较语境？']};
try{
 const db=await mf.getD1Database('DB');
 for(const f of readdirSync(path.join(root,'drizzle')).filter(f=>f.endsWith('.sql')).sort())for(const sql of readFileSync(path.join(root,'drizzle',f),'utf8').split('--> statement-breakpoint').map(s=>s.trim()).filter(Boolean))await db.prepare(sql).run();
 for(const uid of ['A','B','C'])await db.prepare("INSERT INTO research_memberships(user_id,id,role,state,change_id,created_at,updated_at) VALUES(?,?,'member','active',?,?,?)").bind(uid,'fixture-'+uid,'fixture-'+uid,new Date().toISOString(),new Date().toISOString()).run();
 const version=await save('A','note_shared','物哀 mono no aware もののあはれ');
 await save('A','note_hidden','PRIVATE_A 物哀');
 const vb=await save('B','note_shared','PRIVATE_B 物哀');
 const t=(await call(community,'A',{action:'createTopic',title:'QA'})).data.id;
 const pub=await call(community,'A',{action:'publish',topicId:t,entryId:'note_shared',sourceUpdatedAt:version,confirm:true});assert.equal(pub.status,200);
 const reference=await call(network,'A',{action:'addReference',topicId:t,title:'物哀 bibliography',authors:'QA'});assert.equal(reference.status,201);
 const p=pub.data.id;
 assert.equal((await ai(null,{action:'search',scope:'public',terms:['物哀']})).status,401);
 const publicHits=await ai('B',{action:'search',scope:'public',topicId:t,terms:['もののあはれ','物哀']});assert.equal(publicHits.status,200,JSON.stringify(publicHits.data));assert.equal(publicHits.data.hits.length,2);assert.ok(!JSON.stringify(publicHits.data).includes('PRIVATE_'));assert.match(publicHits.cache,/no-store/);
 const privateHits=await ai('B',{action:'search',scope:'private',terms:['物哀']});assert.equal(privateHits.data.hits.length,1);assert.match(privateHits.data.hits[0].excerpt,/PRIVATE_B/);assert.ok(!JSON.stringify(privateHits.data).includes('PRIVATE_A'));
 const base={scope:'public',topicId:t,task:'synthesis',question:'比较证据',language:'中文',sources:[{kind:'publication',id:p,version:'1'}]};
 assert.equal((await ai('B',{action:'preview',...base,sources:[{kind:'private',id:'note_hidden',version}]})).status,400);
 const privateBase={...base,scope:'private',sources:[{kind:'private',id:'note_shared',version:vb}]};
 assert.equal((await ai('B',{action:'preview',...privateBase,sources:[{kind:'private',id:'note_hidden',version}]})).status,404);
 assert.equal(requests,0);
 const provider=(await call('/api/admin/providers','admin',{name:'QA DeepSeek',protocol:'openai-compatible',baseUrl:'https://api.deepseek.com',model:'qa-research',currency:'USD',enabled:true,apiKey:secret,inputPrice:'2',cachedInputPrice:'0.5',outputPrice:'8'})).data.provider;
 assert.equal((await call('/api/admin/providers','admin',{action:'select-default',id:provider.id,expectedRevision:provider.revision})).status,200);
 const followup='/api/admissions/followup';
 const turn={consent:true,dimension:2,levels:[1,null],feedback:'条件有冲突',ignored:'PRIVATE_FIXTURE'};
 assert.equal((await call(followup,null,turn)).status,401);
 assert.equal((await call(followup,'B',{...turn,consent:false})).status,400);
 assert.equal((await call(followup,'B',{...turn,levels:[1,8]})).status,400);
 stub({question:'当专业与城市无法兼得时，你会如何选择？'},body=>{
   assert.ok(body.includes('条件有冲突'));assert.ok(!body.includes('PRIVATE_FIXTURE'));
 });
 assert.equal((await call(followup,'B',turn)).data.question,'当专业与城市无法兼得时，你会如何选择？');
 requests=0;
 const preview=await ai('B',{action:'preview',...base});assert.equal(preview.status,200,JSON.stringify(preview.data));assert.equal(preview.data.destination.host,'api.deepseek.com');assert.equal(requests,0);
 const f=preview.data.fingerprint;
 assert.equal((await ai('B',{action:'analyze',...base,fingerprint:f})).status,409);
 assert.equal((await ai('C',{action:'analyze',...base,fingerprint:f,confirm:true})).status,409);
 assert.equal((await ai('B',{action:'analyze',...base,question:'different',fingerprint:f,confirm:true})).status,409);
 stub(answer,body=>{assert.ok(body.includes('物哀'));assert.ok(!body.includes('PRIVATE_'));assert.ok(!body.includes('@qa.invalid'));});
 const analyzed=await ai('B',{action:'analyze',...base,fingerprint:f,confirm:true});assert.equal(analyzed.status,200,JSON.stringify(analyzed.data));assert.equal(analyzed.data.reviewStatus,'unverified');
 const privatePreview=await ai('B',{action:'preview',...privateBase});assert.equal(privatePreview.status,200);assert.match(privatePreview.data.sources[0].text,/PRIVATE_B/);
 stub(answer,body=>{assert.ok(body.includes('PRIVATE_B'));assert.ok(!body.includes('PRIVATE_A'));});
 assert.equal((await ai('B',{action:'analyze',...privateBase,fingerprint:privatePreview.data.fingerprint,confirm:true})).status,200);
 assert.equal((await ai('B',{action:'expand',query:'物哀',languages:'日语、英语'})).status,400);
 stub({terms:['もののあはれ','mono no aware']},body=>assert.ok(!body.includes('PRIVATE_')));
 assert.equal((await ai('B',{action:'expand',query:'物哀',languages:'日语、英语',confirm:true})).data.terms.length,3);
 stub({...answer,findings:[{statement:'bad',evidence:[{source:'S1',quote:'invented'}]}]});
 assert.equal((await ai('B',{action:'analyze',...base,fingerprint:f,confirm:true})).status,502);
 // Suspend a community member while a synthetic provider request is in flight.
 let entered;const started=new Promise(resolve=>{entered=resolve;});
 stub(answer,undefined,1200,entered);
 const pending=ai('B',{action:'analyze',...base,fingerprint:f,confirm:true});
 await Promise.race([started,pending.then(r=>{throw Error('Request ended before provider mock: '+JSON.stringify(r));})]);
 await db.prepare("UPDATE research_memberships SET state='suspended',revision=revision+1 WHERE user_id='B'").run();
 const denied=await pending;assert.equal(denied.status,403,JSON.stringify(denied.data));assert.equal(denied.data.result,undefined);
 assert.equal((await ai('B',{action:'search',scope:'private',terms:['物哀']})).status,200);
 await db.prepare("UPDATE research_memberships SET state='active',revision=revision+1 WHERE user_id='B'").run();
 assert.equal((await call(interactions,'B',{action:'block',targetKind:'publication',targetId:p})).status,201);
 assert.equal((await ai('B',{action:'analyze',...base,fingerprint:f,confirm:true})).status,404);
 assert.equal((await ai('B',{action:'search',scope:'public',terms:['物哀']})).data.hits.length,0);
 assert.equal((await call(community,'A',{action:'withdraw',id:p})).status,200);
 assert.equal((await ai('C',{action:'preview',...base})).status,404);
 const rows=(await db.prepare("SELECT task,status,pricing_snapshot FROM ai_usage_events WHERE task='research-assistant'").all()).results;assert.equal(rows.length,5);assert.equal(rows.filter(r=>r.status==='error').length,1);assert.ok(!JSON.stringify(rows).includes('PRIVATE_'));
 const evidence=[makeEvidence('S1','publication','t','物哀', '1')];assert.equal(parseResearch(JSON.stringify(answer),evidence).findings.length,1);
 assert.throws(()=>parseResearch(JSON.stringify({...answer,findings:[{statement:'x',evidence:[{source:'S2',quote:'物哀'}]}]}),evidence));
 assert.throws(()=>sourceSelection([{kind:'publication',id:p,version:'1'}],'private'));
 assert.deepEqual(parseExpansion('{"terms":["物哀","mono no aware"]}'),['物哀','mono no aware']);
 assert.equal(requests,5);assert.deepEqual((await Promise.all(inspections)).filter(Boolean),[], 'Mock provider request privacy assertions');mock.assertNoPendingInterceptors();

 // Explicit excerpt preview, user binding, mutation rejection, and one billable confirmation.
 const snippet={scope:'private',task:'synthesis',question:'解释选段',language:'中文',excerpt:'物哀 fixture excerpt'};
 const beforeSnippet=requests;
 const sn=await ai('B',{action:'excerpt-preview',...snippet});assert.equal(sn.status,200,JSON.stringify(sn.data));assert.equal(sn.data.sources[0].text,snippet.excerpt);assert.equal(requests,beforeSnippet);
 const confirmed={action:'excerpt-analyze',...snippet,nonce:sn.data.nonce,fingerprint:sn.data.fingerprint,confirm:true};
 assert.equal((await ai('A',confirmed)).status,409);
 assert.equal((await ai('B',{...confirmed,excerpt:'changed'})).status,409);
 assert.equal((await ai('B',{...confirmed,confirm:false})).status,409);
 // Hold the provider response open so the duplicate is also exercised during execution.
 let enteredSnippet;const snippetStarted=new Promise(resolve=>{enteredSnippet=resolve;});
 stub(answer,body=>{assert.ok(body.includes('物哀 fixture excerpt'));assert.ok(!body.includes('PRIVATE_A'));assert.ok(!body.includes('PRIVATE_B'));},1200,enteredSnippet);
 const pendingSnippet=ai('B',confirmed);
 await Promise.race([snippetStarted,pendingSnippet.then(r=>{throw Error('Request ended before delayed provider mock: '+JSON.stringify(r));})]);
 const inFlightReplay=await ai('B',confirmed);assert.equal(inFlightReplay.status,409,JSON.stringify(inFlightReplay.data));
 const firstSnippet=await pendingSnippet;assert.equal(firstSnippet.status,200,JSON.stringify(firstSnippet.data));
 const finishedReplay=await ai('B',confirmed);assert.equal(finishedReplay.status,409,JSON.stringify(finishedReplay.data));
 assert.equal(requests,beforeSnippet+1);
 const notesBase={...privateBase,nonce:crypto.randomUUID()};
 const notesPreview=await ai('B',{action:'preview',...notesBase});assert.equal(notesPreview.status,200,JSON.stringify(notesPreview.data));
 const notesConfirm={action:'analyze',...notesBase,fingerprint:notesPreview.data.fingerprint,confirm:true};
 assert.equal((await ai('B',{...notesConfirm,nonce:crypto.randomUUID()})).status,409);
 stub(answer,body=>{assert.ok(body.includes('PRIVATE_B'));assert.ok(!body.includes('PRIVATE_A'));});
 const firstNotes=await ai('B',notesConfirm);assert.equal(firstNotes.status,200,JSON.stringify(firstNotes.data));
 const replayNotes=await ai('B',notesConfirm);assert.equal(replayNotes.status,409,JSON.stringify(replayNotes.data));
 assert.equal(requests,beforeSnippet+2);
 const contextLedger=(await db.prepare("SELECT request_id,status,input_tokens,cached_input_tokens,output_tokens FROM ai_usage_events WHERE user_id=? AND task='research-assistant' AND (request_id LIKE 'context-excerpt-%' OR request_id=?)").bind('B','research-'+notesPreview.data.fingerprint).all()).results;
 assert.equal(contextLedger.length,2);
 assert.ok(contextLedger.every(row=>row.status==='success'&&row.input_tokens===100&&row.cached_input_tokens===40&&row.output_tokens===20),'replay must preserve actual billed counters');
 const qp='/api/ai-questions',bankApi='/api/question-bank';
 const grounded={subject:'语文',type:'cn-subjective',count:1,difficulty:'进阶',topic:'物哀',ground:{scope:'private',sources:[{kind:'private',id:'note_shared',version}]}};
 const previewQ=await call(qp,'A',{...grounded,action:'preview',requestId:crypto.randomUUID()});assert.equal(previewQ.status,200,JSON.stringify(previewQ.data));
 assert.equal(previewQ.data.sources[0].paragraphs[0].text,'物哀 mono no aware もののあはれ');
 assert.equal((await call(qp,'B',{...grounded,ground:{scope:'private',sources:[{kind:'private',id:'note_hidden',version}]},action:'preview',requestId:crypto.randomUUID()})).status,404);
 assert.equal((await call(qp,'A',{...grounded,requestId:crypto.randomUUID(),fingerprint:previewQ.data.fingerprint})).status,409);
 const generated={items:[{title:'材料理解',text:'',questions:[{stem:'解释物哀这一概念。',analysis:'依据所选片段进行解释。',tag:'文学',options:[],answer:'',reference:'结合所给概念与语境回答。',evidence:[{source:'S1',paragraph:1,quote:'物哀'}]}]}]};
 stub(generated,body=>{assert.ok(body.includes('物哀 mono no aware'));assert.ok(!body.includes('PRIVATE_A'));});
 stub({reviews:[{n:1,ok:true,answer:'',reason:'参考答案符合材料。'}]},body=>{assert.ok(body.includes('解释物哀'));assert.ok(!body.includes('PRIVATE_A'));});
 const answerQ=await call(qp,'A',{...grounded,requestId:crypto.randomUUID(),fingerprint:previewQ.data.fingerprint,confirm:true});assert.equal(answerQ.status,200,JSON.stringify(answerQ.data));
 const item=answerQ.data.items[0];assert.equal(item.questions[0].evidence[0].paragraph,1);assert.equal(item.questions[0].evidence[0].version,version);assert.ok(item.sourceJobId);
 assert.equal((await call(bankApi,'B',{items:[item]})).status,404);
 assert.equal((await call(bankApi,'A',{items:[{...item,questions:[{...item.questions[0],evidence:[{...item.questions[0].evidence[0],quote:'fake'}]}]}]})).status,409);
 assert.equal((await call(bankApi,'A',{items:[item]})).status,201);
 const stored=await call(bankApi,'A');assert.deepEqual(stored.data.items.find(x=>x.id===item.id).item,item);
 stub({...generated,items:[{...generated.items[0],questions:[{...generated.items[0].questions[0],evidence:[{source:'S1',paragraph:1,quote:'invented'}]}]}]});
 const bad=await call(qp,'A',{...grounded,requestId:crypto.randomUUID(),fingerprint:previewQ.data.fingerprint,confirm:true});assert.equal(bad.status,502);
 assert.deepEqual((await Promise.all(inspections)).filter(Boolean),[]);mock.assertNoPendingInterceptors();
 console.log('PASS: grounded generation, preview consent, exact paragraph evidence, job ownership, bank persistence and forged citation rejection.');

 console.log('PASS: local multilingual search, private owner scope, public visibility, explicit exact preview, model reuse, quote verification, keyword expansion and metered isolated calls.');
 const dhRoute='/api/humanities',dhBody='窗前的月光落在空椅上。\n归人迟迟未到。';
 const baseDH={id:'test-literary',revision:1};
 const dh=(action,fields={})=>call(dhRoute,'dh-user',{...baseDH,action,...fields});
 assert.equal((await dh('save',{revision:0,body:dhBody,metadata:{language:'zh',format:'paste',author:'QA',title:'窗前',source:'自拟测试',tags:''}})).status,200);
 const first={id:'moon',kind:'imagery',name:'月光',category:'光影',explanation:'空椅与月光的并置可能使等待更鲜明。',evidence:[{passage:'p1',quote:'月光落在空椅上'}],keywords:['月光'],links:[{target:'waiting',reason:'两段可合读为等待。'}]};
 const second={id:'waiting',kind:'theme',name:'等待',explanation:'迟迟未到表明期待延续。',evidence:[{passage:'p2',quote:'归人迟迟未到'}],keywords:['归人'],links:[]};
 const previewDH=(await dh('literaryPreview')).data;
 stub({items:[first,second]});
 const gen=await dh('literaryAI',{...previewDH,confirm:true});assert.equal(gen.status,200,JSON.stringify(gen.data));
 const original=(await call(dhRoute+'?run='+gen.data.run,'dh-user')).data.result;
 assert.equal(original.items[0].status,'candidate');
 for(const item of original.items)for(const e of item.evidence)assert.equal(dhBody.slice(e.start,e.end),e.quote);
 const edited=await dh('literaryReview',{parent:gen.data.run,items:original.items.map(i=>({...i,status:'confirmed',note:'我认可引文'}))});
 assert.equal(edited.status,200);assert.equal((await call(dhRoute+'?run='+edited.data.run,'dh-user')).data.result.sourceRun,gen.data.run);
 assert.equal((await dh('literaryReview',{items:[{...second,evidence:[{passage:'p1',quote:'不存在的引文'}]}]})).status,400);
 const invalidPreview=(await dh('literaryPreview')).data;
 stub({items:[{...second,evidence:[{passage:'p2',quote:'虚构结论'}]}]});
 assert.equal((await dh('literaryAI',{...invalidPreview,confirm:true})).status,502);
 console.log('PASS literary provider, two grounded kinds, manual review lineage, rejected invented quotations and provider failure');
 const resumed={...grounded,topic:'月光与叙事',ground:{scope:'private',sources:[{kind:'text',id:'test-literary',version:'1'}]}};
 const noAccess=await call(qp,'other-user',{...resumed,action:'preview',requestId:crypto.randomUUID()});assert.equal(noAccess.status,404);
 const groundPreview=await call(qp,'dh-user',{...resumed,action:'preview',requestId:crypto.randomUUID()});
 assert.equal(groundPreview.status,200,JSON.stringify(groundPreview.data));assert.match(groundPreview.data.sources[0].paragraphs[0].text,/月光/);
 const newPrompt={items:[{title:'所选原文',text:'',questions:[{...generated.items[0].questions[0],stem:'描述本段月光出现的语境。',evidence:[{source:'S1',paragraph:1,quote:'月光落在空椅上'}]}]}]};
 stub(newPrompt);
 stub({reviews:[{n:1,ok:true,answer:'',reason:'参考答案符合原文。'}]},body=>{assert.ok(body.includes('月光'));});
 const groundedText=await call(qp,'dh-user',{...resumed,requestId:crypto.randomUUID(),fingerprint:groundPreview.data.fingerprint,confirm:true});
 assert.equal(groundedText.status,200,JSON.stringify(groundedText.data));
 const savedQ=groundedText.data.items[0].questions[0];assert.equal(savedQ.evidence[0].kind,'text');assert.equal(savedQ.evidence[0].version,'1');
 assert.equal((await call(bankApi,'dh-user',{items:groundedText.data.items})).status,201);
 assert.deepEqual((await Promise.all(inspections)).filter(Boolean),[]);mock.assertNoPendingInterceptors();
 console.log('PASS: saved original text → consent preview → mock grounded generation → private question bank.');
 const graph='/api/knowledge-graph';
 const selection={left:'work:genji',right:'work:everlasting-sorrow'};
 const linkPreview=await call(graph,'domain-user',{action:'association-preview',...selection});assert.equal(linkPreview.status,200);
 const {nonce,fingerprint,input}=linkPreview.data;
 const params={action:'association-suggest',...selection,nonce,fingerprint,confirm:true};
 assert.equal((await call(graph,'unrelated-user',params)).status,409);
 assert.equal((await call(graph,'domain-user',{...params,confirm:false})).status,409);
 const proposal={findings:[{statement:'可比较叙事安排。',evidence:[{source:'S1',quote:input.material[0].excerpt.slice(0,10)}]}],limitations:['适用材料有限'],questions:['可以对照哪些段落？']};
 stub(proposal);
 assert.deepEqual((await call(graph,'domain-user',params)).data.result,proposal);
 assert.equal((await db.prepare("SELECT version FROM private_knowledge_graphs WHERE user_id='domain-user'").first()),null);
 assert.equal((await call(graph,'domain-user',params)).status,409);
 console.log('PASS: AI association preview binds caller and sources, grounded output, no graph mutation, no duplicate request.');
}finally{await mf.dispose();await mock.close();}
