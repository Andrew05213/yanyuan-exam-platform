import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync,readdirSync} from 'node:fs';
import path from 'node:path';
const require=createRequire(import.meta.url),{Miniflare}=require(createRequire(require.resolve('wrangler')).resolve('miniflare'));
const root=path.resolve('dist/server'),modules=['index.js',...readdirSync(root,{recursive:true}).filter(f=>/\.m?js$/.test(f)&&f!=='index.js')];
const mf=new Miniflare({modules:modules.map(f=>({type:'ESModule',path:path.join(root,f)})),modulesRoot:root,compatibilityDate:'2026-05-15',compatibilityFlags:['nodejs_compat'],d1Databases:['DB'],r2Buckets:['BUCKET']});
const stamp=new Date().toISOString();
async function call(user,query={},body,extra={}){const r=await mf.dispatchFetch('https://study.test/api/knowledge-graph?'+new URLSearchParams(query),{method:body?'POST':'GET',headers:{...(user?{'oai-authenticated-user-id':user,'oai-authenticated-user-email':user+'@qa.invalid'}:{}),...(body?{'Content-Type':'application/json'}:{}),...extra},body:body?JSON.stringify(body):undefined});return {status:r.status,body:await r.json(),cache:r.headers.get('cache-control')};}
try{
 const db=await mf.getD1Database('DB');for(const f of readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort())for(const q of readFileSync('drizzle/'+f,'utf8').split('--> statement-breakpoint').map(s=>s.trim()).filter(Boolean))await db.prepare(q).run();
 for(const [user,id,title] of [['A','same','Own A'],['A','second','Own A second'],['B','same','Private B']])await db.prepare("INSERT INTO entries(user_id,id,title,content,status,updated_at,tags) VALUES(?,?,?,?,?,?,?)").bind(user,id,title,'PRIVATE_BODY_'+user,'在读',stamp,'fixture_unique_tag').run();
 assert.equal((await call(null)).status,401);
 const a=await call('A',{kind:'note'});assert.equal(a.status,200,JSON.stringify(a.body));assert.match(a.cache,/no-store/);assert.deepEqual(a.body.nodes.map(n=>n.title).sort(),['Own A','Own A second']);assert.ok(!JSON.stringify(a.body).includes('PRIVATE_BODY'));assert.ok(!JSON.stringify(a.body).includes('Private B'));
 const other=await call('B',{kind:'note'});assert.equal(other.body.nodes.length,1);
 const catalog=await call('A',{kind:'resource'});assert.ok(catalog.body.nodes.length>0);const resource=catalog.body.nodes[0],rid=JSON.parse(resource.id.slice(resource.id.indexOf(':')+1))[0];
 await db.prepare("INSERT INTO materials(user_id,id,data,deleted,updated_at) VALUES(?,?,?,?,?)").bind('A',rid,'{}',1,stamp).run();
 assert.equal((await call('A',{focus:resource.id})).status,404);assert.equal((await call('B',{focus:resource.id})).status,200);
 const project={id:'own-project',title:'Own project fixture',workbench:{entities:['work:genji']},links:[null,{ownerId:'B',noteId:'second'},{ownerId:'A',noteId:42},{ownerId:'A',noteId:'same'},{ownerId:'B',noteId:'same'}]};
 await db.prepare("INSERT INTO research_projects(id,owner_id,payload,status,revision,updated_at) VALUES(?,?,?,?,?,?)").bind('own-project','A',JSON.stringify(project),'active',1,stamp).run();
 const nativeKey='domain_entity:'+JSON.stringify(['work:genji']);
 const canonical=await call('A',{focus:nativeKey});
 assert.equal(canonical.status,200,JSON.stringify(canonical.body));
 assert.ok(canonical.body.focus.edges.some(r=>r.relation==='project_entity'&&r.provenance==='user'));
 assert.ok(canonical.body.focus.edges.some(r=>r.relation==='domain_relation'&&r.citation.title&&r.citation.locator));
 assert.ok(!(await call('B',{focus:nativeKey})).body.focus.edges.some(r=>r.relation==='project_entity'));
 const error={packet:{subject:'国别'},entries:[{question:{id:'test-question',stem:'test',answer:'A',tag:'actual-error-fixture'},selected:'B',correct:'A'}]};
 await db.prepare("INSERT INTO archive_records(id,owner_id,kind,school_id,title,payload,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?)").bind('graph-error','A','error-set','pku','Actual error',JSON.stringify(error),stamp,stamp).run();
  const remainingResource=catalog.body.nodes.find(n=>n.id!==resource.id);assert.ok(remainingResource);const rid2=JSON.parse(remainingResource.id.slice(remainingResource.id.indexOf(':')+1))[0];
 await db.prepare("INSERT INTO archive_records(id,owner_id,kind,school_id,title,payload,created_at,updated_at,revision) VALUES(?,?,?,?,?,?,?,?,?)").bind('graph-packet','A','packet','pku','Private training packet',JSON.stringify({kind:'written',blocks:[{questions:[{sourceId:'private-import:exam-graph-fixture:g1:q1'}]}]}),stamp,stamp,1).run();
 await db.prepare("INSERT INTO archive_records(id,owner_id,kind,school_id,title,payload,created_at,updated_at,revision) VALUES(?,?,?,?,?,?,?,?,?)").bind('graph-oral','A','oral-attempt','pku','Private oral attempt',JSON.stringify({literatureWorkId:rid2,packetId:'graph-packet',answer:'PRIVATE ANSWER MUST NOT LEAK'}),stamp,stamp,2).run();
 await db.prepare("INSERT INTO archive_records(id,owner_id,kind,school_id,title,payload,created_at,updated_at,revision) VALUES(?,?,?,?,?,?,?,?,?)").bind('graph-review','A','review-attempt','pku','Private review attempt',JSON.stringify({parentId:'graph-error',answers:{}}),stamp,stamp,1).run();
 const planDay=new Date(Date.now()+8*3600000).toISOString().slice(0,10);
 const plan={date:planDay,budgetMinutes:60,tasks:[
  {id:'note-task',kind:'note-review',sourceId:'same',title:'Private note review task',status:'done',minutes:15,evidence:{id:'graph-oral',kind:'oral-attempt'}},
  {id:'oral-task',kind:'target-training',sourceId:'graph-oral',title:'Private oral practice task',status:'partial',minutes:20}
 ],extra:[]};
 await db.prepare("INSERT INTO study_day_plans(user_id,day,version,payload,updated_at) VALUES(?,?,?,?,?)").bind('A',planDay,'plan-v1',JSON.stringify(plan),stamp).run(); await db.prepare("INSERT INTO private_exam_imports(id,owner_id,sha256,filename,mime,size,object_key,source,source_url,rights,payload,revision,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)").bind('exam-graph-fixture','A','a'.repeat(64),'private-paper.pdf','application/pdf',123,'private-exam/fixture','School paper 2026','https://example.test/paper','private-use',JSON.stringify({approved:true,groups:[{questions:[{},{}]}]}),2,stamp,stamp).run();
 await db.prepare("INSERT INTO question_bank(id,owner_id,subject,section,difficulty,source,review_status,payload,revision,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)").bind('ai-graph-fixture','A','英语','reading','进阶','ai','approved',JSON.stringify({title:'Private reading question set',questions:[{},{}]}),1,stamp,stamp).run();
 const researchRun={title:'Private deep research task',question:'PRIVATE RESEARCH QUESTION',projectId:'own-project',selection:[null,{kind:'private',id:42},{kind:'other',id:'second'},{kind:'private',id:'same',version:'a'.repeat(64)}],analysis:null};
 await db.prepare("INSERT INTO private_research_runs(user_id,id,version,payload,updated_at) VALUES(?,?,?,?,?)").bind('A','research-graph-fixture','run-v1',JSON.stringify(researchRun),stamp).run();
 const literaturePacket={subject:'文学口试',blocks:[{text:'',questions:[{id:'lit-q1',sourceId:'lit-q1',stem:'文学问题一',answer:'A',tag:'物哀',kind:'mc'},{id:'lit-q2',sourceId:'lit-q2',stem:'文学问题二',answer:'C',tag:'物哀',kind:'mc'}]}]};
 await db.prepare("INSERT INTO archive_records(id,owner_id,kind,school_id,title,payload,created_at,updated_at,revision) VALUES(?,?,?,?,?,?,?,?,?)").bind('graph-literature-attempt','A','written-attempt','pku','Literature weakness fixture',JSON.stringify({packet:literaturePacket,answers:{'lit-q1':'B','lit-q2':'B'}}),stamp,stamp,1).run();
 const unified=await call('A');assert.equal(unified.status,200,JSON.stringify(unified.body));
 const weaknesses=await call('A',{kind:'weakness'}),literatureWeakness=weaknesses.body.nodes.find(n=>n.title==='文学口试 · 物哀');
 assert.ok(literatureWeakness,'missing evidence-qualified literature weakness');
 const literatureFocus=await call('A',{focus:literatureWeakness.id});
 assert.ok(literatureFocus.body.focus.edges.some(e=>e.relation==='training_research_recommendation'&&e.to==='resource:'+JSON.stringify(['genji'])),'missing explicit training-to-literature graph edge');
 const [tasks,training,imports,questionSets,research]=await Promise.all([
  call('A',{kind:'study_task'}),call('A',{kind:'training'}),call('A',{kind:'exam_source'}),
  call('A',{kind:'question_set'}),call('A',{kind:'research_run'})
 ]);
 for(const [kind,result] of [['study_task',tasks],['training',training],['exam_source',imports],['question_set',questionSets],['research_run',research]])assert.ok(result.body.nodes.length>0,'missing '+kind);
 const noteTask=tasks.body.nodes.find(n=>n.title==='Private note review task');
 const oral=training.body.nodes.find(n=>n.id==='training:["graph-oral"]');
 const packet=training.body.nodes.find(n=>n.id==='training:["graph-packet"]');
 const review=training.body.nodes.find(n=>n.id==='training:["graph-review"]');
 const researchTask=research.body.nodes.find(n=>n.id==='research_run:["research-graph-fixture"]');
 assert.ok(noteTask&&oral&&packet&&review&&researchTask);
 const [taskFocus,oralFocus,packetFocus,reviewFocus,researchFocus]=await Promise.all([
  call('A',{focus:noteTask.id}),call('A',{focus:oral.id}),call('A',{focus:packet.id}),
  call('A',{focus:review.id}),call('A',{focus:researchTask.id})
 ]);
 assert.ok(taskFocus.body.focus.edges.some(e=>e.relation==='task_source'&&e.to==='note:["same"]'));
 assert.ok(taskFocus.body.focus.edges.some(e=>e.relation==='task_evidence'&&e.to==='training:["graph-oral"]'));
 assert.ok(oralFocus.body.focus.edges.some(e=>e.relation==='training_resource'&&e.to==='resource:'+JSON.stringify([rid2])));
 assert.ok(oralFocus.body.focus.edges.some(e=>e.relation==='training_packet'&&e.to==='training:["graph-packet"]'));
 assert.ok(packetFocus.body.focus.edges.some(e=>e.relation==='training_import'&&e.to==='exam_source:["exam-graph-fixture"]'));
 assert.ok(reviewFocus.body.focus.edges.some(e=>e.relation==='review_parent'&&e.to==='training:["graph-error"]'));
 assert.ok(researchFocus.body.focus.edges.some(e=>e.relation==='research_project'&&e.to==='project:["own-project"]'));
 assert.ok(researchFocus.body.focus.edges.some(e=>e.relation==='research_note'&&e.to==='note:["same"]'));
 assert.ok(!JSON.stringify([unified.body,tasks.body,training.body,imports.body,questionSets.body,research.body,taskFocus.body,oralFocus.body,packetFocus.body,reviewFocus.body,researchFocus.body]).includes('PRIVATE ANSWER MUST NOT LEAK'));
 assert.ok(!JSON.stringify([unified.body,tasks.body,training.body,imports.body,questionSets.body,research.body]).includes('PRIVATE RESEARCH QUESTION'));
 assert.equal((await call('B',{kind:'training'})).body.nodes.length,0);

 const projects=await call('A',{kind:'project'});assert.equal(projects.body.total,1);assert.equal((await call('B',{kind:'project'})).body.total,0);const pf=(await call('A',{focus:projects.body.nodes[0].id})).body.focus;assert.equal(pf.edges.filter(e=>e.relation==='project_note').length,1);

 assert.ok(!pf.edges.some(e=>e.relation==='project_note'&&e.to==='note:["second"]'));
 assert.ok(!researchFocus.body.focus.edges.some(e=>e.relation==='research_note'&&e.to==='note:["second"]'));
 const wrong=await call('A',{kind:'weakness'});assert.equal(wrong.body.total,2);assert.ok(wrong.body.nodes.some(n=>/actual-error-fixture/.test(n.title)));assert.ok(wrong.body.nodes.some(n=>n.title==='文学口试 · 物哀'));assert.equal((await call('B',{kind:'weakness'})).body.total,0);
 const s=a.body.suggestions.find(x=>x.reason.includes('fixture_unique_tag'));assert.ok(s);const v=a.body.version;
 assert.equal((await call('A',{}, {version:v,action:'concept-create',title:'x'},{Origin:'https://other.invalid'})).status,403);
 const cr=await call('A',{}, {version:v,action:'concept-create',title:'<script>Concept</script>',description:'fixture'});assert.equal(cr.status,200,JSON.stringify(cr.body));let version=cr.body.version;
 assert.equal((await call('A',{}, {version:v,action:'concept-create',title:'stale'})).status,409);
 assert.equal((await call('B',{kind:'concept'})).body.total,0);
 const c=(await call('A',{kind:'concept'})).body.nodes[0];
 assert.equal(c.title,'<script>Concept</script>');
 assert.equal((await call('B',{}, {version:null,action:'link-create',from:other.body.nodes[0].id,to:c.id,relation:'related_to'})).status,404);
 const reject=await call('A',{}, {version,action:'suggestion-dismiss',id:s.id});assert.equal(reject.status,200,JSON.stringify(reject.body));version=reject.body.version;
 assert.ok((await call('A')).body.dismissed.some(x=>x.id===s.id));
 const restore=await call('A',{}, {version,action:'suggestion-restore',id:s.id});assert.equal(restore.status,200);version=restore.body.version;
 const confirm=await call('A',{}, {version,action:'suggestion-confirm',id:s.id});assert.equal(confirm.status,200,JSON.stringify(confirm.body));version=confirm.body.version;
 const focus=(await call('A',{focus:s.from})).body.focus;assert.ok(focus.edges.some(e=>e.manual&&e.relation==='related_to'));
 const args={version,action:'link-create',from:c.id,to:a.body.nodes[0].id,relation:'cites',note:'page 12'};
 const race=await Promise.all([call('A',{},args),call('A',{},args)]);assert.deepEqual(race.map(r=>r.status).sort(),[200,409]);version=race.find(r=>r.status===200).body.version;
 const link=(await call('A',{focus:c.id})).body.focus.edges.find(e=>e.manual);assert.equal(link.note,'page 12');
 await db.prepare("UPDATE entries SET folder='archived' WHERE user_id='A' AND id='same'").run();
 const gone=await call('A',{focus:a.body.nodes.find(n=>n.title==='Own A').id});assert.equal(gone.status,404);
 const current=await call('A',{kind:'note'});assert.equal(current.body.total,1);assert.ok(current.body.inactive.length>=1);
 assert.equal((await call('A',{}, {version,action:'link-delete',id:current.body.inactive[0].id})).status,200);
 const human=async(user,query="",body)=>{const r=await mf.dispatchFetch("https://study.test/api/humanities"+query,{method:body?"POST":"GET",headers:{"oai-authenticated-user-id":user},body:body?JSON.stringify(body):undefined});return {status:r.status,body:await r.json()};};
 const saveText=async(user,id,title,language,body,translator="")=>{const r=await human(user,"",{action:"save",id,revision:0,metadata:{title,author:"Fixture Author",translator,source:"Fixture source",tags:"fixture_dh_tag",language,format:"paste"},body});assert.equal(r.status,200,JSON.stringify(r.body));return {id,revision:1};};
 const original=await saveText("dh-A","dh-source","Original fixture","zh","月光照亮庭院。\nPRIVATE_DH_BODY");
 const translated=await saveText("dh-A","dh-target","Translated fixture","en","Moonlight lights the garden.","Fixture Translator");
 await saveText("dh-B","dh-other","Other account source","zh","独立文本");
 const dhReview=await human("dh-A","",{...original,action:"literaryReview",items:[
  {id:"confirmed",kind:"imagery",name:"月光",category:"自然",explanation:"个人分析",keywords:["月光"],evidence:[{passage:"p1",quote:"月光"}],links:[],status:"confirmed",note:""},
  {id:"candidate",kind:"theme",name:"DO_NOT_PROMOTE_CANDIDATE",category:"",explanation:"尚未确认",keywords:[],evidence:[{passage:"p1",quote:"庭院"}],links:[],status:"candidate",note:""}
 ]});assert.equal(dhReview.status,200,JSON.stringify(dhReview.body));
 const comparison=await human("dh-A","",{...original,action:"comparisonSave",mode:"cross-language",workTitle:"Moon comparison fixture",documents:[original,translated],alignments:[{sourcePassage:"p1",firstPassage:"p1"},{sourcePassage:"p2",firstPassage:null}],keywordMappings:[{left:"月光",right:"Moonlight",note:"本人对应"}],note:"PRIVATE_DH_NOTE"});
 assert.equal(comparison.status,200,JSON.stringify(comparison.body));
 const graphKey=(kind,...parts)=>kind+":"+JSON.stringify(parts);
 const dh=await call("dh-A",{kind:"dh_text"});assert.equal(dh.status,200,JSON.stringify(dh.body));assert.equal(dh.body.total,2);
 assert.ok(!JSON.stringify(dh.body).includes("PRIVATE_DH_BODY"));
 const focusReview=(await call("dh-A",{focus:graphKey("dh_finding",dhReview.body.run,"confirmed")})).body.focus;
 assert.match(focusReview.node.href,/passage=p1$/);assert.ok(focusReview.edges.some(e=>e.relation==="dh_source"));
 assert.equal((await call("dh-A",{focus:graphKey("dh_finding",dhReview.body.run,"candidate")})).status,404);
 const focusReport=(await call("dh-A",{focus:graphKey("dh_analysis",comparison.body.run)})).body.focus;
 assert.equal(focusReport.edges.filter(e=>e.relation==="dh_source").length,2);
 assert.ok(focusReport.edges.some(e=>e.relation==="dh_correspondence"));
 assert.ok(!JSON.stringify(focusReport).includes("PRIVATE_DH_NOTE"));
 assert.equal((await call("dh-B",{focus:focusReport.node.id})).status,404);
 const translatedGraph=(await call("dh-A",{focus:graphKey("dh_text",translated.id,"1")})).body.focus;
 assert.ok(translatedGraph.edges.some(e=>e.relation==="dh_translated_by"));
 const archive=await human("dh-A","?archive=1");assert.equal(archive.status,200);assert.ok(archive.body.reports.some(r=>r.id===comparison.body.run));assert.ok(!JSON.stringify(archive.body).includes("PRIVATE_DH_BODY"));
 const dhProject={id:"dh-project",title:"DH fixture project",links:[]};await db.prepare("INSERT INTO research_projects(id,owner_id,payload,status,revision,updated_at) VALUES(?,?,?,?,?,?)").bind(dhProject.id,"dh-A",JSON.stringify(dhProject),"active",1,stamp).run();
 const attached=await call("dh-A",{}, {version:dh.body.version,action:"link-create",from:graphKey("project",dhProject.id),to:focusReport.node.id,relation:"related_to",note:"本人研究成果"});
 assert.equal(attached.status,200,JSON.stringify(attached.body));
 assert.ok((await call("dh-A",{focus:graphKey("project",dhProject.id)})).body.focus.edges.some(e=>e.manual&&(e.to===focusReport.node.id||e.from===focusReport.node.id)));
 assert.equal((await human("dh-A","",{...translated,action:"delete",revision:0})).status,409);
 assert.equal((await human("dh-A","?run="+comparison.body.run)).status,200);
 assert.equal((await human("dh-A","",{...translated,action:"delete"})).status,200);
 assert.equal((await human("dh-A","?run="+comparison.body.run)).status,404);
 assert.equal((await call("dh-A",{focus:focusReport.node.id})).status,404);
 assert.equal((await human("dh-A","?run="+dhReview.body.run)).status,200);
 console.log("PASS digital humanities graph: private version references, confirmed-only nodes, manual mapping, project link, deleted translation cleanup and archive");
 console.log('PASS: private knowledge graph API, account isolation, real sources, XSS-safe JSON, suggestion decisions, atomic concurrent links, source archival and deletion.');
}finally{await mf.dispose();}
