import {storage} from "../../db/store";
import {mergeMaterials,type MaterialRow} from "../../app/literature/materials";
import {domainEntity,relations,withEvidence} from "../../app/literature/atlas/network";
import {entityHref,identityForMaterial,readerHref} from "../../app/literature/atlas/identity";
import {AccessError,principal} from "../user-access";
import {readLibrary} from "../references/store";
import {projectsUsingSource} from '../research-projects/source-links';
import type {Pointer} from '../research-projects/model';
import {membershipScope,scopeArgs} from "../research-projects/visibility";

export const kinds=["work","entity","document","note","reference","project","attempt"] as const;
type Kind=typeof kinds[number];
export type Target={kind:Kind;id:string;revision:number};
type Db=ReturnType<typeof storage>;
type User=ReturnType<typeof principal>;
export type Link={title:string;href:string;detail?:string};
const locate=(key:string,id:string,hash:string)=>"/?"+new URLSearchParams({[key]:id})+"#"+hash;
const noteHref=(id:string)=>"/reading-notes#note/"+encodeURIComponent(id);
const documentHref=(id:string,revision:number)=>"/humanities?"+new URLSearchParams({id,revision:String(revision)});
export function parseTarget(input:{kind?:unknown;id?:unknown;revision?:unknown}):Target{
 const {kind,id}=input,revision=Number(input.revision??0);
 if(typeof kind!=="string"||!kinds.includes(kind as Kind)||typeof id!=="string"||!id.trim()||id.length>200||/[\x00-\x1F]/.test(id)||!Number.isSafeInteger(revision)||revision<0||revision>100000000||kind!=="document"&&revision!==0||kind==="document"&&revision===0)throw new AccessError("请选择有效的工作记录。",400);
 return {kind:kind as Kind,id,revision};
}
type Base={title:string;href:string;updatedAt?:string;domainId?:string;materialId?:string;tags?:string[];notes?:string[];projects?:string[];sources?:Target[]};
const attemptKinds="'oral-attempt','written-attempt','review-attempt','essay'";

export function resolver(db:Db,user:User){
 let catalog:Promise<ReturnType<typeof mergeMaterials>>|undefined;
 let library:ReturnType<typeof readLibrary>|undefined;
 return async function resolve(target:Target):Promise<Base|null>{
  const {kind,id,revision}=target;
  if(kind==="work"){
   const owned=catalog??=db.prepare("SELECT id,data,deleted FROM materials WHERE user_id=? ORDER BY updated_at,id").bind(user.id).all<MaterialRow>().then(row=>mergeMaterials(row.results));
   const work=(await owned).find(item=>item.id===id);
   return work?{title:work.title,href:readerHref(id),domainId:identityForMaterial(id)?.id,materialId:id}:null;
  }
  if(kind==="entity"){
   const entity=domainEntity(id);
   return entity?{title:entity.name,href:entityHref(id),domainId:id,materialId:entity.workId}:null;
  }
  if(kind==="document"){
   const row=await db.prepare("SELECT metadata,created_at AS updatedAt FROM dh_text_versions WHERE user_id=? AND text_id=? AND revision=?").bind(user.id,id,revision).first<{metadata:string;updatedAt:string}>();
   if(!row)return null;
   const meta=JSON.parse(row.metadata);
   return {title:meta.title,href:documentHref(id,revision),updatedAt:row.updatedAt,domainId:meta.domainEntity};
  }
  if(kind==="note"){
   const row=await db.prepare("SELECT title,work_id AS materialId,updated_at AS updatedAt FROM entries WHERE user_id=? AND id=? AND folder='active'").bind(user.id,id).first<{title:string;materialId?:string;updatedAt:string}>();
   return row?{...row,href:noteHref(id),domainId:row.materialId?identityForMaterial(row.materialId)?.id:undefined}:null;
  }
  if(kind==="reference"){
   const item=(await (library??=readLibrary(db,user.id))).state.items.find(item=>item.id===id);
   return item?{title:item.title,href:locate("openReference",id,"references"),notes:item.noteIds,projects:item.projectIds,updatedAt:item.updatedAt}:null;
  }
  if(kind==="project"){
   const row=await db.prepare("SELECT p.owner_id AS owner,p.payload,p.updated_at AS updatedAt FROM research_projects p WHERE p.id=? AND ("+membershipScope+")").bind(id,...scopeArgs(user.id)).first<{owner:string;payload:string;updatedAt:string}>();
   if(!row)return null;
   const p=JSON.parse(row.payload);
   if(row.owner!==user.id&&p.members.every((m:{userId:string;state:string})=>m.userId!==user.id||m.state!=="active"))return null;
   const notes=p.links.filter((n:{ownerId:string})=>n.ownerId===user.id).map((n:{noteId:string})=>n.noteId);
   const sources:Target[]=p.workbench?.materials?.flatMap((s:{kind:string;id:string;revision?:number})=>{
    if(s.kind==="text")return [{kind:"document",id:s.id,revision:s.revision??0}];
    if(["note","reference","entity"].includes(s.kind))return [{kind:s.kind,id:s.id,revision:0}];
    return [];
   })??[];
   return {title:p.title,href:locate("openProject",id,"projects"),updatedAt:row.updatedAt,notes,...(row.owner===user.id?{sources}: {})};
  }
  const row=await db.prepare("SELECT title,kind,updated_at AS updatedAt,json_extract(CASE WHEN json_valid(payload) THEN payload END,'$.literatureWorkId') AS materialId FROM archive_records WHERE id=? AND (owner_id=? OR (owner_id IS NULL AND ?=1)) AND kind IN ("+attemptKinds+")").bind(id,user.id,user.legacyOwner?1:0).first<{title:string;kind:string;updatedAt:string;materialId?:string}>();
  return row?{...row,href:"/#"+(row.kind==="essay"?"essay":"attempt")+"/"+encodeURIComponent(id),domainId:row.materialId?identityForMaterial(row.materialId)?.id:undefined}:null;
 };
}

