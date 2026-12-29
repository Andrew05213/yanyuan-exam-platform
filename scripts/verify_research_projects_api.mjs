import {verifyEvidence} from './check-project-evidence.mjs'
import {verifyProjectReceipts} from './check-project-receipts.mjs'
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
  modulesRoot:server,compatibilityDate:'2026-05-15',compatibilityFlags:['nodejs_compat'],
  d1Databases:['DB'],r2Buckets:['BUCKET'],bindings:{ADMIN_USER_IDS:'admin'},
  outboundService:()=>new Response(null,{status:403}),
});
async function call(actor,query='',body,origin='https://study.test'){
  const headers={...(actor?{'oai-authenticated-user-id':actor,'oai-authenticated-user-email':actor+'@qa.invalid'}:{}),
    ...(body?{'Content-Type':'application/json','Origin':origin}:{})};
  const response=await mf.dispatchFetch('https://study.test/api/research-projects'+query,{method:body?'POST':'GET',headers,body:body?JSON.stringify(body):undefined});
  return {status:response.status,data:await response.json(),cache:response.headers.get('cache-control')};
}
try{
  const db=await mf.getD1Database('DB'),stamp=new Date().toISOString(),codes={A:crypto.randomUUID(),B:crypto.randomUUID()};
  for(const file of readdirSync(path.join(root,'drizzle')).filter(x=>x.endsWith('.sql')).sort()){
    for(const sql of readFileSync(path.join(root,'drizzle',file),'utf8').split('--> statement-breakpoint').map(s=>s.trim()).filter(Boolean))await db.prepare(sql).run();
  }
  for(const actor of ['A','B']){
    await db.prepare("INSERT INTO research_memberships(user_id,id,role,state,change_id,created_at,updated_at) VALUES(?,?,'member','active',?,?,?)").bind(actor,codes[actor],crypto.randomUUID(),stamp,stamp).run();
    await db.prepare("INSERT INTO entries(user_id,id,title,content,updated_at) VALUES(?,?,?,?,?)").bind(actor,'note_'+actor,'私人标题 '+actor,'PRIVATE_BODY_'+actor,stamp).run();
  }
  await verifyProjectReceipts({call,db})
  assert.equal((await call(null)).status,401);
  assert.equal((await call('A','',{action:'create',title:'Project'},'https://elsewhere.invalid')).status,403);
  const {data:{id},status}=await call('A','',{action:'create',title:'Project',question:'Private question'});
  assert.equal(status,201);
  const get=actor=>call(actor,'?id='+id);
  const act=(actor,revision,action,extra={})=>call(actor,'',{id,revision,action,...extra});
  assert.equal((await get('admin')).status,404);
  assert.equal((await get('B')).status,404);
  assert.equal((await call('A','?q=Project')).data.projects.length,1);
  assert.equal((await call('A','?q=Absent')).data.projects.length,0);
  assert.equal((await call('B','?q=Project')).data.projects.length,0);
  assert.match((await get('A')).cache,/no-store/);
  assert.equal((await act('A',1,'link',{noteId:'note_B'})).status,404);
  assert.equal((await act('A',1,'link',{noteId:'note_A'})).status,200);
  await db.prepare("WITH RECURSIVE n(x) AS (SELECT 1 UNION ALL SELECT x+1 FROM n WHERE x<300)"+
    " INSERT INTO entries(user_id,id,title,content,updated_at) SELECT 'A','newer_'||x,'Later title','','2099-01-01' FROM n").run();
  const picker=await get('A');
  assert.equal(picker.data.notes.some(n=>n.id==='note_A'),false);
  assert.equal(picker.data.project.links[0].id,'note_A');
  assert.equal(picker.data.nextNoteOffset,50);
  assert.equal((await call('A','?id='+id+'&noteOffset=300')).data.notes[0].id,'note_A');
  assert.equal((await call('A','?id='+id+'&noteQuery='+encodeURIComponent('私人标题 A'))).data.notes[0].id,'note_A');
  await db.prepare("UPDATE entries SET folder='archived' WHERE user_id='A' AND id='note_A'").run();
  assert.equal((await get('A')).data.project.links[0].folder,'archived');
  assert.equal((await act('A',2,'invite',{code:codes.B})).status,200);
  const pending=await get('B');
  assert.equal(pending.data.project.role,'invited');
  assert.equal(pending.data.project.question,undefined);
  const invitation=(await call('B','?q=Project')).data.projects[0]
  assert.equal(invitation.role,'invited')
  assert.equal(invitation.question,undefined)
  assert.equal((await call('A','?q=Project')).data.projects[0].question,'Private question')
  assert.doesNotMatch(JSON.stringify(invitation),/description|members|links|createdWith|lastWrite/)
  assert.equal((await act('B',3,'respond',{accept:true})).status,200);
  const shared=await get('B');
  assert.equal(shared.data.project.question,'Private question');
  const collaboration=(await call('B','?q=Project')).data.projects[0]
  assert.equal(collaboration.role,'collaborator')
  assert.equal(collaboration.question,undefined)
  assert.equal(shared.data.project.members,undefined);
  assert.deepEqual(shared.data.project.links,[]);
  assert.ok(!JSON.stringify(shared.data).includes('私人标题 A'));
  assert.ok(!JSON.stringify(shared.data).includes('PRIVATE_BODY_'));
  assert.equal((await act('B',4,'milestone-add',{title:'Forbidden'})).status,404);
  assert.equal((await act('B',4,'link',{noteId:'note_B'})).status,200);
  await db.prepare("UPDATE research_memberships SET state='suspended' WHERE user_id='B'").run();
  assert.equal((await get('B')).status,404);
  assert.deepEqual((await call('B')).data.projects,[]);
  await db.prepare("UPDATE research_memberships SET state='active' WHERE user_id='B'").run();
  const owner=await get('A'),memberId=owner.data.project.members[0].id;
  assert.ok(!('userId' in owner.data.project.members[0]));
  assert.equal((await act('A',5,'revoke',{memberId})).status,200);
  assert.equal((await get('B')).status,404);
  assert.deepEqual((await call('B','?q=Project')).data.projects,[])
  assert.equal((await db.prepare("SELECT count(*) AS n FROM entries WHERE id='note_B'").first()).n,1);
  const race=await Promise.all(['一','二'].map(title=>act('A',6,'milestone-add',{title})));
  assert.deepEqual(race.map(r=>r.status).sort(),[200,409]);
  assert.equal((await act('A',7,'archive')).status,200);
  assert.equal((await act('A',8,'restore')).status,200);
  assert.equal((await act('A',9,'unlink',{noteId:'note_A'})).status,200);
  assert.deepEqual((await get('A')).data.project.links,[]);
  assert.equal((await act('A',10,'delete',{confirm:true})).status,200);
  assert.equal((await get('A')).status,404);
  assert.equal((await db.prepare('SELECT count(*) AS n FROM entries').first()).n,302);
  await db.prepare("UPDATE entries SET folder='active' WHERE user_id='A' AND id='note_A'").run();
  const created=await call('A','',{action:'create',title:'雪国的季节线索',question:'季节是否改变叙事节奏？'});
  const pid=created.data.id,query='?id='+pid,work=(actor,revision,action,extra={})=>call(actor,'',{action,id:pid,revision,...extra});
  const pointer={kind:'note',id:'note_A'};
  assert.equal((await work('A',1,'bench-plan',{theme:'季节',purpose:'比较叙述',plan:'对照开篇与结尾',progress:'已完成初读'})).status,200);
  assert.equal((await work('A',1,'bench-hypothesis',{claim:'旧版写入'})).status,409);
  assert.equal((await call('A',query+'&mode=bench-source&source='+encodeURIComponent(JSON.stringify({kind:'note',id:'note_B'})))).status,404);
  assert.equal((await work('A',2,'bench-review',{source:pointer,view:'阅读记录',locator:'开篇',relevance:'季节',evaluation:'需要反证'})).status,200);
  assert.equal((await work('A',3,'bench-hypothesis',{claim:'季节描写影响节奏。'})).status,200);
  const {id:hypothesis}=(await call('A',query)).data.workbench.bench.hypotheses[0];
  assert.equal((await work('A',4,'bench-evidence',{hypothesis,source:pointer,side:'support',quote:'伪造引文',reason:'论证',locator:''})).status,400);
  const ev={hypothesis,source:pointer,quote:'PRIVATE_BODY_A',locator:'开篇'};
  assert.equal((await work('A',4,'bench-evidence',{...ev,side:'support',reason:'支持判断'})).status,200);
  assert.equal((await work('A',5,'bench-evidence',{...ev,side:'counter',reason:'也存在不同读法'})).status,200);
  assert.equal((await work('A',6,'bench-update-hypothesis',{hypothesis,judgment:'只在所选段落中成立。',confirmed:true})).status,200);
  assert.equal((await work('A',7,'bench-draft',{background:'作品简介',method:'对照阅读',limitations:'样本较少',conclusion:'尚需更多文本检验。'})).status,200);
  assert.equal((await work('A',8,'bench-archive')).status,200);
  const rid=(await call('A',query)).data.workbench.bench.reports[0].id;
  const reportQuery=query+'&mode=bench-report&report='+rid;
  const archivedSource=async actor=>mf.dispatchFetch('https://study.test/api/humanities?'+new URLSearchParams({trainKind:'report',trainId:rid,trainVersion:(await call('A',query)).data.workbench.bench.reports[0].at}),{headers:{'oai-authenticated-user-id':actor}});
  const reportSource=await archivedSource('A');assert.equal(reportSource.status,200);assert.match(JSON.stringify(await reportSource.json()),/仅适用|所选段落/);
  assert.equal((await archivedSource('B')).status,404);

  const report=(await call('A',reportQuery)).data;
  assert.match(JSON.stringify(report.report),/反面.*PRIVATE_BODY_A/);
  assert.match(report.links[0].href,/reading-notes#note\/note_A/);
  assert.equal(report.manifest.sources.length,1)
  assert.deepEqual(report.manifest.sources[0].source,pointer)
  assert.equal(report.links.length,2)
  assert.match(report.links[1].href,/from=0&to=14&digest=[a-f0-9]{64}&noteRevision=\d+#note\/note_A/)
  assert.deepEqual((await call('A',reportQuery+'&format=check')).data,{available:true,legacy:false,sources:1})
  const child=(await call('A','',{action:'create',title:'引用旧报告',question:'历史引用如何变化？'})).data.id
  const derive=(revision,action,extra={})=>call('A','',{id:child,revision,action,...extra})
  assert.equal((await derive(1,'bench-hypothesis',{claim:'既有判断待核'})).status,200)
  const childHyp=(await call('A','?id='+child)).data.workbench.bench.hypotheses[0].id
  assert.equal((await derive(2,'bench-evidence',{hypothesis:childHyp,source:{kind:'report',id:rid},side:'support',quote:'',reason:'回查内部报告',locator:'结论'})).status,200)
  assert.equal((await derive(3,'bench-update-hypothesis',{hypothesis:childHyp,confirmed:true,judgment:'仅供对照'})).status,200)
  assert.equal((await derive(4,'bench-draft',{background:'',method:'',limitations:'',conclusion:'仅供回查'})).status,200)
  assert.equal((await derive(5,'bench-archive')).status,200)
  const nestedId=(await call('A','?id='+child)).data.workbench.bench.reports[0].id
  const nestedQuery='?id='+child+'&mode=bench-report&report='+nestedId
  assert.equal((await call('A',nestedQuery+'&format=check')).status,200)

  assert.equal((await call('B',reportQuery)).status,404);
  const catalog=await call('A',query+'&mode=bench-search&kind=report&q='+encodeURIComponent('雪国'));
  assert.deepEqual(catalog.data.items,[{id:rid,title:'雪国的季节线索'}]);
  const indexRow=await db.prepare('SELECT owner_id,source_count FROM research_project_reports WHERE project_id=? AND report_id=?').bind(pid,rid).first()
  assert.deepEqual(indexRow,{owner_id:'A',source_count:1})
  assert.equal((await db.prepare("SELECT count(*) AS n FROM research_project_evidence WHERE owner_id='A' AND project_id=? AND source_id='note_A'").bind(pid).first()).n,2)
  assert.equal((await call('A','?id='+child+'&mode=bench-report&report='+rid)).status,404)
  async function crossModule(path, actor) {
    const response=await mf.dispatchFetch('https://study.test/api/'+path,{headers:{'oai-authenticated-user-id':actor}})
    assert.match(response.headers.get('cache-control'),/no-store/)
    return {status:response.status,body:await response.json()}
  }
  const related=await crossModule('workspace?kind=note&id=note_A','A')
  assert.equal(related.status,200,JSON.stringify(related.body))
  assert.ok(related.body.groups.some(group=>group.links.some(link=>link.href.includes(pid))))
  assert.doesNotMatch(JSON.stringify(related.body),/PRIVATE_BODY_/)
  assert.equal((await crossModule('workspace?kind=note&id=note_A','B')).status,404)
  for(const path of ['library-center?category=reports','integration']){
    const response=await crossModule(path,'A')
    assert.equal(response.status,200,JSON.stringify(response.body))
    assert.ok(JSON.stringify(response.body).includes(rid))
    assert.doesNotMatch(JSON.stringify(response.body),/PRIVATE_BODY_/)
    const hidden=await crossModule(path,'B')
    assert.equal(hidden.status,200)
    assert.ok(!JSON.stringify(hidden.body).includes(rid))
  }
  const reusable=await call('A',query+'&mode=bench-source&source='+encodeURIComponent(JSON.stringify({kind:'report',id:rid})));
  assert.equal(reusable.status,200);assert.match(reusable.data.href,/openReport=/);

  const download=await mf.dispatchFetch('https://study.test/api/research-projects'+reportQuery+'&format=docx',{headers:{'oai-authenticated-user-id':'A'}});
  assert.equal(download.status,200);assert.match(Buffer.from(await download.arrayBuffer()).toString(),/word\/document.xml/);
  // Seed nine synthetic versions from the archived fixture, including
  // historical private body content that must not appear in the editor.
  const copy=JSON.parse((await db.prepare('SELECT payload FROM research_projects WHERE id=?').bind(pid).first()).payload)
  copy.id=crypto.randomUUID()
  copy.revision=1
  copy.workbench.reports=Array.from({length:9},(_,index)=>({
    ...report,id:crypto.randomUUID(),report:{...report.report,title:'旧档 '+index},legacyField:'ORIGINAL_ONLY_'+index,
  }))
  await db.prepare("INSERT INTO research_projects VALUES(?,?,?,'active',1,?)")
    .bind(copy.id,'A',JSON.stringify(copy),stamp).run()
  const saveCopy=(revision,action,fields={})=>call('A','',{id:copy.id,revision,action,...fields})
  const copyQuery='?id='+copy.id
  const retry={requestId:crypto.randomUUID()}
  assert.equal((await saveCopy(1,'bench-archive',retry)).status,200)
  assert.equal((await saveCopy(1,'bench-archive',retry)).data.replayed,true)
  assert.equal((await saveCopy(2,'bench-archive')).status,400)
  assert.equal((await saveCopy(2,'update',{title:'保留测试',description:'核验',question:'十份报告是否仍可回查？'})).status,200)
  assert.equal((await saveCopy(3,'bench-plan',{theme:'测试',purpose:'核验',plan:'再查',progress:'初读'})).status,200)
  const editedCopy=(await call('A',copyQuery)).data
  assert.equal(editedCopy.project.revision,4)
  assert.equal(editedCopy.workbench.bench.reports.length,10)
  assert.deepEqual(editedCopy.workbench.bench.reports.slice(1).map((r)=>r.id),copy.workbench.reports.map((r)=>r.id))
  assert.doesNotMatch(JSON.stringify(editedCopy.workbench.bench.reports),/ORIGINAL_ONLY_|PRIVATE_BODY_/)
  const oldCopy=copyQuery+'&mode=bench-report&report='+copy.workbench.reports[8].id
  assert.deepEqual((await call('A',oldCopy)).data,copy.workbench.reports[8])
  assert.equal((await call('B',oldCopy)).status,404)
  assert.equal((await saveCopy(4,'delete',{confirm:true})).status,200)
  assert.equal((await db.prepare('SELECT count(*) AS n FROM research_project_directory WHERE project_id=?').bind(copy.id).first()).n,0)
  console.log('PASS: archive prepending, exact retry, ten-version ceiling, legacy originals after sparse updates and owner-private directory cleanup.')
  await db.prepare("UPDATE entries SET revision=revision+1 WHERE user_id='A' AND id='note_A'").run();
  assert.equal((await work('A',9,'bench-archive')).status,409);
  for(const format of ['markdown','print','docx','check']){
   for(const q of [reportQuery,nestedQuery]){
    const blocked=await call('A',q+'&format='+format)
    assert.equal(blocked.status,409)
    assert.doesNotMatch(JSON.stringify(blocked.data),/PRIVATE_BODY_A/)
    assert.equal((await call('B',q+'&format='+format)).status,404)
   }
  }
  assert.equal((await archivedSource('A')).status,409)
  assert.equal((await derive(6,'bench-archive')).status,409)
  assert.equal((await call('A',nestedQuery)).status,200)
  console.log('PASS: exact report locators, nested source validation, stale training or export denied, owner historical versions retained.')
  assert.deepEqual((await call('A',reportQuery)).data,report);
  assert.equal((await work('A',9,'archive')).status,200);
  assert.equal((await call('A',reportQuery)).status,200);
  assert.equal((await work('A',10,'bench-hypothesis',{claim:'归档后写入'})).status,409);
  const graph=await mf.dispatchFetch('https://study.test/api/knowledge-graph?kind=project_report',{headers:{'oai-authenticated-user-id':'A'}});
  assert.equal(graph.status,200);assert.match(await graph.text(),new RegExp(rid));
  console.log('PASS: Phase 5 project, source review, exact citations, counterevidence, immutable report, DOCX, graph, stale source and account isolation.');
  const bookProject=(await call('A','',{action:'create',title:'对照作品'})).data.id;
  const bookLink=(actor,revision,action,entity)=>call(actor,'',{id:bookProject,revision,action,entity});
  assert.equal((await bookLink('B',1,'bench-attach-entity','work:genji')).status,404);
  assert.equal((await bookLink('A',1,'bench-attach-entity','work:genji')).status,200);
  const bookView=await call('A','?id='+bookProject);
  assert.deepEqual(bookView.data.workbench.entities,[{id:'work:genji',title:'源氏物语'}]);
  assert.equal((await call('A','',{action:'bench-attach-source',id:bookProject,revision:2,source:{kind:'note',id:'note_A'}})).status,200);
  assert.equal((await call('A','?id='+bookProject)).data.workbench.bench.materials[0].id,'note_A');
  assert.equal((await bookLink('A',3,'bench-detach-entity','work:genji')).status,200);
  assert.deepEqual((await call('A','?id='+bookProject)).data.workbench.entities,[]);
  const createFromSource={action:'create',title:'从原文发起研究',question:'季节描写如何变化？',source:{kind:'note',id:'note_A'}};
  assert.equal((await call('B','',createFromSource)).status,404);
  assert.equal((await call('A','',{...createFromSource,question:''})).status,400);
  const linkedProject=await call('A','',createFromSource);
  assert.equal(linkedProject.status,201);
  const linkedDetail=(await call('A','?id='+linkedProject.data.id)).data;
  assert.equal(linkedDetail.project.question,createFromSource.question);
  assert.deepEqual(linkedDetail.workbench.bench.materials,[createFromSource.source]);
  await verifyEvidence({db,call})
  console.log('PASS: private project access, consent, community suspension, owner-only controls, note isolation, revocation, concurrency, archive and deletion.');
}finally{await mf.dispose();}
