import {admissionsSchools,admissionsPolicies} from "../../../lib/admissions/policies";
import {entities,relations,withEvidence} from "../../literature/atlas/network";
import {entityHref} from "../../literature/atlas/identity";
import {storage} from "../../../db/store";
import {principal,AccessError,fail,privateHeaders} from "../../../lib/user-access";
import {mergeMaterials,type MaterialRow} from "../../literature/materials";
import {searchLiterature,metadataFor,literatureLanguages,languageName,normalizeSearch} from "../../literature/world-literature";
import {readLibrary} from "../../../lib/references/store";
import {membershipScope,scopeArgs} from "../../../lib/research-projects/visibility";
import difficulty from "../../../public/difficulty.json";
import schools from "../../../public/schools.json";

export const dynamic="force-dynamic";
const categories=["questions","bank","literature","literary-entities","digital-texts","literary-relations","admissions","notes","mistakes","archives","references","projects","imports"] as const;
type Category=typeof categories[number];
type Hit={id:string;title:string;description:string;href:string;action?:string;stems?:string[]};
type Group={category:Category;items:Hit[];next:number|null};
type Question={stem?:string;tag?:string};
type Unit={id:string;title:string;subject:string;section:string;tier:string;schoolIds?:string[];questions:Question[]};
const PAGE=15;
const cut=(v:unknown,n=200)=>typeof v==="string"?v.slice(0,n):"";
const idok=(v:unknown):v is string=>typeof v==="string"&&/^[a-zA-Z0-9_:-]{1,150}$/.test(v);
const esc=encodeURIComponent;
const matches=(q:string,...v:unknown[])=>normalizeSearch(v.filter(x=>typeof x==="string").join(" ")).includes(normalizeSearch(q));
function questionHit(unit:Unit,privateBank:boolean):Hit{return {id:unit.id,title:cut(unit.title)||"题组",description:[unit.subject,unit.section,unit.tier,privateBank?"个人 AI 题库":"站内分级题库"].filter(Boolean).join(" · "),href:"/#studio",action:"前往组卷",stems:unit.questions.slice(0,12).map(q=>cut(q.stem,400)).filter(Boolean)};}
function page(category:Category,hits:Hit[],offset:number):Group{return {category,items:hits.slice(offset,offset+PAGE),next:hits.length>offset+PAGE?offset+PAGE:null};}
function sqlPage(category:Category,items:Hit[],offset:number):Group{return {category,items:items.slice(0,PAGE),next:items.length>PAGE?offset+PAGE:null};}
type Row={id:string;title:string;kind?:string;subject?:string;schoolId?:string;description?:string;payload?:string};
export async function GET(request:Request){try{
 const user=principal(request),db=storage(),p=new URL(request.url).searchParams,q=(p.get("q")||"").trim(),category=p.get("category")||"all",subject=p.get("subject")||"",language=p.get("language")||"",school=p.get("school")||"",offset=Number(p.get("offset")||0);
 if(!q||q.length>120||q.includes("\u0000")||category!=="all"&&!categories.includes(category as Category)||!Number.isSafeInteger(offset)||offset<0||offset>10000||category==="all"&&offset!==0||subject&&!["英语","语文","数学","文学口试","日本国别"].includes(subject)||language&&!literatureLanguages.some(l=>l.id===language)||school&&!schools.schools.some(s=>s.id===school))throw new AccessError("请检查搜索词和筛选条件。",400);
 const chosen=category==="all"?categories:categories.filter(c=>c===category);
 const groups=await Promise.all(chosen.map(async(c):Promise<Group>=>{
  // Filters apply only where the corresponding metadata exists. Missing metadata never counts as a match.
  if(subject&&!["questions","bank","mistakes","archives"].includes(c)||language&&!["literature","literary-entities","digital-texts","notes","references"].includes(c)||school&&!["questions","mistakes","archives"].includes(c))return {category:c,items:[],next:null};
  if(c==="questions"){
   const items=(difficulty.items as Unit[]).filter(u=>(!subject||u.subject===subject)&&(!school||!u.schoolIds||u.schoolIds.includes(school))&&matches(q,u.title,u.subject,u.section,...u.questions.flatMap(x=>[x.stem,x.tag])));
   return page(c,items.map(u=>questionHit(u,false)),offset);
  }
  if(c==="bank"){
   const rows=(await db.prepare("SELECT id,payload,subject,section,difficulty AS description FROM question_bank b WHERE owner_id=? AND (?='' OR subject=?) AND (instr(lower(COALESCE(json_extract(payload,'$.title'),'')),lower(?))>0 OR EXISTS(SELECT 1 FROM json_each(b.payload,'$.questions') j WHERE instr(lower(COALESCE(json_extract(j.value,'$.stem'),'')),lower(?))>0 OR instr(lower(COALESCE(json_extract(j.value,'$.tag'),'')),lower(?))>0)) ORDER BY updated_at DESC,id LIMIT 16 OFFSET ?").bind(user.id,subject,subject,q,q,q,offset).all<{id:string;payload:string;subject:string;section:string;description:string}>()).results;
   return sqlPage(c,rows.map(row=>{const u=JSON.parse(row.payload) as Unit;return questionHit({...u,id:row.id,subject:row.subject,section:row.section,tier:row.description,questions:Array.isArray(u.questions)?u.questions:[]},true);}),offset);
  }
  if(c==="literary-entities"){
   return page(c,entities.filter(e=>(!language||e.language===language)&&matches(q,e.name,e.alias,e.kind,e.country)).map(e=>({id:e.id,title:e.name,description:[e.kind,e.alias].filter(Boolean).join(" · "),href:entityHref(e.id)})),offset);
  }
  if(c==="digital-texts"){
   const rows=await db.prepare("SELECT v.text_id AS id,v.revision,json_extract(v.metadata,'$.title') AS title,json_extract(v.metadata,'$.author') AS author,json_extract(v.metadata,'$.source') AS source FROM dh_text_versions v JOIN dh_content t USING(user_id,digest) WHERE v.user_id=? AND (?='' OR json_extract(v.metadata,'$.language')=?) AND instr(lower(v.metadata||' '||t.body),lower(?))>0 ORDER BY v.created_at DESC,v.text_id,v.revision DESC LIMIT 16 OFFSET ?").bind(user.id,language,language,q,offset).all<{id:string;revision:number;title:string;author:string;source:string}>();
   return sqlPage(c,rows.results.map(row=>({id:row.id,title:row.title,description:[row.author,row.source,"原文 v"+row.revision].filter(Boolean).join(" · "),href:"/humanities?"+new URLSearchParams({id:row.id,revision:String(row.revision)})})),offset);
  }
  if(c==="literary-relations"){
   const hits=relations.map(withEvidence).flatMap((r,i)=>matches(q,r.left.name,r.left.alias,r.right.name,r.right.alias,r.type,r.citation.title,r.evidence)?[{id:"relation:"+i,title:r.left.name+" · "+r.type+" · "+r.right.name,description:r.status+" · "+r.citation.title,href:entityHref(r.left.id)}]:[]);
   return page(c,hits,offset);
  }
  if(c==="admissions"){
   const hits=admissionsSchools.flatMap(s=>{
    const policy=admissionsPolicies.find(p=>p.schoolId===s.id);
    if(!matches(q,s.name,s.city,s.sourceLabel,s.referenceNote,...(policy?.eligibleLanguages??s.historicalLanguages)))return [];
    return [{id:s.id,title:s.name,description:s.referenceYear+" 年参考 · "+s.sourceLabel,href:"/?admissionSchool="+esc(s.id)+"#admissions"}];
   });
   return page(c,hits,offset);
  }
  if(c==="literature"){
   const rows=await db.prepare("SELECT id,data,deleted FROM materials WHERE user_id=? ORDER BY updated_at,id").bind(user.id).all<MaterialRow>();
   return page(c,searchLiterature(mergeMaterials(rows.results),{query:q,language}).map(w=>({id:w.id,title:w.title,description:[languageName(metadataFor(w).languageId),w.author,metadataFor(w).genre].join(" · "),href:"/literature?work="+esc(w.id)})),offset);
  }
  if(c==="notes"){
   const label=language?languageName(language):"";
   const rows=(await db.prepare("SELECT id,title,COALESCE(language,source_language,'') AS description FROM entries WHERE user_id=? AND folder='active' AND (?='' OR language IN (?,?) OR source_language IN (?,?)) AND (instr(lower(title),lower(?))>0 OR instr(lower(content),lower(?))>0 OR instr(lower(COALESCE(tags,'')),lower(?))>0 OR instr(lower(COALESCE(locator,'')),lower(?))>0) ORDER BY updated_at DESC,id LIMIT 16 OFFSET ?").bind(user.id,language,language,label,language,label,q,q,q,q,offset).all<Row>()).results;
   return sqlPage(c,rows.map(x=>({id:x.id,title:x.title,description:x.description||"私人笔记",href:"/reading-notes#note/"+esc(x.id)})),offset);
  }
  if(c==="mistakes"||c==="archives"){
   const cond=c==="mistakes"?"kind='error-set'":"kind IN ('packet','written-attempt','oral-attempt','essay','preset','review-attempt')";
   const rows=(await db.prepare("SELECT id,title,kind,school_id AS schoolId,COALESCE(json_extract(CASE WHEN json_valid(payload) THEN payload END,'$.packet.subject'),json_extract(CASE WHEN json_valid(payload) THEN payload END,'$.subject'),'') AS subject FROM archive_records a WHERE (owner_id=? OR (owner_id IS NULL AND ?=1)) AND "+cond+" AND (?='' OR school_id=?) AND (?='' OR COALESCE(json_extract(CASE WHEN json_valid(payload) THEN payload END,'$.packet.subject'),json_extract(CASE WHEN json_valid(payload) THEN payload END,'$.subject'),'')=?) AND (instr(lower(title),lower(?))>0 OR (?=1 AND EXISTS(SELECT 1 FROM json_each(CASE WHEN json_valid(a.payload) THEN a.payload END,'$.entries') j WHERE instr(lower(COALESCE(json_extract(CASE WHEN j.type='object' THEN j.value END,'$.question.stem'),'')),lower(?))>0 OR instr(lower(COALESCE(json_extract(CASE WHEN j.type='object' THEN j.value END,'$.question.tag'),'')),lower(?))>0))) ORDER BY updated_at DESC,id LIMIT 16 OFFSET ?").bind(user.id,user.legacyOwner?1:0,school,school,subject,subject,q,c==="mistakes"?1:0,q,q,offset).all<Row>()).results;
   const routes:Record<string,string>={"packet":"packet","written-attempt":"attempt","oral-attempt":"attempt","essay":"essay","preset":"preset","error-set":"mistake","review-attempt":"attempt"};
   return sqlPage(c,rows.map(x=>({id:x.id,title:x.title,description:[x.subject,schools.schools.find(s=>s.id===x.schoolId)?.short||x.schoolId,x.kind].filter(Boolean).join(" · "),href:"/#"+(routes[x.kind||""]||"saved")+"/"+esc(x.id)})),offset);
  }
  if(c==="references"){
   const {state}=await readLibrary(db,user.id),label=languageName(language);
   return page(c,state.items.filter(x=>(!language||x.language===language||x.language===label)&&matches(q,x.title,...x.authors,x.venue,x.doi,x.rawCitation,...x.tags)).map(x=>({id:x.id,title:x.title,description:[x.authors.join("、"),x.year,x.language].filter(Boolean).join(" · "),href:"/?openReference="+esc(x.id)+"#references"})),offset);
  }
  if(c==="projects"){
   // Same current visibility predicate as the project API; invited users see title only.
   const rows=(await db.prepare("SELECT p.id,json_extract(p.payload,'$.title') AS title,p.status AS description FROM research_projects p WHERE ("+membershipScope+") AND instr(lower(json_extract(p.payload,'$.title')),lower(?))>0 ORDER BY p.updated_at DESC,p.id LIMIT 16 OFFSET ?").bind(...scopeArgs(user.id),q,offset).all<Row>()).results;
   return sqlPage(c,rows.map(x=>({id:x.id,title:x.title,description:"有权查看的研究项目",href:"/?openProject="+esc(x.id)+"#projects"})),offset);
  }
  const rows=(await db.prepare("SELECT id,filename AS title,source AS description FROM private_exam_imports WHERE owner_id=? AND (instr(lower(filename),lower(?))>0 OR instr(lower(source),lower(?))>0) ORDER BY updated_at DESC,id LIMIT 16 OFFSET ?").bind(user.id,q,q,offset).all<Row>()).results;
  return sqlPage(c,rows.map(x=>({id:x.id,title:x.title,description:cut(x.description)||"私人导入试卷",href:"/?openImport="+esc(x.id)+"#exam-imports",action:"打开原始导入记录"})),offset);
 }));
 return Response.json({groups:groups.map(g=>({...g,items:g.items.filter(x=>g.category==="literary-entities"||idok(x.id)).map(x=>({...x,title:cut(x.title,200),description:cut(x.description,240)}))})),pageSize:PAGE},{headers:privateHeaders});
}catch(e){return fail(e,"全站检索暂不可用，请重试。");}}
