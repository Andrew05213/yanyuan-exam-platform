import {withReportCatalog} from '../../../lib/research-projects/report-store';
import {storage} from "../../../db/store";
import {AccessError,fail,principal,privateHeaders} from "../../../lib/user-access";
import {readLibrary} from "../../../lib/references/store";
import {entityHref,readerHref} from "../../literature/atlas/identity";
import {domainEntity} from "../../literature/atlas/network";
import {mergeMaterials,type MaterialRow} from "../../literature/materials";

export const dynamic="force-dynamic";
const groups=["files","references","works","notes","analyses","reports","training"] as const;
type Category=typeof groups[number];
type Item={id:string;title:string;detail:string;href:string};
type Row={id:string;title:string|null;detail:string|null;kind:string;parent:string|null};
const url=(path:string,params:Record<string,string>,hash="")=>path+"?"+new URLSearchParams(params)+hash;
const page=24;
const queries={
 files:`SELECT id,filename AS title,mime AS detail,CASE WHEN object_key LIKE 'humanities/%' THEN 'original' ELSE 'attachment' END AS kind,NULL AS parent,created_at AS stamp FROM attachments WHERE owner_id=?
 UNION ALL SELECT id,filename,mime,'exam',NULL,created_at FROM private_exam_imports WHERE owner_id=?
 UNION ALL SELECT id,'口试录音 · '||substr(created_at,1,10),mime,'audio',NULL,created_at FROM oral_audio WHERE owner_id=?
 UNION ALL SELECT id,filename,mime,'material-file',material_id,created_at FROM material_files WHERE owner_id=?`,
 notes:`SELECT id,title,COALESCE(tags,'') AS detail,'note' AS kind,work_id AS parent,updated_at AS stamp FROM entries WHERE user_id=? AND folder='active'`,
 analyses:`SELECT a.id,json_extract(t.metadata,'$.title') AS title,a.kind AS detail,'analysis' AS kind,NULL AS parent,a.created_at AS stamp
 FROM dh_analyses a JOIN dh_text_versions t ON t.user_id=a.user_id AND t.text_id=a.text_id AND t.revision=a.revision WHERE a.user_id=?`,
 reports:(catalog:string)=>`SELECT r.report_id AS id,r.title,json_extract(p.payload,'$.title') AS detail,'report' AS kind,p.id AS parent,r.saved_at AS stamp
 FROM ${catalog} r JOIN research_projects p ON p.id=r.project_id AND p.owner_id=r.owner_id WHERE r.owner_id=?`,
 training:`SELECT id,title,school_id AS detail,'packet' AS kind,NULL AS parent,updated_at AS stamp FROM archive_records WHERE owner_id=? AND kind='packet'
 UNION ALL SELECT id,json_extract(payload,'$.title'),subject||' · '||difficulty,'question',NULL,updated_at FROM question_bank WHERE owner_id=?
 UNION ALL SELECT id,title,subject,'material',NULL,updated_at FROM community_materials WHERE owner_id=? AND active=1`,
} as const;
function href(row:Row){
 switch(row.kind){
  case "original":return url("/api/humanities",{original:row.id});
  case "attachment":return url("/api/attachments",{id:row.id});
  case "exam":return url("/",{openImport:row.id},"#exam-imports");
  case "audio":return url("/api/oral-audio",{id:row.id});
  case "material-file":return url("/api/material-files",{id:row.id});
  case "note":return "/reading-notes#note/"+encodeURIComponent(row.id);
  case "analysis":return url("/humanities",{run:row.id});
  case "report":return url("/",{openProject:row.parent??"",openReport:row.id},"#projects");
  case "packet":return "/#packet/"+encodeURIComponent(row.id);
  case "material":return "/#material/"+encodeURIComponent(row.id);
  default:return url("/",{bankItem:row.id},"#studio");
 }
}

export async function GET(request:Request){try{
 const owner=principal(request).id,db=storage(),p=new URL(request.url).searchParams;
 const category=(p.get("category")||"files") as Category,q=(p.get("q")||"").trim(),offset=Number(p.get("offset")||0);
 if(!groups.includes(category)||q.length>120||q.includes("\0")||!Number.isSafeInteger(offset)||offset<0||offset>10000)throw new AccessError("请检查资料类别、关键词或页码。",400);
 let items:Item[];
 if(category==="references"||category==="works"){
  if(category==="references"){
   const {state}=await readLibrary(db,owner);
   items=state.items.map(r=>({id:r.id,title:r.title,detail:r.authors.join(" · "),href:url("/",{openReference:r.id},"#references")}));
  }else{
   const [library,linked]=await Promise.all([
    db.prepare("SELECT id,data,deleted FROM materials WHERE user_id=? ORDER BY updated_at,id").bind(owner).all<MaterialRow>(),
    db.prepare(`SELECT work_id AS id,'reader' AS kind FROM literature_reading_desks WHERE user_id=?
     UNION SELECT work_id,'reader' FROM entries WHERE user_id=? AND folder='active' AND work_id IS NOT NULL
     UNION SELECT json_extract(metadata,'$.domainEntity'),'entity' FROM dh_text_versions WHERE user_id=? AND json_extract(metadata,'$.domainEntity') IS NOT NULL
     UNION SELECT j.value,'entity' FROM research_projects p,json_each(p.payload,'$.workbench.entities') j WHERE p.owner_id=?`).bind(owner,owner,owner,owner).all<{id:string;kind:string}>(),
   ]);
   const works=new Map(mergeMaterials(library.results).map(work=>[work.id,work]));
   const owned=new Set(library.results.filter(row=>!row.deleted).map(row=>row.id));
   const cards=new Map<string,Item>();
   for(const row of [...linked.results,...Array.from(owned,id=>({id,kind:"reader"}))]){
    const entity=row.kind==="entity"?domainEntity(row.id):null;
    const material=works.get(entity?.workId??row.id);
    if(material)cards.set(material.id,{id:material.id,title:material.title,detail:material.author,href:readerHref(material.id)});
    else if(entity)cards.set(entity.id,{id:entity.id,title:entity.name,detail:entity.kind,href:entityHref(entity.id)});
   }
   items=[...cards.values()];
  }
  const norm=(v:string)=>v.normalize("NFKC").toLowerCase();
  items=items.filter(item=>norm(item.title+" "+item.detail).includes(norm(q))).sort((a,b)=>a.title.localeCompare(b.title,"zh-CN")||a.id.localeCompare(b.id)).slice(offset,offset+page+1);
 }else{
  const args=Array(category==="files"?4:category==="training"?3:1).fill(owner);
  const search=(query:string)=>db.prepare("SELECT id,title,detail,kind,parent FROM ("+query+") WHERE instr(lower(COALESCE(title,'')||' '||COALESCE(detail,'')),lower(?))>0 OR ?='' ORDER BY stamp DESC,kind,id LIMIT ? OFFSET ?").bind(...args,q,q,page+1,offset).all<Row>();
  const rows=category==='reports'?await withReportCatalog(catalog=>search(queries.reports(catalog))):await search(queries[category]);
  items=rows.results.map(row=>({id:row.id,title:row.title||"未命名资料",detail:row.detail||"",href:href(row)}));
 }
 return Response.json({items:items.slice(0,page),next:items.length>page&&offset+page<=10000?offset+page:null},{headers:privateHeaders});
}catch(error){return fail(error,"资料库暂不可用，请稍后重试。");}}
