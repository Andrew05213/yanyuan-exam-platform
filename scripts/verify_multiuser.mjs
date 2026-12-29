// Isolated, in-process Worker tests. Never sends test identities to a hosted Site.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync,readdirSync} from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
const require=createRequire(import.meta.url);
const {Miniflare}=require(createRequire(require.resolve('wrangler')).resolve('miniflare'));
const root=path.resolve(import.meta.dirname,'..');
const serverRoot=path.join(root,'dist/server');const paths=readdirSync(serverRoot,{recursive:true}).filter(f=>/\.(m?js)$/.test(f)&&f!=='index.js');
const mf=new Miniflare({modules:[{type:'ESModule',path:path.join(serverRoot,'index.js')},...paths.map(f=>({type:'ESModule',path:path.join(serverRoot,f)}))],modulesRoot:serverRoot,compatibilityDate:'2026-05-15',compatibilityFlags:['nodejs_compat'],bindings:{LEGACY_OWNER_EMAIL:'legacy-owner@qa.invalid'},d1Databases:['DB'],r2Buckets:['BUCKET']});
let checks=0;
const check=(actual,expected)=>{assert.deepEqual(actual,expected);checks++;};
const actor=id=>id?{'oai-authenticated-user-id':id,...(id==='legacy-owner'?{'oai-authenticated-user-email':'legacy-owner@qa.invalid'}:{})}:{};
async function call(route,user,body,extra={}){
 const response=await mf.dispatchFetch('https://study.test'+route,{method:body?'POST':'GET',headers:{...actor(user),...(body?{'Content-Type':'application/json'}:{}),...extra},body:body?JSON.stringify(body):undefined});
 const result=await response.json();return {status:response.status,...result};
}
async function rpc(name,args,user){return call('/mcp',user,{jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:args}});}
try{
 const db=await mf.getD1Database('DB');
 for(const f of readdirSync(path.join(root,'drizzle')).filter(f=>f.endsWith('.sql')).sort())for(const statement of readFileSync(path.join(root,'drizzle',f),'utf8').split('--> statement-breakpoint').map(s=>s.trim()).filter(Boolean))await db.prepare(statement).run();
 for(const uid of ['A','B'])await db.prepare("INSERT INTO research_memberships(user_id,id,role,state,change_id,created_at,updated_at) VALUES(?,?,'member','active',?,?,?)").bind(uid,'fixture-'+uid,'fixture-'+uid,new Date().toISOString(),new Date().toISOString()).run();
 check((await call('/api/session')).authenticated,false);
 check((await call('/api/session','A')).userId,'A');
 const aiResponse=await mf.dispatchFetch('https://study.test/api/ai-grading');check(aiResponse.status,200);const ai=await aiResponse.json();check(ai.status,'not_configured');check(ai.enabled,false);check(ai.score,null);
 check((await call('/api/ai-grading',null,{kind:'writing'})).status,401);
 const aiPost=await mf.dispatchFetch('https://study.test/api/ai-grading',{method:'POST',headers:{...actor('A'),'Content-Type':'application/json'},body:JSON.stringify({kind:'translation',answer:'An answer.'})});check(aiPost.status,400);
 check((await call('/api/ai-grading','A',{kind:'oral'},{Origin:'https://other.test','Sec-Fetch-Site':'cross-site'})).status,403);
 const packet={blocks:[{materialId:'A-material',questions:[{id:1,sourceId:'A-only-question'}]}]};
 const record={id:'qa-A',kind:'packet',schoolId:'pku',title:'A private',payload:packet,expectedRevision:0,ownerId:'B'};
 check((await call('/api/archive','A',record)).status,201);
 check((await call('/api/archive?id=qa-A','A')).title,'A private');
 // The same page must not read or save under a different current account.
 const staleHeaders={'X-Hezhi-Session':'user:A'};
 check((await call('/api/archive?id=qa-A','A',null,staleHeaders)).title,'A private');
 for(const identity of ['B',null]){
  check((await call('/api/archive?id=qa-A',identity,null,staleHeaders)).status,409);
  check((await call('/api/archive',identity,{...record,id:'qa-stale'},staleHeaders)).status,409);
 }
 check((await call('/api/archive?id=qa-stale','B')).status,404);
 check((await call('/api/session','B',null,{'X-Hezhi-Session':'guest'})).status,409);
 check((await call('/api/session',null,null,{'X-Hezhi-Session':'guest'})).authenticated,false);
 check((await call('/api/archive',null,null,{'X-Hezhi-Session':'guest'})).status,401);
 check((await call('/api/archive?id=qa-A','B')).status,404);
 check((await call('/api/archive?id=qa-A')).status,401);
 check((await call('/api/archive','B',{...record,expectedRevision:1,title:'stolen'})).status,404);
 check((await call('/api/archive','A',{...record,expectedRevision:1})).status,200);
 check((await call('/api/archive','A',{...record,expectedRevision:1})).status,409);
 check((await call('/api/archive','B')).records.some(r=>r.id==='qa-A'),false);
 const replay={...record,expectedRevision:1,retryMode:'exact-v1'};
 const receipt=await call('/api/archive','A',replay);
 check([receipt.status,receipt.replayed,receipt.record.revision],[200,true,2]);
 check((await call('/api/archive','B',replay)).status,404);
 for(const patch of [{title:'changed'},{schoolId:'thu'},{kind:'essay'},{expectedRevision:0},{payload:{...packet,changed:true}}]){
  check((await call('/api/archive','A',{...replay,...patch})).status,409)
 }
 const preset={id:'qa-idempotent-preset',kind:'preset',schoolId:'pku',title:'Preset',payload:{schema:2,name:'Preset',config:{}},expectedRevision:0,retryMode:'exact-v1'};
 const saved=await Promise.all([1,2,3].map(()=>call('/api/archive','A',preset)));
 check(saved.map(x=>x.status).sort(),[200,200,201]);
 check(saved.every(x=>x.record?.revision===1),true);
 check(saved.filter(x=>x.replayed).length,2);

 check((await call('/api/archive')).status,401);
 const errors={id:'qa-error-A',kind:'error-set',schoolId:'pku',title:'A errors',expectedRevision:0,payload:{entries:[{sourceId:'A-only-error'}],packet}};
 check((await call('/api/archive','A',errors)).status,201);
 check((await call('/api/archive?kind=error-set','B')).records.length,0);
 check((await call('/api/study-state','A')).generatedIds.includes('A-only-question'),true);
 check((await call('/api/study-state','B')).generatedIds.includes('A-only-question'),false);
 check((await call('/api/study-state','B')).attemptedIds.includes('A-only-error'),false);
 check((await call('/api/study-state','B')).generatedMaterials.includes('A-material'),false);
 check((await call('/api/study-state')).status,401);
 check((await rpc('get_study_record',{id:'qa-A'},'B')).result.isError,true);
 check((await rpc('list_study_records',{kind:'packet'},'B')).result.content[0].text.includes('qa-A'),false);
 check((await rpc('get_study_record',{id:'qa-A'})).result.isError,true);
 await db.prepare("INSERT INTO archive_records(id,kind,school_id,title,payload,created_at,updated_at) VALUES('qa-legacy','packet','pku','Legacy','{}','2026-01-01','2026-01-01')").run();
 check((await call('/api/archive?id=qa-legacy','A')).status,404);
 check((await call('/api/archive?id=qa-legacy','legacy-owner')).title,'Legacy');
 check((await call('/api/archive?id=qa-legacy')).status,401);
 const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a1JcAAAAASUVORK5CYII=','base64');

 // R2 and D1 must refer to the same immutable object, even under races.
 const bucket=await mf.getR2Bucket('BUCKET')
 for(const [pathName,prefix,bytes,table] of [
    ['attachments','asset-',png,'attachments'],
    ['oral-audio','oral-audio-',Buffer.from('OggS-isolated-fixture-001'),'oral_audio']
 ]){
    const id=prefix+crypto.randomUUID()
    const origin='https://study.test/api/'+pathName
    const send=(user='A',body=bytes,key=id,name='same.png')=>mf.dispatchFetch(origin,{method:'POST',body,headers:{...actor(user),'X-Hezhi-Upload-Id':key,'X-File-Name':name}})
    const receipts=await Promise.all([1,2,3,4].map(()=>send()))
    check(receipts.map(r=>r.status).sort(),[200,200,200,201])
    const saved=await Promise.all(receipts.map(r=>r.json()))
    check(saved.every(r=>r.id===id&&r.createdAt===saved[0].createdAt),true)
    check(saved.filter(r=>r.replayed===true).length,3)
    check((await send('B')).status,404)
    check((await send('A',bytes,'wrong-id')).status,400)
    const other=Buffer.from(bytes)
    other[other.length-1]^=1
    check((await send('A',other)).status,409)
    if(pathName==='attachments')check((await send('A',bytes,id,'other.png')).status,409)
    check((await send('A',Buffer.concat([bytes,Buffer.from('later')]))).status,409)
    const row=await db.prepare('SELECT owner_id,object_key FROM '+table+' WHERE id=?').bind(id).first()
    check(row.owner_id,'A')
    const files=await bucket.list({prefix:(pathName==='attachments'?'essays/':'oral/')+id})
    check(files.objects.map(o=>o.key),[row.object_key])
    const response=await mf.dispatchFetch(origin+'?id='+id,{headers:actor('A')})
    check(response.status,200)
    check(Buffer.from(await response.arrayBuffer()),bytes)
    if(pathName==='oral-audio'){
       check((await mf.dispatchFetch(origin+'?id='+id,{method:'DELETE',headers:actor('A')})).status,200)
       check((await send()).status,404)
       check(await bucket.get(row.object_key),null)
       const owner='quota-fixture'
       await db.batch(Array.from({length:29},(_,i)=>db.prepare('INSERT INTO oral_audio(id,owner_id,object_key,mime,size,created_at) VALUES(?,?,?,?,?,?)')
         .bind('quota-'+i,owner,'fixture/quota-'+i,'audio/ogg',4,new Date().toISOString())))
       const contenders=await Promise.all([1,2,3].map(()=>send(owner,bytes,prefix+crypto.randomUUID())))
       check(contenders.map(x=>x.status).sort(),[201,429,429])
       const winner=await contenders.find(x=>x.status===201).json()
       check((await send(owner,bytes,winner.id)).status,200)
       check((await db.prepare('SELECT COUNT(*) AS n FROM oral_audio WHERE owner_id=?').bind(owner).first()).n,30)
    }
 }
 const imageRes=await mf.dispatchFetch('https://study.test/api/attachments',{method:'POST',headers:{...actor('A'),'Content-Type':'image/png','X-File-Name':'qa.png'},body:png});
 check(imageRes.status,201);const image=await imageRes.json();
 for(const [user,status] of [['A',200],['B',404],[null,401]])check((await mf.dispatchFetch('https://study.test/api/attachments?id='+image.id,{headers:actor(user)})).status,status);
 const essay={id:'qa-essay',kind:'essay',schoolId:'pku',title:'A essay',payload:{originalText:'Private essay.',images:[{id:image.id}]},expectedRevision:0};
 check((await call('/api/archive','B',essay)).status,400);
 check((await call('/api/archive','A',essay)).status,201);
 // Import a real complete critique, append a second review and preserve the first.
 const readyEssay={...essay,expectedRevision:1,payload:{...essay.payload,textConfirmed:true,prompt:'Write about practice.'}};
 check((await call('/api/archive','A',readyEssay)).status,200);
 const readyRecord=await call('/api/archive?id=qa-essay','A');
 const critique={summary:'Test critique',dimensions:[['审题与内容完成度',20],['论证与逻辑',25],['结构与衔接',15],['语法与句法',20],['词汇与表达',15],['拼写、标点与格式',5]].map(([name,max])=>({name,max,score:max,reason:'Test evidence'})),total:100,priorities:['Content','Language','Structure'],sentences:[{original:'Private essay.',languageIssue:'Test',logicIssue:'Test',minimalEdit:'Private essay.',matureExpression:'Private essay.'}],paragraphs:[],vocabulary:[],optimizedText:'Private essay.'};
 const importBody={essayId:'qa-essay',sourceHash:readyRecord.sourceHash,review:critique};
 check((await call('/api/essays/review','A',{...importBody,sourceHash:'stale'})).status,400);
 check((await call('/api/essays/review','A',{...importBody,review:{...critique,total:99}})).status,400);
 check((await call('/api/essays/review','A',importBody)).status,200);
 const second=structuredClone(critique);second.dimensions[0].score=19;second.total=99;
 check((await call('/api/essays/review','A',{...importBody,review:second})).status,200);
 const reviewed=await call('/api/archive?id=qa-essay','A');
 check(reviewed.payload.firstReview.total,100);check(reviewed.payload.latestReview.total,99);check(reviewed.payload.reviews.length,2);
 check((await call('/api/archive','A',{...readyEssay,expectedRevision:reviewed.revision,payload:{...reviewed.payload,originalText:'Changed original.'}})).status,400);
 check((await call('/api/essays/review','B',{essayId:'qa-essay',sourceHash:'qa',review:{}})).status,404);
 check((await rpc('save_essay_transcription',{essayId:'qa-essay',text:'stolen',verification:'needs-user-check'},'B')).result.isError,true);
 const reviewIntent={...importBody,expectedRevision:reviewed.revision,requestId:'essay-review-browser-try-0001'}
 const calls=await Promise.all(Array.from({length:4},()=>call('/api/essays/review','A',reviewIntent)))
 check(calls.map(r=>r.status),[200,200,200,200])
 check(calls.filter(r=>r.record?.replayed).length,3)
 check(new Set(calls.map(r=>r.record.updatedAt)).size,1)
 check((await call('/api/essays/review','A',{...reviewIntent,review:second})).status,409)
 check((await call('/api/essays/review','A',{...reviewIntent,requestId:'essay-review-browser-try-0002'})).status,409)
 check((await call('/api/essays/review','B',reviewIntent)).status,404)
 check((await call('/api/essays/review','A',{...reviewIntent,expectedRevision:undefined})).status,400)
 const afterRepeat=await call('/api/archive?id=qa-essay','A')
 check(afterRepeat.revision,reviewed.revision+1)
 check(afterRepeat.payload.reviews.length,3)
 check(afterRepeat.payload.firstReview,reviewed.payload.firstReview)
 check(afterRepeat.payload.reviews[1],reviewed.payload.reviews[1])
 for(const change of [{reviews:[]},{latestReview:second},{prompt:'changed'},{images:[]}]){
   check((await call('/api/archive','A',{...readyEssay,expectedRevision:afterRepeat.revision,payload:{...afterRepeat.payload,...change}})).status,400)
 }
 check((await call('/api/archive','A',{...readyEssay,id:'essay-forgery',expectedRevision:0,payload:afterRepeat.payload})).status,400)
 const nextReview=await call('/api/essays/review','A',{...reviewIntent,expectedRevision:afterRepeat.revision,requestId:'essay-review-browser-try-0002',review:second})
 check(nextReview.status,200)
 check((await call('/api/essays/review','A',reviewIntent)).record.revision,afterRepeat.revision)
 check((await call('/api/archive?id=qa-essay','A')).revision,nextReview.record.revision)
 const review={id:'qa-review',kind:'review-attempt',schoolId:'pku',title:'Redo',payload:{parentId:'qa-error-A',answers:{}},expectedRevision:0};
 check((await call('/api/archive','B',review)).status,400);
 const q1={id:1,kind:'multiple',answer:'AC',points:10,options:['A','B','C','D']}
 const q2={id:7,kind:'fill',accepted:['x'],points:10}
 const cases=[{qid:1,question:q1,selected:'B',correct:'AC'},{qid:7,question:q2,selected:'X',correct:'x'}]
 const baseErrors={id:'qa-review-parent',kind:'error-set',schoolId:'pku',title:'Review originals',expectedRevision:0,payload:{entries:cases,packet:{title:'Reference',subject:'数学'}}}
 check((await call('/api/archive','A',baseErrors)).status,201)
 check((await call('/api/archive','A',{...baseErrors,expectedRevision:1,payload:{...baseErrors.payload,entries:cases.slice(1)}})).status,400)
 check((await call('/api/archive','A',{...baseErrors,expectedRevision:1,payload:{...baseErrors.payload,reflection:'First note'}})).status,200)
 const redo={...review,id:'qa-review-stable',retryMode:'exact-v1',payload:{schema:1,reviewVersion:1,scoringVersion:1,parentId:baseErrors.id,packet:{subject:'数学',blocks:[{questions:[q1,q2]}]},answers:{1:'CA',7:'X'},answered:2,correct:1,total:2,reviewedAt:'2026-11-30T09:00:00.000Z'}}
 for(const patch of [{correct:2},{answered:1},{total:3},{answers:{1:'CC'}},{answers:{1:'AC',7:'X',8:'foreign'}},{packet:{subject:'英语',blocks:[{questions:[q1,q2]}]}},{parentId:'qa-essay'},{reviewVersion:2},{scoringVersion:0}]){
   check((await call('/api/archive','A',{...redo,payload:{...redo.payload,...patch}})).status,400)
 }
 check((await call('/api/archive','B',redo)).status,400)
 check((await call('/api/archive','A',{...redo,schoolId:'thu'})).status,400)
 const attempts=await Promise.all(Array.from({length:4},()=>call('/api/archive','A',redo)))
 check(attempts.map(r=>r.status).sort(),[200,200,200,201])
 check(attempts.map(r=>r.record.revision),[1,1,1,1])
 check((await call('/api/archive','A',{...redo,expectedRevision:1})).status,409)
 check((await call('/api/archive','A',{...redo,expectedRevision:1,payload:{...redo.payload,reviewVersion:undefined}})).status,409)
 const roundTwo={...redo,id:'qa-next-round',payload:{...redo.payload,answers:{7:'x'},answered:1}}
 check((await call('/api/archive','A',roundTwo)).status,201)
 check((await call('/api/archive?id='+redo.id,'A')).payload.answers,redo.payload.answers)
 check((await call('/api/archive?id='+baseErrors.id,'A')).payload.entries,cases)
 const upload=await mf.dispatchFetch('https://study.test/api/material-files',{method:'POST',headers:{...actor('A'),'X-File-Name':'shared.txt'},body:'original public source'});
 check(upload.status,201);const file=await upload.json();
 check((await mf.dispatchFetch('https://study.test/api/material-files?id='+file.id)).status,404);
 const material={title:'QA source',subject:'英语',section:'mc',tier:'cet4',text:'Original study material',source:'QA original',sourceUrl:'https://example.org/source',reason:'常用词汇与直接理解',authorAlias:'QA alias',rights:'original',shareConfirmed:true,fileIds:[file.id],questions:[{kind:'mc',stem:'One plus one?',options:['2','3','4','5'],answer:'A',analysis:'1+1=2'}],ownerId:'B'};
 check((await call('/api/materials',null,material)).status,401);
 check((await call('/api/materials','B',material)).status,400);
 check((await call('/api/materials','A',{...material,shareConfirmed:false})).status,400);
 check((await call('/api/materials','A',{...material,sourceUrl:'javascript:alert(1)'})).status,400);
 check((await call('/api/materials','A',{...material,questions:[{...material.questions[0],answer:'E'}]})).status,400);
 check((await call('/api/materials','A',{...material,section:'reading',text:''})).status,400);
 const created=await call('/api/materials','A',material);check(created.status,201);const m=created.material;
 check('ownerId' in m,false);
 check((await call('/api/materials?mine=1','B')).materials.length,0);
 check((await call('/api/materials?mine=1')).status,401);
 check((await call('/api/materials','B',{...material,id:m.id,expectedRevision:m.revision})).status,404);
 check((await call('/api/materials?catalog=1')).restricted,true);check((await call('/api/materials?catalog=1')).items.length,0);
 const publicList=await call('/api/materials?catalog=1','B');check(publicList.items.length,1);
 await db.prepare("UPDATE research_memberships SET state='suspended' WHERE user_id='A'").run();
 const ownCatalog=await call('/api/materials?catalog=1','A');check(ownCatalog.restricted,true);check(ownCatalog.items[0]?.id,publicList.items[0].id);
 const materialFeedback={source:'material',sourceId:m.id,kind:'question',questionId:m.questions[0].id,category:'format',comment:'核对题目格式'};
 check((await call('/api/feedback','A',materialFeedback)).status,200);
 check((await call('/api/feedback','B',materialFeedback)).status,200);
 await db.prepare("UPDATE research_memberships SET state='suspended' WHERE user_id='B'").run();
 check((await call('/api/feedback','B',materialFeedback)).status,404);
 await db.prepare("UPDATE research_memberships SET state='active' WHERE user_id='B'").run();
 await db.prepare("UPDATE research_memberships SET state='active' WHERE user_id='A'").run();
 check((await mf.dispatchFetch('https://study.test/api/material-files?id='+file.id)).status,404);check((await mf.dispatchFetch('https://study.test/api/material-files?id='+file.id,{headers:actor('B')})).status,200);
 const box={console,crypto,structuredClone};vm.createContext(box);for(const f of ['study-scoring.js','hub-engine.js','workflows-engine.js','difficulty-engine.js'])vm.runInContext(readFileSync(path.join(root,'public',f),'utf8'),box);
 const catalog=JSON.parse(readFileSync(path.join(root,'public/difficulty.json')));catalog.items=publicList.items;
 const hub=JSON.parse(readFileSync(path.join(root,'public/schools.json')));
 const config={schema:'tiers-v1',schoolId:'pku',subject:'英语',name:'Community',minutes:30,topics:[],rows:[{section:'mc',tier:'cet4',count:1}]};
 const sharedPacket=box.DifficultyEngine.makePacket(catalog,config,hub);
 check(sharedPacket.count,1);check(sharedPacket.blocks[0].questions[0].difficulty.status,'上传者自标，未审核');
 const revised=await call('/api/materials','A',{...material,id:m.id,expectedRevision:m.revision,title:'Revised'});check(revised.status,200);
 check((await call('/api/materials?catalog=1','B')).items[0].id===publicList.items[0].id,false);
 check((await call('/api/materials','A',{id:m.id,expectedRevision:revised.material.revision,action:'withdraw'})).status,200);
 check((await call('/api/materials?id='+m.id)).status,404);
 check((await call('/api/materials?catalog=1')).items.length,0);
 check((await mf.dispatchFetch('https://study.test/api/material-files?id='+file.id)).status,404);
 check((await mf.dispatchFetch('https://study.test/api/material-files?id='+file.id,{headers:actor('A')})).status,200);
 check((await call('/api/materials','A',{...material,fileIds:[],questions:[]})).status,201);
 const batch=await call('/api/materials','A',{...material,fileIds:[],questions:[material.questions[0],material.questions[0]]});check(batch.status,201);
 const batchList=await call('/api/materials?catalog=1','B');check(batchList.items.length,2);
 assert.throws(()=>box.DifficultyEngine.makePacket({...catalog,items:batchList.items},{...config,rows:[{section:'mc',tier:'cet4',count:2}]},hub),/扣除重复/);
 const distinctItems=batchList.items.map((item,i)=>({...item,questions:item.questions.map(q=>({...q,stem:q.stem+' '+i}))}));
 const both=box.DifficultyEngine.makePacket({...catalog,items:distinctItems},{...config,rows:[{section:'mc',tier:'cet4',count:2}]},hub);check(both.count,2);
 check((await call('/api/materials','A',{...material,fileIds:[],section:'fill'})).status,400);
 check((await call('/api/materials','A',material,{'Origin':'https://other.test','Sec-Fetch-Site':'cross-site'})).status,403);
 console.log('Passed '+checks+' multi-user privacy, ownership, reference, publication, revision and community assembly checks.');
}finally{await mf.dispose();}
