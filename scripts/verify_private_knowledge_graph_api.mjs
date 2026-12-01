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
 const project={id:'own-project',title:'Own project fixture',links:[{ownerId:'A',noteId:'same'},{ownerId:'B',noteId:'same'}]};
 await db.prepare("INSERT INTO research_projects(id,owner_id,payload,status,revision,updated_at) VALUES(?,?,?,?,?,?)").bind('own-project','A',JSON.stringify(project),'active',1,stamp).run();
 const projects=await call('A',{kind:'project'});assert.equal(projects.body.total,1);assert.equal((await call('B',{kind:'project'})).body.total,0);const pf=(await call('A',{focus:projects.body.nodes[0].id})).body.focus;assert.equal(pf.edges.filter(e=>e.relation==='project_note').length,1);
  const packet={schema:1,kind:'written',title:'Graph packet',id:'graph-packet'};
  const archiveRows=[
   ['graph-packet','packet','Graph packet',packet],
   ['graph-written','written-attempt','Graph written attempt',{packet:{...packet},answers:{1:'A'}}],
   ['graph-oral','oral-attempt','Graph oral attempt',{packetId:'graph-packet',literatureWorkId:rid,item:{title:'Oral'}}],
   ['graph-essay','essay','Graph essay',{parentPacketId:'graph-packet',originalText:'private essay text'}],
   ['graph-review','review-attempt','Graph review',{parentId:'graph-error',answers:{1:'A'}}]
  ];
  for(const [id,kind,title,payload] of archiveRows)await db.prepare("INSERT INTO archive_records(id,owner_id,kind,school_id,title,payload,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?)").bind(id,'A',kind,'pku',title,JSON.stringify(payload),stamp,stamp).run();
  const error={packet:{...packet},sourceAttemptId:'graph-written',entries:[{question:{id:'test-question',stem:'test',answer:'A',tag:'actual-error-fixture'},selected:'B',correct:'A'}]};
  await db.prepare("INSERT INTO archive_records(id,owner_id,kind,school_id,title,payload,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?)").bind('graph-error','A','error-set','pku','Actual error',JSON.stringify(error),stamp,stamp).run();
  await db.prepare("INSERT INTO question_bank(id,owner_id,subject,section,difficulty,source,review_status,payload,revision,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)").bind('graph-qset','A','英语','reading','进阶','ai','approved',JSON.stringify({title:'Saved reading unit',questions:[]}),1,stamp,stamp).run();
  await db.prepare("INSERT INTO private_exam_imports(id,owner_id,sha256,filename,mime,size,object_key,source,source_url,rights,payload,revision,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)").bind('graph-import','A','sha-graph-import','source.pdf','application/pdf',1,'private-exam/graph-import','学校模拟卷','','private-use',JSON.stringify({approved:true,groups:[{questions:[{}]}]}),1,stamp,stamp).run();
  await db.prepare("INSERT INTO study_day_plans(user_id,day,version,payload,updated_at) VALUES(?,?,?,?,?)").bind('A','2026-12-01','plan-v1',JSON.stringify({date:'2026-12-01',tasks:[{id:'task-1',kind:'error-review',sourceId:'graph-error',evidence:{id:'graph-review'}}]}),stamp).run();
  await db.prepare("INSERT INTO private_research_runs(user_id,id,version,payload,updated_at) VALUES(?,?,?,?,?)").bind('A','graph-run','run-v1',JSON.stringify({title:'Graph research run',task:'synthesis',projectId:'own-project',selection:[{kind:'private',id:'same'}]}),stamp).run();
 const wrong=await call('A',{kind:'weakness'});assert.equal(wrong.body.total,1);assert.match(wrong.body.nodes[0].title,/actual-error-fixture/);assert.equal((await call('B',{kind:'weakness'})).body.total,0);
  const all=await call('A');assert.equal(all.status,200,JSON.stringify(all.body));const kinds=new Set(all.body.nodes.map(n=>n.kind));for(const kind of ['packet','written','oral','essay','mistake','review','question_set','import','study_day','research_run'])assert.ok(kinds.has(kind),'missing graph kind '+kind);
  assert.ok(!JSON.stringify(all.body).includes('private essay text'));
  const nodeId=(kind,id)=>kind+':'+JSON.stringify([id]);
  const packetFocus=(await call('A',{focus:nodeId('packet','graph-packet')})).body.focus;assert.ok(packetFocus.edges.some(e=>e.relation==='attempt_from'));assert.ok(packetFocus.edges.some(e=>e.relation==='essay_from'));
  const mistakeFocus=(await call('A',{focus:nodeId('mistake','graph-error')})).body.focus;assert.ok(mistakeFocus.edges.some(e=>e.relation==='review_of'));
  const planFocus=(await call('A',{focus:nodeId('study_day','2026-12-01')})).body.focus;assert.ok(planFocus.edges.some(e=>e.relation==='planned_from'));assert.ok(planFocus.edges.some(e=>e.relation==='plan_evidence'));
  const runFocus=(await call('A',{focus:nodeId('research_run','graph-run')})).body.focus;assert.ok(runFocus.edges.some(e=>e.relation==='research_project'));assert.ok(runFocus.edges.some(e=>e.relation==='research_source'));
  const otherGraph=await call('B');assert.ok(!otherGraph.body.nodes.some(n=>['packet','written','oral','essay','mistake','review','question_set','import','study_day','research_run'].includes(n.kind)));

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
 console.log('PASS: private knowledge graph API, account isolation, real sources, XSS-safe JSON, suggestion decisions, atomic concurrent links, source archival and deletion.');
}finally{await mf.dispose();}
