import {verifyResearchHomeApi} from './check-research-home.mjs'
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {readFileSync,readdirSync} from "node:fs";
import path from "node:path";
const require=createRequire(import.meta.url),{Miniflare}=require(createRequire(require.resolve("wrangler")).resolve("miniflare"));
const root=path.resolve("dist/server"),modules=["index.js",...readdirSync(root,{recursive:true}).filter(f=>/\.m?js$/.test(f)&&f!=="index.js")];
const mf=new Miniflare({modules:modules.map(f=>({type:"ESModule",path:path.join(root,f)})),modulesRoot:root,compatibilityDate:"2026-05-15",compatibilityFlags:["nodejs_compat"],d1Databases:["DB"],r2Buckets:["BUCKET"]});
const stamp="2026-12-03T12:00:00.000Z";
async function call(user,path="/api/integration"){const response=await mf.dispatchFetch("https://study.test"+path,{headers:user?{"oai-authenticated-user-id":user,"oai-authenticated-user-email":user+"@qa.invalid"}:{}});return {status:response.status,body:await response.json(),cache:response.headers.get("cache-control")};}
try{
 const db=await mf.getD1Database("DB");
 for(const file of readdirSync("drizzle").filter(file=>file.endsWith(".sql")).sort())for(const sql of readFileSync("drizzle/"+file,"utf8").split("--> statement-breakpoint").map(value=>value.trim()).filter(Boolean))await db.prepare(sql).run();
 await db.prepare("INSERT INTO entries(user_id,id,title,content,status,updated_at) VALUES(?,?,?,?,?,?)").bind("A","note-a","A 私人笔记","PRIVATE_NOTE_BODY_A","在读",stamp).run();
 await db.prepare("INSERT INTO entries(user_id,id,title,content,status,updated_at) VALUES(?,?,?,?,?,?)").bind("B","note-b","B 私人笔记","PRIVATE_NOTE_BODY_B","在读",stamp).run();
 const digestA="a".repeat(64),digestB="b".repeat(64);
 await db.prepare("INSERT INTO dh_content(user_id,digest,body) VALUES(?,?,?)").bind("A",digestA,"PRIVATE_TEXT_BODY_A").run();
 await db.prepare("INSERT INTO dh_text_versions(user_id,text_id,revision,digest,metadata,created_at) VALUES(?,?,?,?,?,?)").bind("A","text-a",1,digestA,JSON.stringify({title:"A 数字人文文本",language:"ja",author:"A"}),stamp).run();
 await db.prepare("INSERT INTO dh_content(user_id,digest,body) VALUES(?,?,?)").bind("B",digestB,"PRIVATE_TEXT_BODY_B").run();
 await db.prepare("INSERT INTO dh_text_versions(user_id,text_id,revision,digest,metadata,created_at) VALUES(?,?,?,?,?,?)").bind("B","text-b",1,digestB,JSON.stringify({title:"B 数字人文文本",language:"en",author:"B"}),stamp).run();
 const projectA={id:"project-a",title:"A 研究项目",question:"A question",revision:1,workbench:{reports:[{id:"report-a",at:stamp,report:{title:"A 归档报告",sections:[{heading:"结论",paragraphs:["PRIVATE_REPORT_BODY_A"]},{heading:"参考资料",paragraphs:["Bibliography"]}]}}]}};
 const projectB={id:"project-b",title:"B 研究项目",question:"B question",revision:1,workbench:{reports:[{id:"report-b",at:stamp,report:{title:"B 归档报告",sections:[{heading:"结论",paragraphs:["PRIVATE_REPORT_BODY_B"]}]}}]}};
 await db.prepare("INSERT INTO research_projects(id,owner_id,payload,status,revision,updated_at) VALUES(?,?,?,?,?,?)").bind("project-a","A",JSON.stringify(projectA),"active",1,stamp).run();
 await db.prepare("INSERT INTO research_projects(id,owner_id,payload,status,revision,updated_at) VALUES(?,?,?,?,?,?)").bind("project-b","B",JSON.stringify(projectB),"active",1,stamp).run();
 const packet={subject:"文学口试",blocks:[{text:"",questions:[{id:"q1",sourceId:"q1",stem:"问题一",answer:"A",tag:"物哀",kind:"mc"},{id:"q2",sourceId:"q2",stem:"问题二",answer:"C",tag:"物哀",kind:"mc"}]}]};
 await db.prepare("INSERT INTO archive_records(id,owner_id,kind,school_id,title,payload,created_at,updated_at,revision) VALUES(?,?,?,?,?,?,?,?,?)").bind("attempt-a","A","written-attempt","pku","A 训练记录",JSON.stringify({packet,answers:{q1:"B",q2:"B"}}),stamp,stamp,1).run();
 await db.prepare("INSERT INTO study_day_plans(user_id,day,version,payload,updated_at) VALUES(?,?,?,?,?)").bind("A","2026-12-03","v1",JSON.stringify({date:"2026-12-03",budgetMinutes:60,tasks:[],extra:[]}),stamp).run();
 await db.prepare("INSERT INTO literature_reading_desks(user_id,work_id,revision,payload) VALUES(?,?,?,?)").bind("A","genji",2,JSON.stringify({schema:1,position:"passage-a",passages:[{id:"passage-a",original:"原文",translation:"译文"}]})).run();
 await db.prepare("INSERT INTO dh_analyses(user_id,id,text_id,revision,kind,result,created_at) VALUES(?,?,?,?,?,?,?)").bind("A","analysis-a","text-a",1,"statistics",JSON.stringify({rows:[]}),stamp).run();
 await db.prepare("INSERT INTO private_reference_libraries(user_id,version,payload,updated_at) VALUES(?,?,?,?)").bind("A","ref-v1",JSON.stringify({items:[{id:"ref-a",title:"A 学术文献",authors:["作者 A"],year:"2024",status:"reading",updatedAt:stamp}]}),stamp).run();
 await db.prepare("INSERT INTO archive_records(id,owner_id,kind,school_id,title,payload,created_at,updated_at,revision) VALUES(?,?,?,?,?,?,?,?,?)").bind("mistake-a","A","error-set","pku","A 错题档案",JSON.stringify({entries:[]}),stamp,stamp,1).run();
 assert.equal((await call(null)).status,401);
 const a=await call("A");assert.equal(a.status,200,JSON.stringify(a.body));assert.match(a.cache,/no-store/);
 assert.equal(a.body.summary.notes,1);assert.equal(a.body.summary.texts,1);assert.equal(a.body.summary.projects,1);assert.equal(a.body.summary.reports,1);assert.equal(a.body.summary.trainingRecords,2);assert.equal(a.body.summary.mistakeRecords,1);assert.equal(a.body.summary.studyPlanDays,1);assert.equal(a.body.summary.readingWorks,1);assert.equal(a.body.summary.analyses,1);assert.equal(a.body.summary.references,1);
 assert.ok(a.body.recentReading.some(x=>x.workId==="genji"&&x.revision===2&&x.passageCount===1));
 assert.ok(a.body.recentAnalyses.some(x=>x.id==="analysis-a"&&x.href.includes("run=analysis-a")));
 assert.ok(a.body.recentReferences.some(x=>x.id==="ref-a"&&x.title==="A 学术文献"));
 assert.ok(a.body.recentPlanDays.some(x=>x.day==="2026-12-03"));
 assert.ok(a.body.sources.notes.some(x=>x.id==="note-a"&&x.version===stamp));assert.ok(a.body.sources.texts.some(x=>x.id==="text-a"&&x.version==="1"));assert.ok(a.body.sources.reports.some(x=>x.id==="report-a"&&x.projectId==="project-a"&&x.version===stamp));
 assert.ok(a.body.recommendations.tags.some(x=>x.tag==="物哀"&&x.uniqueWrong===2));assert.ok(a.body.recommendations.resources.some(x=>x.tag==="物哀"&&x.materials.some(m=>m.id==="genji")));
 const serialized=JSON.stringify(a.body);for(const secret of ["PRIVATE_NOTE_BODY_A","PRIVATE_TEXT_BODY_A","PRIVATE_REPORT_BODY_A","PRIVATE_NOTE_BODY_B","PRIVATE_TEXT_BODY_B","PRIVATE_REPORT_BODY_B"])assert.ok(!serialized.includes(secret),"private body leaked: "+secret);
 assert.ok(!serialized.includes("B 私人笔记")&&!serialized.includes("B 研究项目"));
 const b=await call("B");assert.equal(b.status,200);assert.equal(b.body.summary.notes,1);assert.ok(b.body.sources.notes.some(x=>x.id==="note-b"));assert.ok(!JSON.stringify(b.body).includes("note-a"));assert.ok(!JSON.stringify(b.body).includes("project-a"));
 const handoffNote=await call("A","/api/humanities?trainKind=private&trainId=note-a&trainVersion="+encodeURIComponent(stamp));assert.equal(handoffNote.status,200,JSON.stringify(handoffNote.body));assert.equal(handoffNote.body.paragraphs[0].text,"PRIVATE_NOTE_BODY_A");
 const handoffText=await call("A","/api/humanities?trainKind=text&trainId=text-a&trainVersion=1");assert.equal(handoffText.status,200,JSON.stringify(handoffText.body));assert.equal(handoffText.body.paragraphs[0].text,"PRIVATE_TEXT_BODY_A");
 const handoffReport=await call("A","/api/humanities?trainKind=report&trainId=report-a&trainVersion="+encodeURIComponent(stamp));assert.equal(handoffReport.status,200,JSON.stringify(handoffReport.body));assert.ok(handoffReport.body.paragraphs.some(p=>p.text==="PRIVATE_REPORT_BODY_A"));
 assert.equal((await call("B","/api/humanities?trainKind=private&trainId=note-a&trainVersion="+encodeURIComponent(stamp))).status,404);assert.equal((await call("B","/api/humanities?trainKind=text&trainId=text-a&trainVersion=1")).status,404);assert.equal((await call("B","/api/humanities?trainKind=report&trainId=report-a&trainVersion="+encodeURIComponent(stamp))).status,404);
 await verifyResearchHomeApi({db,call})
 console.log("PASS: stage 6 integration API, metadata-only personal archive, three versioned source handoffs, cross-account isolation and evidence-qualified recommendations.");
}finally{await mf.dispose();}
