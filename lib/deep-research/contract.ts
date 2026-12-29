import {isRecord,isList,isSafeInteger} from "../value-guards.ts";
import {clean,task,terms,type ResearchTask,type ResearchResult,type Evidence} from "../research-assistant-contract.ts";
export type Selection={kind:"private"|"reference";id:string;version:string};
export type Decision={index:number;status:"accepted"|"revise"|"rejected";note:string};
export type Run={title:string;question:string;language:string;task:ResearchTask;plan:string;projectId:string;selection:Selection[];analysis:null|{executionId?:string;result:ResearchResult;sourceDigest:string;sources:Omit<Evidence,"text">[];model:string;host:string;at:string;reviews:Decision[]}};
export const safeId=(v:unknown):v is string=>typeof v==="string"&&/^[a-zA-Z0-9_-]{1,100}$/.test(v);

// A project with no readable links must keep an empty note filter. Falling
// back to a workspace-wide search here would enlarge the user's selection.
export function projectSources(payload:unknown,owner:string){
 const notes=new Set<string>(),relatedRefs=new Set<string>();
 if(isRecord(payload)){
  if(isList(payload.links)){
   for(const link of payload.links){
    if(isRecord(link)&&link.ownerId===owner&&safeId(link.noteId))notes.add(link.noteId);
   }
  }
  const bench=payload.workbench;
  if(isRecord(bench)){
   const collect=(items:unknown)=>{
    if(!isList(items))return;
    for(const item of items){
     if(!isRecord(item)||!isRecord(item.source))continue;
     const source=item.source;
     if(!safeId(source.id))continue;
     if(source.kind==="reference")relatedRefs.add(source.id);
     if(source.kind==="note")notes.add(source.id);
    }
   };
   collect(bench.review);
   if(isList(bench.hypotheses)){
    for(const hypothesis of bench.hypotheses)if(isRecord(hypothesis))collect(hypothesis.evidence);
   }
  }
 }
 return {ids:[...notes],relatedRefs};
}

export function selection(v:unknown):Selection[]{
 if(!isList(v)||v.length>4)throw Error("请选择最多四份材料。");
 const seen=new Set<string>();
 return v.map(x=>{
  if(!isRecord(x)||(x.kind!=="private"&&x.kind!=="reference")||!safeId(x.id)||
     Object.keys(x).some(k=>!["kind","id","version"].includes(k)))throw Error("材料格式无效。");
  const version=clean(x.version,80),key=x.kind+":"+x.id;
  if(!/^[a-f0-9]{64}$/.test(version)||seen.has(key))throw Error("材料版本无效或重复。");
  seen.add(key);
  return {kind:x.kind,id:x.id,version};
 });
}
export function draft(b:unknown):Run{
 if(!isRecord(b))throw Error("研究任务格式无效。");
 const projectId=b.projectId??"";
 if(projectId!==""&&!safeId(projectId))throw Error("项目编号无效。");
 return {title:clean(b.title,200),question:clean(b.question,1000),language:clean(b.language,80),task:task(b.task),plan:clean(b.plan??"",4000,false),projectId,selection:selection(b.selection??[]),analysis:null};
}
export function review(r:Run,b:unknown):Run{
 const analysis=r.analysis;
 if(!analysis||!isRecord(b)||!isList(b.reviews)||b.reviews.length>analysis.result.findings.length)throw Error("审核内容无效。");
 const seen=new Set<number>();
 const reviews:Decision[]=b.reviews.map(v=>{
  if(!isRecord(v)||!isSafeInteger(v.index)||v.index<0||v.index>=analysis.result.findings.length||seen.has(v.index)||
     (v.status!=="accepted"&&v.status!=="revise"&&v.status!=="rejected"))throw Error("审核内容无效。");
  seen.add(v.index);
  return {index:v.index,status:v.status,note:clean(v.note??"",1000,false)};
 });
 return {...r,analysis:{...analysis,reviews}};
}
export const keywords=terms;