export async function related(db:Db,user:User,target:Target,base:Base,resolve:ReturnType<typeof resolver>){
 const groups:{label:string;links:Link[]}[]=[];
 const add=(label:string,links:Link[])=>{if(links.length)groups.push({label,links:[...new Map(links.map(x=>[x.href,x])).values()].slice(0,6)});};
 const domain=base.domainId?domainEntity(base.domainId):undefined;
 const material=base.materialId;
 if(material&&target.kind!=="work")add("作品与版本",[{title:"原文与译本研习",href:readerHref(material)}]);
 if(target.kind==="work")add("作品与版本",[{title:"打开原文与译本",href:readerHref(target.id)}]);
 if(domain){
  const adjacent=relations.filter(r=>r.from===domain.id||r.to===domain.id).map(withEvidence);
  const authors=adjacent.filter(r=>r.type==="创作"||r.type==="目录署名").map(r=>r.from===domain.id?r.right:r.left);
  add(domain.kind==="作家"?"作品":"作家",authors.map(e=>({title:e.name,href:e.workId?readerHref(e.workId):entityHref(e.id)})));
  const authorIds=domain.kind==="作家"?[domain.id]:authors.filter(e=>e.kind==="作家").map(e=>e.id);
  add("文学地图地点",relations.filter(r=>authorIds.includes(r.from)&&r.to.startsWith("place:")).map(withEvidence).map(r=>({title:r.right.name,href:"/literature?"+new URLSearchParams({place:r.to.slice(6)})+"#atlas",detail:r.citation.title})));
  add("参考资料",adjacent.flatMap(r=>{
   try{const url=new URL(r.citation.url);if(url.protocol==="https:"||url.protocol==="http:")return [{title:r.citation.title,href:url.href,detail:r.citation.locator}];}catch{}
   return [];
  }));
  if(target.kind!=="entity")add("文学知识关系",[{title:domain.name,href:entityHref(domain.id)}]);
 }
 const pointer:Pointer|null=target.kind==="document"?{kind:"text",id:target.id,revision:target.revision}:
  target.kind==="note"||target.kind==="reference"?{kind:target.kind,id:target.id}:null;
 async function linkedProjects(){
  const [direct,entities]=await Promise.all([
   pointer?projectsUsingSource(db,user.id,pointer):[],
   domain?projectsUsingSource(db,user.id,{kind:"entity",id:domain.id}):[],
  ]);
  const projectIds=Array.from(new Set([...(base.projects??[]),...direct,...entities]));
  return db.prepare("SELECT p.id,json_extract(p.payload,'$.title') AS title FROM research_projects p WHERE p.owner_id=? AND p.status IN ('active','archived') AND (p.id IN (SELECT value FROM json_each(?)) OR EXISTS(SELECT 1 FROM json_each(p.payload,'$.links') l JOIN entries n ON n.user_id=p.owner_id AND n.id=json_extract(l.value,'$.noteId') AND n.folder='active' WHERE (?<>'' AND n.work_id=?) OR n.id=?)) ORDER BY p.updated_at DESC,p.id LIMIT 6")
   .bind(user.id,JSON.stringify(projectIds),material??"",material??"",target.kind==="note"?target.id:"").all<{id:string;title:string}>();
 }
 const [notes,analyses,projects]=await Promise.all([
  db.prepare("SELECT id,title FROM entries WHERE user_id=? AND folder='active' AND id<>? AND ((?<>'' AND work_id=?) OR id IN (SELECT value FROM json_each(?))) ORDER BY updated_at DESC,id LIMIT 6").bind(user.id,target.kind==="note"?target.id:"",material??"",material??"",JSON.stringify(base.notes??[])).all<{id:string;title:string}>(),
  db.prepare("SELECT a.id,a.kind,json_extract(v.metadata,'$.title') AS title FROM dh_analyses a JOIN dh_text_versions v ON a.user_id=v.user_id AND a.text_id=v.text_id AND a.revision=v.revision WHERE a.user_id=? AND a.kind IN ('statistics','literary-review','comparison') AND ((?<>'' AND json_extract(v.metadata,'$.domainEntity')=?) OR (a.text_id=? AND a.revision=?)) ORDER BY a.created_at DESC,a.id LIMIT 6").bind(user.id,domain?.id??"",domain?.id??"",target.kind==="document"?target.id:"",target.revision).all<{id:string;title:string;kind:string}>(),
  linkedProjects(),
 ]);
 add("阅读笔记",notes.results.map(n=>({title:n.title,href:noteHref(n.id)})));
 add("文本分析",analyses.results.map(a=>({title:a.title,href:"/humanities?"+new URLSearchParams({run:a.id}),detail:a.kind==="statistics"?"词频与关键词":a.kind==="comparison"?"跨语言比较":"个人解读"})));
 add("研究项目",projects.results.map(p=>({title:p.title,href:locate("openProject",p.id,"projects")})));
 if(target.kind==="reference"){
  const item=(await readLibrary(db,user.id)).state.items.find(ref=>ref.id===target.id);
  if(item?.url){
   try{const url=new URL(item.url);if(url.protocol==="https:"||url.protocol==="http:")add("原始文献",[{title:"核对文献来源",href:url.href}]);}catch{}
  }
 }
 if(base.sources?.length)add("项目已关联资料",(await Promise.all(base.sources.slice(0,6).map(resolve))).filter((x):x is Base=>!!x));
 if(target.kind==="attempt")add("继续训练",[{title:"学习报告与知识点资料",href:"/#report"},{title:"错题复习",href:"/#mistakes"},{title:"每日任务",href:"/#today"}]);
 return groups;
}

export async function recentEdits(db:Db,user:User){
 const n=await db.prepare("SELECT id,updated_at AS seenAt,'note' AS kind,0 AS revision FROM entries WHERE user_id=? AND folder='active' ORDER BY updated_at DESC,id LIMIT 8").bind(user.id).all<Target&{seenAt:string}>();
 const a=await db.prepare("SELECT id,updated_at AS seenAt,'attempt' AS kind,0 AS revision FROM archive_records WHERE (owner_id=? OR (owner_id IS NULL AND ?=1)) AND kind IN ("+attemptKinds+") ORDER BY updated_at DESC,id LIMIT 8").bind(user.id,user.legacyOwner?1:0).all<Target&{seenAt:string}>();
 return [...n.results,...a.results];
}
