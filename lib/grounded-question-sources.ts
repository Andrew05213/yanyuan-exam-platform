import {isRecord,isList} from "./value-guards.ts";
import {trainingSource} from "./humanities/training-source";
import {storage} from "../db/store";
import {requireCommunity} from "./community-access";
import {publicationVisible,publicationViewer} from "./research-community";
import {scope,sourceSelection,digest,type ResearchSource,type ResearchScope} from "./research-assistant-contract";
import {groundParagraphs,type GroundSource,type QuestionEvidence} from "./grounded-question-contract";
import {AccessError} from "./user-access";
type ReviewedSource=GroundSource & {notice?:string};
type GroundRef=ResearchSource|{kind:"text"|"report";id:string;version:string};
export function groundSelection(value:unknown){
 try{
  if(!isRecord(value))throw Error("材料选择无效。");
  const s=scope(value.scope);
  const raw=value.sources;
  if(!isList(raw)||raw.length<1||raw.length>4)throw Error("请选择一至四份来源。");
  const sources:GroundRef[]=raw.map(item=>{
   if(!isRecord(item)||(item.kind!=="text"&&item.kind!=="report"))return sourceSelection([item],s)[0];
   if(s!=="private"||typeof item.id!=="string"||!/^[-A-Za-z0-9_]{1,100}$/.test(item.id)||typeof item.version!=="string"||item.version.length>80||
    !(item.kind==="text"?/^[1-9]\d{0,8}$/.test(item.version):Number.isFinite(Date.parse(item.version))))throw Error("来源版本无效。");
   return {kind:item.kind,id:item.id,version:item.version};
  });
  if(new Set(sources.map(item=>item.kind+":"+item.id)).size!==sources.length)throw Error("来源不能重复。");
  if(sources.some(x=>x.kind==="reference"))throw Error("书目元数据不是原文，请先保存可合法使用的材料摘录。");
  return {scope:s,sources};
 }catch(e){throw new AccessError(e instanceof Error?e.message:"材料选择无效。",400);}
}
export async function loadGroundSources(request:Request,uid:string,selection:{scope:ResearchScope;sources:GroundRef[]}){
 const access=selection.scope==="public"?await requireCommunity(request,uid):null;
 const db=storage(),result:ReviewedSource[]=[];
 for(const item of selection.sources){
  if(item.kind==="reference")throw new AccessError("书目不是全文。",400);
  type Row={title:string;content:string;version:string;language:string|null;notice?:string};
  const row=item.kind==="text"||item.kind==="report"?await trainingSource(uid,item.kind,item.id,item.version):item.kind==="private"?await db.prepare("SELECT title,content,updated_at AS version,coalesce(source_language,language) AS language FROM entries WHERE user_id=? AND id=? AND folder='active'").bind(uid,item.id).first<Row>():await db.prepare("SELECT p.title,p.content,cast(p.revision AS text) AS version,coalesce(p.source_language,p.language) AS language FROM research_publications p WHERE p.id=? AND "+publicationVisible("p")).bind(item.id,...publicationViewer(uid)).first<Row>();
  if(!row)throw new AccessError("材料不存在、已撤回或不可访问。",404);
  if(row.version!==item.version)throw new AccessError("材料版本已变化，请重新检索和预览。",409);
  const data=groundParagraphs(row.content);
  if(!data.paragraphs.length)throw new AccessError("材料没有可用正文。",400);
  result.push({key:"S"+(result.length+1),kind:item.kind,id:item.id,title:row.title.slice(0,240),version:row.version,language:(row.language||"").slice(0,100),...(row.notice?{notice:row.notice}:{}),...data});
 }
 if(access){const current=await requireCommunity(request,uid);if(current.role!==access.role||current.member?.revision!==access.member?.revision)throw new AccessError("社区权限已变化。",409);}
 return result;
}
export const modelGroundSources=(sources:ReviewedSource[])=>sources.map(
 ({key,title,version,language,paragraphs,truncated})=>({key,title,version,language,paragraphs,truncated})
);
export async function verifySavedGroundEvidence(request:Request,uid:string,evidence:QuestionEvidence[]){
 const cached=new Map<string,GroundSource>();
 for(const e of evidence){
  const key=e.kind+":"+e.id+":"+e.version;
  let source=cached.get(key);
  if(!source){source=(await loadGroundSources(request,uid,{scope:e.kind==="publication"?"public":"private",sources:[{kind:e.kind,id:e.id,version:e.version}]}))[0];cached.set(key,source);}
  if(!source.paragraphs.find(p=>p.number===e.paragraph)?.text.includes(e.quote))throw new AccessError("材料依据已变化，请重新生成。",409);
 }
}
export const groundFingerprint=digest;
