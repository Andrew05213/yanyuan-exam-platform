import {reviewAssociation} from "../../../lib/knowledge-graph/association-review";
import {publicDomainGraph} from "../../../lib/knowledge-graph/domain";
import {identityForMaterial} from "../../literature/atlas/identity";
import {storage} from "../../../db/store";
import {humanitiesGraph} from "../../../lib/humanities/graph-source";
import {principal,AccessError,privateHeaders,sameOrigin,readLimitedText,fail} from "../../../lib/user-access";
import {works} from "../../literature/data";
import {mergeMaterials,type MaterialRow} from "../../literature/materials";
import {readLibrary} from "../../../lib/references/store";
import {buildLearningReport} from "../../../lib/learning-report";
import {studyReferences} from "../../../lib/study-references";
import {blank,graph,pageGraph,mutate,type Input,type State} from "../../../lib/knowledge-graph/core.mjs";
export const dynamic="force-dynamic";
type Db=ReturnType<typeof storage>;
const reply=(data:unknown)=>Response.json(data,{headers:privateHeaders});
const row=(db:Db,uid:string)=>db.prepare("SELECT version,payload FROM private_knowledge_graphs WHERE user_id=?").bind(uid).first<{version:string;payload:string}>();
const safe=(v:unknown):v is string=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,100}$/.test(v);
const hash=async (s:string)=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s)))).map(x=>x.toString(16).padStart(2,"0")).join("");
async function sources(db:Db,uid:string){
 // Every private source is read through the authenticated owner id. Only metadata enters the graph;
 // answers, essay bodies, note content, audio IDs and source documents remain in their own modules.
 const [builtins,custom,notes,projects,records,trainingRows,importSourceRows,plans,extras,planDayCount,examImports,questionSets,researchRuns,library]=await Promise.all([
  db.prepare("SELECT id,data,deleted FROM materials WHERE user_id=? AND id IN (SELECT value FROM json_each(?))").bind(uid,JSON.stringify(works.map(w=>w.id))).all<MaterialRow>(),
  db.prepare("SELECT id,data,deleted FROM materials WHERE user_id=? AND deleted=0 AND id NOT IN (SELECT value FROM json_each(?)) ORDER BY id LIMIT 201").bind(uid,JSON.stringify(works.map(w=>w.id))).all<MaterialRow>(),
  db.prepare("SELECT id,title,work_id AS workId,tags,discipline,revision FROM entries WHERE user_id=? AND folder='active' ORDER BY updated_at DESC,id LIMIT 501").bind(uid).all<Input["notes"][number]>(),
  db.prepare("SELECT id,json_remove(payload,'$.workbench') AS payload,revision,json_extract(payload,'$.workbench.entities') AS entities FROM research_projects WHERE owner_id=? AND status IN ('active','archived') ORDER BY updated_at DESC,id LIMIT 201").bind(uid).all<{id:string;payload:string;revision:number;entities:string|null}>(),
  db.prepare("SELECT id,length(cast(payload AS blob)) AS size FROM archive_records WHERE owner_id=? AND kind IN ('error-set','written-attempt') ORDER BY updated_at DESC,id LIMIT 2001").bind(uid).all<{id:string;size:number}>(),
  db.prepare("SELECT id,kind,title,school_id AS schoolId,revision,updated_at AS updatedAt,json_extract(payload,'$.literatureWorkId') AS literatureWorkId,json_extract(payload,'$.packetId') AS packetId,json_extract(payload,'$.packet.id') AS nestedPacketId,json_extract(payload,'$.parentId') AS parentId FROM archive_records WHERE owner_id=? AND kind IN ('packet','oral-attempt','written-attempt','review-attempt','essay','error-set') ORDER BY updated_at DESC,id LIMIT 201").bind(uid).all<{id:string;kind:string;title:string;schoolId:string;revision:number;updatedAt:string;literatureWorkId:string|null;packetId:string|null;nestedPacketId:string|null;parentId:string|null}>(),
  db.prepare("SELECT r.id AS recordId,json_extract(q.value,'$.sourceId') AS sourceId FROM archive_records r,json_each(CASE WHEN r.kind='written-attempt' THEN json_extract(r.payload,'$.packet.blocks') ELSE json_extract(r.payload,'$.blocks') END) b,json_each(json_extract(b.value,'$.questions')) q WHERE r.owner_id=? AND r.kind IN ('packet','written-attempt') AND json_extract(q.value,'$.sourceId') LIKE 'private-import:%' ORDER BY r.updated_at DESC,r.id LIMIT 2001").bind(uid).all<{recordId:string;sourceId:string}>(),
  db.prepare("SELECT p.day,json_extract(t.value,'$.id') AS id,json_extract(t.value,'$.kind') AS kind,json_extract(t.value,'$.sourceId') AS sourceId,json_extract(t.value,'$.title') AS title,json_extract(t.value,'$.status') AS status,json_extract(t.value,'$.minutes') AS minutes,json_extract(t.value,'$.evidence.id') AS evidenceId FROM (SELECT user_id,day,payload FROM study_day_plans WHERE user_id=? ORDER BY day DESC LIMIT 120) p,json_each(p.payload,'$.tasks') t ORDER BY p.day DESC,CAST(t.key AS INTEGER) LIMIT 601").bind(uid).all<{day:string;id:string;kind:string;sourceId:string;title:string;status:string;minutes:number|null;evidenceId:string|null}>(),
  db.prepare("SELECT p.day,json_extract(t.value,'$.id') AS id,json_extract(t.value,'$.title') AS title,json_extract(t.value,'$.actualMinutes') AS minutes FROM (SELECT user_id,day,payload FROM study_day_plans WHERE user_id=? ORDER BY day DESC LIMIT 120) p,json_each(p.payload,'$.extra') t ORDER BY p.day DESC,CAST(t.key AS INTEGER) LIMIT 101").bind(uid).all<{day:string;id:string;title:string;minutes:number|null}>(),
  db.prepare("SELECT count(*) AS count FROM study_day_plans WHERE user_id=?").bind(uid).first<{count:number}>(),
  db.prepare("SELECT id,filename,source,revision,updated_at AS updatedAt,json_extract(payload,'$.approved') AS approved,COALESCE((SELECT SUM(json_array_length(json_extract(g.value,'$.questions'))) FROM json_each(private_exam_imports.payload,'$.groups') g),0) AS questionCount FROM private_exam_imports WHERE owner_id=? ORDER BY updated_at DESC,id LIMIT 31").bind(uid).all<{id:string;filename:string;source:string;revision:number;updatedAt:string;approved:number;questionCount:number}>(),
  db.prepare("SELECT id,subject,section,difficulty,review_status AS reviewStatus,revision,updated_at AS updatedAt,json_extract(payload,'$.title') AS title,COALESCE(json_array_length(json_extract(payload,'$.questions')),0) AS questionCount FROM question_bank WHERE owner_id=? ORDER BY updated_at DESC,id LIMIT 101").bind(uid).all<{id:string;subject:string;section:string;difficulty:string;reviewStatus:string;revision:number;updatedAt:string;title:string|null;questionCount:number}>(),
  db.prepare("SELECT id,version,updated_at AS updatedAt,json_extract(payload,'$.title') AS title,json_extract(payload,'$.projectId') AS projectId,json_extract(payload,'$.selection') AS selection,json_type(payload,'$.analysis') AS analysisType FROM private_research_runs WHERE user_id=? ORDER BY updated_at DESC,id LIMIT 21").bind(uid).all<{id:string;version:string;updatedAt:string;title:string;projectId:string;selection:string|null;analysisType:string|null}>(),
  readLibrary(db,uid),
 ]);
 const projectReports=(await db.prepare("SELECT p.id AS projectId,json_extract(r.value,'$.id') AS id,json_extract(r.value,'$.at') AS at,json_extract(r.value,'$.report.title') AS title FROM research_projects p,json_each(p.payload,'$.workbench.reports') r WHERE p.owner_id=? AND p.status IN ('active','archived') ORDER BY at DESC,id LIMIT 201").bind(uid).all<{projectId:string;id:string;at:string;title:string}>()).results.filter(r=>safe(r.projectId)&&safe(r.id)&&typeof r.at==="string"&&typeof r.title==="string");
 const resources=await Promise.all(mergeMaterials([...builtins.results,...custom.results.slice(0,200)]).map(async r=>({id:r.id,title:r.title,author:r.author,era:r.era,theme:r.theme,domainId:identityForMaterial(r.id)?.id,version:await hash(JSON.stringify([r.title,r.author,r.era,r.theme,r.source]))})));
 const safeNotes=notes.results.slice(0,500).filter(n=>safe(n.id));
 const inputProjects:Input["projects"]=[];
 for(const r of projects.results.slice(0,200)){
  const p=JSON.parse(r.payload);if(!safe(r.id)||typeof p.title!=="string")continue;
  const linked=r.entities?JSON.parse(r.entities):[];
  inputProjects.push({id:r.id,title:p.title,revision:r.revision,domainIds:Array.isArray(linked)?linked.filter((id:unknown)=>typeof id==="string").slice(0,30):[],noteIds:(Array.isArray(p.links)?p.links:[]).filter((l:any)=>l?.ownerId===uid&&safe(l.noteId)).map((l:any)=>l.noteId).slice(0,100)});
 }
 let bytes=0;const ids:string[]=[];for(const r of records.results.slice(0,2000)){if(bytes+r.size>8000000)break;ids.push(r.id);bytes+=r.size;}
 const rows:{id:string;kind:string;updatedAt:string;createdAt:string;payload:any}[]=[];
 for(let i=0;i<ids.length;i+=50){
  const r=await db.prepare("SELECT id,kind,updated_at AS updatedAt,created_at AS createdAt,payload FROM archive_records WHERE owner_id=? AND id IN (SELECT value FROM json_each(?)) AND kind IN ('error-set','written-attempt')").bind(uid,JSON.stringify(ids.slice(i,i+50))).all<{id:string;kind:string;updatedAt:string;createdAt:string;payload:string}>();
  rows.push(...r.results.map(v=>({...v,payload:JSON.parse(v.payload)})));
 }
 const report=buildLearningReport(rows);
 const recordNames:Record<string,string>={"packet":"训练卷","oral-attempt":"口试作答","written-attempt":"笔试作答","review-attempt":"错题复习","essay":"作文与翻译","error-set":"错题档案"};
 const recordHref=(kind:string,id:string)=>"#"+({packet:"packet/","essay":"essay/","error-set":"mistake/"}[kind]||"attempt/")+encodeURIComponent(id);
 const graphRecords:NonNullable<Input["records"]>=trainingRows.results.filter(r=>safe(r.id)&&typeof r.title==="string").slice(0,200).map(r=>({
  id:r.id,kindLabel:recordNames[r.kind]??"学习档案",title:r.title,revision:r.revision,updatedAt:r.updatedAt,schoolId:r.schoolId,
  href:recordHref(r.kind,r.id),literatureWorkId:safe(r.literatureWorkId)?r.literatureWorkId:null,
  packetId:safe(r.packetId)?r.packetId:null,nestedPacketId:safe(r.nestedPacketId)?r.nestedPacketId:null,
  parentId:safe(r.parentId)?r.parentId:null,
 }));
 const importLinks:NonNullable<Input["importLinks"]>=[];
 for(const x of importSourceRows.results){const match=typeof x.sourceId==="string"?/^private-import:([A-Za-z0-9_-]{1,100}):/.exec(x.sourceId):null;if(safe(x.recordId)&&match&&safe(match[1]))importLinks.push({recordId:x.recordId,examId:match[1]});}
 const taskKinds:Record<string,string>={"note-review":"笔记复习","error-review":"错题复习","target-training":"目标训练","project":"项目里程碑","manual":"自定义任务"};
 const taskStatuses:Record<string,string>={planned:"待完成",done:"已完成",partial:"部分完成",skipped:"已跳过"};
 const studyTasks:NonNullable<Input["studyTasks"]>=plans.results.filter(t=>safe(t.id)&&safe(t.sourceId)&&/^\d{4}-\d{2}-\d{2}$/.test(t.day)&&typeof t.title==="string").map(t=>({
  id:t.id,day:t.day,title:t.title,kind:t.kind,kindLabel:taskKinds[t.kind]??"学习任务",status:t.status,
  statusLabel:taskStatuses[t.status]??"已记录",sourceId:t.sourceId,minutes:Number.isSafeInteger(t.minutes)?t.minutes:null,
  evidenceId:safe(t.evidenceId)?t.evidenceId:null,
 }));
 for(const t of extras.results)if(safe(t.id)&&/^\d{4}-\d{2}-\d{2}$/.test(t.day)&&typeof t.title==="string")studyTasks.push({
  id:t.id,day:t.day,title:t.title,kind:"extra",kindLabel:"补充记录",status:"extra",statusLabel:"补充记录",sourceId:t.id,minutes:Number.isSafeInteger(t.minutes)?t.minutes:null,
 });
 const examSources:NonNullable<Input["examSources"]>=examImports.results.filter(x=>safe(x.id)).map(x=>({
  id:x.id,filename:x.filename,revision:x.revision,updatedAt:x.updatedAt,approved:x.approved===1,
  questionCount:Number.isSafeInteger(x.questionCount)?x.questionCount:0,source:x.source,
 }));
 const questionGroups:NonNullable<Input["questionSets"]>=questionSets.results.filter(x=>safe(x.id)).map(x=>({
  id:x.id,title:typeof x.title==="string"&&x.title.trim()?x.title:x.subject+" · "+x.section,
  revision:x.revision,updatedAt:x.updatedAt,subject:x.subject,section:x.section,difficulty:x.difficulty,
  reviewStatus:x.reviewStatus==="approved"?"已审核":"待审核",questionCount:Number.isSafeInteger(x.questionCount)?x.questionCount:0,
 }));
 const research:NonNullable<Input["researchRuns"]>=researchRuns.results.filter(x=>safe(x.id)&&typeof x.title==="string").map(x=>{
  let selection:any[]=[];try{const value=x.selection?JSON.parse(x.selection):[];if(Array.isArray(value))selection=value.filter(s=>s&&(s.kind==="private"?safe(s.id):s.kind==="reference"&&typeof s.id==="string"&&s.id.length>0&&s.id.length<=1600)).slice(0,4);}catch{}
  return {id:x.id,title:x.title,version:x.version,updatedAt:x.updatedAt,projectId:safe(x.projectId)?x.projectId:"",analysis:x.analysisType==="object",selection};
 });
 const dh=await humanitiesGraph(db,uid);
 const input:Input={humanities:dh.input,domain:await publicDomainGraph(),
  resources,notes:safeNotes,projects:inputProjects,projectReports:projectReports.slice(0,200),weaknesses:report.tags,studyReferences:studyReferences(report.tags),
  references:library.state.items.map(r=>({id:r.id,title:r.title,revision:r.revision,authors:r.authors,year:r.year,tags:r.tags,noteIds:r.noteIds,projectIds:r.projectIds})),
  records:graphRecords,studyTasks,examSources,questionSets:questionGroups,researchRuns:research,importLinks,
 };
 return {input,limits:{humanities:dh.limited,
  notes:notes.results.length>500,projects:projects.results.length>200,resources:custom.results.length>200,
  wrongRecords:records.results.length>2000||ids.length<Math.min(2000,records.results.length),wrongTags:report.tags.length>=30,
  trainingRecords:trainingRows.results.length>200,trainingImports:importSourceRows.results.length>2000,studyPlanDays:(planDayCount?.count??0)>120,studyTasks:plans.results.length>600||extras.results.length>100,
  examImports:examImports.results.length>30,questionSets:questionSets.results.length>100,researchRuns:researchRuns.results.length>20,
 }};
}
function error(e:unknown){
 if(e instanceof AccessError)return fail(e);
 const code=e instanceof Error?e.message:"";
 if(code==="invalid_input"||e instanceof SyntaxError)return fail(new AccessError("请检查图谱字段。",400));
 if(code==="not_found")return fail(new AccessError("节点或关系不可用。",404));
 if(code==="duplicate"||code==="limit")return fail(new AccessError(code==="duplicate"?"关系已存在。":"已达私人图谱容量上限。",409));
 return fail(e,"图谱暂不可用，请重试。");
}
export async function GET(request:Request){
 try{
  const {id}=principal(request),db=storage(),p=new URL(request.url).searchParams;
  const [saved,source]=await Promise.all([row(db,id),sources(db,id)]);
  const state:State=saved?JSON.parse(saved.payload):blank();
  const data=pageGraph(graph(source.input,state),{q:p.get("q")??"",kind:p.get("kind")??"",focus:p.get("focus")??"",relation:p.get("relation")??"",offset:Number(p.get("offset")??0),edgeOffset:Number(p.get("edgeOffset")??0),suggestionOffset:Number(p.get("suggestionOffset")??0)});
  return reply({...data,version:saved?.version??null,limits:source.limits});
 }catch(e){return error(e);}
}
export async function POST(request:Request){
 try{
  const {id}=principal(request);sameOrigin(request);const b=JSON.parse(await readLimitedText(request,24000)),db=storage();
  if(b?.action==="association-preview"||b?.action==="association-suggest")return reply(await reviewAssociation(principal(request),b));
  if(!b||typeof b!=="object"||(b.version!==null&&(typeof b.version!=="string"||b.version.length>64)))throw new AccessError("缺少有效版本。",400);
  const saved=await row(db,id);if((saved?.version??null)!==b.version)throw new AccessError("图谱已在其他位置修改，请重新加载。",409);
  const state:State=saved?JSON.parse(saved.payload):blank(),source=await sources(db,id);
  const next=mutate(state,graph(source.input,state),b,crypto.randomUUID(),new Date().toISOString()),payload=JSON.stringify(next);
  if(new TextEncoder().encode(payload).length>750000)throw new AccessError("图谱存储达到上限。",409);
  const version=crypto.randomUUID(),stamp=new Date().toISOString();
  const stmt=saved?db.prepare("UPDATE private_knowledge_graphs SET payload=?,version=?,updated_at=? WHERE user_id=? AND version=?").bind(payload,version,stamp,id,b.version):db.prepare("INSERT INTO private_knowledge_graphs(user_id,version,payload,updated_at) VALUES(?,?,?,?) ON CONFLICT(user_id) DO NOTHING").bind(id,version,payload,stamp);
  if(!(await stmt.run()).meta.changes)throw new AccessError("图谱已在其他位置修改，请重新加载。",409);
  return reply({ok:true,version});
 }catch(e){return error(e);}
}
