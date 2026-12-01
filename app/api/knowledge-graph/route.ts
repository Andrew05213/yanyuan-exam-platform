import {storage} from "../../../db/store";
import {principal,AccessError,privateHeaders,sameOrigin,readLimitedText,fail} from "../../../lib/user-access";
import {works} from "../../literature/data";
import {mergeMaterials,type MaterialRow} from "../../literature/materials";
import {readLibrary} from "../../../lib/references/store";
import {buildLearningReport} from "../../../lib/learning-report";
import {blank,graph,pageGraph,mutate,type Input,type State} from "../../../lib/knowledge-graph/core.mjs";
export const dynamic="force-dynamic";
type Db=ReturnType<typeof storage>;
const reply=(data:unknown)=>Response.json(data,{headers:privateHeaders});
const row=(db:Db,uid:string)=>db.prepare("SELECT version,payload FROM private_knowledge_graphs WHERE user_id=?").bind(uid).first<{version:string;payload:string}>();
const safe=(v:unknown):v is string=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,100}$/.test(v);
const hash=async (s:string)=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s)))).map(x=>x.toString(16).padStart(2,"0")).join("");
async function sources(db:Db,uid:string){
 // Load every override/deletion of a built-in resource so truncation never resurrects one.
 const [builtins,custom,notes,projects,records,library,archiveNodes,questionSets,imports,plans,researchRuns]=await Promise.all([
  db.prepare("SELECT id,data,deleted FROM materials WHERE user_id=? AND id IN (SELECT value FROM json_each(?))").bind(uid,JSON.stringify(works.map(w=>w.id))).all<MaterialRow>(),
  db.prepare("SELECT id,data,deleted FROM materials WHERE user_id=? AND deleted=0 AND id NOT IN (SELECT value FROM json_each(?)) ORDER BY id LIMIT 201").bind(uid,JSON.stringify(works.map(w=>w.id))).all<MaterialRow>(),
  db.prepare("SELECT id,title,work_id AS workId,tags,discipline,revision FROM entries WHERE user_id=? AND folder='active' ORDER BY updated_at DESC,id LIMIT 501").bind(uid).all<Input["notes"][number]>(),
  db.prepare("SELECT id,payload,revision FROM research_projects WHERE owner_id=? AND status='active' ORDER BY updated_at DESC,id LIMIT 201").bind(uid).all<{id:string;payload:string;revision:number}>(),
  db.prepare("SELECT id,length(cast(payload AS blob)) AS size FROM archive_records WHERE owner_id=? AND kind IN ('error-set','written-attempt') ORDER BY updated_at DESC,id LIMIT 2001").bind(uid).all<{id:string;size:number}>(),
  readLibrary(db,uid),
  db.prepare("SELECT id,kind,title,revision,school_id AS schoolId,coalesce(json_extract(payload,'$.parentId'),'') AS parentId,coalesce(json_extract(payload,'$.sourceAttemptId'),'') AS sourceAttemptId,coalesce(json_extract(payload,'$.packet.id'),json_extract(payload,'$.packetId'),'') AS packetId,coalesce(json_extract(payload,'$.literatureWorkId'),'') AS workId,coalesce(json_extract(payload,'$.parentPacketId'),'') AS parentPacketId FROM archive_records WHERE owner_id=? AND kind IN ('packet','written-attempt','oral-attempt','review-attempt','essay','error-set','preset') ORDER BY updated_at DESC,id LIMIT 501").bind(uid).all<{id:string;kind:string;title:string;revision:number;schoolId:string;parentId:string;sourceAttemptId:string;packetId:string;workId:string;parentPacketId:string}>(),
  db.prepare("SELECT id,subject,section,difficulty,review_status AS reviewStatus,revision,coalesce(json_extract(payload,'$.title'),subject||' · '||section) AS title FROM question_bank WHERE owner_id=? ORDER BY updated_at DESC,id LIMIT 301").bind(uid).all<{id:string;subject:string;section:string;difficulty:string;reviewStatus:string;revision:number;title:string}>(),
  db.prepare("SELECT id,filename,revision,coalesce(json_extract(payload,'$.approved'),0) AS approved,coalesce(json_array_length(json_extract(payload,'$.groups')),0) AS questionCount FROM private_exam_imports WHERE owner_id=? ORDER BY updated_at DESC,id LIMIT 31").bind(uid).all<{id:string;filename:string;revision:number;approved:number;questionCount:number}>(),
  db.prepare("SELECT day,version,payload FROM study_day_plans WHERE user_id=? ORDER BY day DESC LIMIT 61").bind(uid).all<{day:string;version:string;payload:string}>(),
  db.prepare("SELECT id,version,payload FROM private_research_runs WHERE user_id=? ORDER BY updated_at DESC,id LIMIT 21").bind(uid).all<{id:string;version:string;payload:string}>(),
 ]);
 const resources=await Promise.all(mergeMaterials([...builtins.results,...custom.results.slice(0,200)]).map(async r=>({id:r.id,title:r.title,author:r.author,era:r.era,theme:r.theme,version:await hash(JSON.stringify([r.title,r.author,r.era,r.theme,r.source]))})));
 const safeNotes=notes.results.slice(0,500).filter(n=>safe(n.id));
 const inputProjects:Input["projects"]=[];
 for(const r of projects.results.slice(0,200)){
  const p=JSON.parse(r.payload);if(!safe(r.id)||typeof p.title!=="string")continue;
  inputProjects.push({id:r.id,title:p.title,revision:r.revision,noteIds:(Array.isArray(p.links)?p.links:[]).filter((l:any)=>l?.ownerId===uid&&safe(l.noteId)).map((l:any)=>l.noteId).slice(0,100)});
 }
 let bytes=0;const ids:string[]=[];for(const r of records.results.slice(0,2000)){if(bytes+r.size>8000000)break;ids.push(r.id);bytes+=r.size;}
 const rows:{id:string;kind:string;updatedAt:string;createdAt:string;payload:any}[]=[];
 for(let i=0;i<ids.length;i+=50){
  const r=await db.prepare("SELECT id,kind,updated_at AS updatedAt,created_at AS createdAt,payload FROM archive_records WHERE owner_id=? AND id IN (SELECT value FROM json_each(?)) AND kind IN ('error-set','written-attempt')").bind(uid,JSON.stringify(ids.slice(i,i+50))).all<{id:string;kind:string;updatedAt:string;createdAt:string;payload:string}>();
  rows.push(...r.results.map(v=>({...v,payload:JSON.parse(v.payload)})));
 }
 const report=buildLearningReport(rows);
 const inputRecords=archiveNodes.results.slice(0,500).filter(r=>safe(r.id)&&typeof r.title==="string").map(r=>({id:r.id,kind:r.kind,title:r.title,revision:r.revision,schoolId:r.schoolId,...(safe(r.packetId)?{packetId:r.packetId}:{}),...(safe(r.sourceAttemptId)?{sourceAttemptId:r.sourceAttemptId}:{}),...(safe(r.parentId)?{parentId:r.parentId}:{}),...(safe(r.parentPacketId)?{parentPacketId:r.parentPacketId}:{}),...(safe(r.workId)?{workId:r.workId}:{})}));
 const inputQuestionSets=questionSets.results.slice(0,300).filter(r=>safe(r.id)).map(r=>({id:r.id,title:r.title,revision:r.revision,subject:r.subject,section:r.section,difficulty:r.difficulty,reviewStatus:r.reviewStatus}));
 const inputImports=imports.results.slice(0,30).filter(r=>safe(r.id)).map(r=>({id:r.id,filename:r.filename,revision:r.revision,approved:!!r.approved,questionCount:r.questionCount}));
 const inputPlans=plans.results.slice(0,60).flatMap(r=>{try{const p=JSON.parse(r.payload);return [{day:r.day,version:r.version,taskRefs:(Array.isArray(p.tasks)?p.tasks:[]).slice(0,200).map((t:any)=>({kind:typeof t.kind==="string"?t.kind:"",sourceId:safe(t.sourceId)?t.sourceId:"",evidenceId:safe(t.evidence?.id)?t.evidence.id:""}))}];}catch{return [];}});
 const inputResearchRuns=researchRuns.results.slice(0,20).flatMap(r=>{try{const p=JSON.parse(r.payload);return [{id:r.id,title:typeof p.title==="string"&&p.title.trim()?p.title:typeof p.question==="string"?p.question:"未命名研究任务",version:r.version,projectId:safe(p.projectId)?p.projectId:"",task:typeof p.task==="string"?p.task:"",selection:(Array.isArray(p.selection)?p.selection:[]).slice(0,4).filter((x:any)=>safe(x.id)&&["private","reference"].includes(x.kind)).map((x:any)=>({kind:x.kind,id:x.id}))}];}catch{return [];}});
 const input:Input={resources,notes:safeNotes,projects:inputProjects,weaknesses:report.tags,references:library.state.items.map(r=>({id:r.id,title:r.title,revision:r.revision,authors:r.authors,year:r.year,tags:r.tags,noteIds:r.noteIds,projectIds:r.projectIds})),records:inputRecords,questionSets:inputQuestionSets,imports:inputImports,plans:inputPlans,researchRuns:inputResearchRuns};
 return {input,limits:{notes:notes.results.length>500,projects:projects.results.length>200,resources:custom.results.length>200,wrongRecords:records.results.length>2000||ids.length<Math.min(2000,records.results.length),wrongTags:report.tags.length>=30,archiveRecords:archiveNodes.results.length>500,questionSets:questionSets.results.length>300,imports:imports.results.length>30,plans:plans.results.length>60,researchRuns:researchRuns.results.length>20}};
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
