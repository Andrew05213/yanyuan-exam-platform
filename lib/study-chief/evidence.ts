import {storage} from "../../db/store";
import {readerHref} from "../../app/literature/atlas/identity";
import {AccessError} from "../user-access";

type Row = {
  id:string; version:string; at:string; title:string; category:string;
  subject:string|null; subtype:string|null; due:string|null;
};
export const evidenceSources=["training","notes","reading","calendar","plans","review","projects"] as const;
type Source=typeof evidenceSources[number];
const sourceTables:Record<Source,{sql:string;href:(r:Row)=>string;provenance:string}>={
  training:{
    sql:`SELECT id,CAST(revision AS TEXT) AS version,updated_at AS at,title,kind AS category,
      COALESCE(json_extract(payload,'$.packet.subject'),json_extract(payload,'$.language'),json_extract(payload,'$.item.language')) AS subject,
      COALESCE(json_extract(payload,'$.item.type'),json_extract(payload,'$.kind')) AS subtype,NULL AS due
      FROM archive_records WHERE owner_id=? AND kind IN ('written-attempt','oral-attempt','essay','error-set','review-attempt')`,
    href:r=>({essay:"/#essay/","error-set":"/#mistake/"}[r.category]||"/#attempt/")+encodeURIComponent(r.id),
    provenance:"saved-training",
  },
  notes:{
    sql:`SELECT id,CAST(revision AS TEXT) AS version,updated_at AS at,title, 'note' AS category,
      discipline AS subject,status AS subtype,review_on AS due FROM entries WHERE user_id=? AND folder='active'`,
    href:r=>"/reading-notes#note/"+encodeURIComponent(r.id),
    provenance:"user-record",
  },
  reading:{
    sql:`SELECT work_id AS id,CAST(revision AS TEXT) AS version,'' AS at,work_id AS title,
      'reading-position' AS category,NULL AS subject,NULL AS subtype,NULL AS due FROM literature_reading_desks WHERE user_id=?`,
    href:r=>readerHref(r.id),
    provenance:"saved-position",
  },
  calendar:{
    sql:`SELECT 'admissions' AS id,version,updated_at AS at,'择校与考试安排' AS title,
      'admissions-plan' AS category,NULL AS subject,NULL AS subtype,NULL AS due FROM admissions_plans WHERE user_id=?`,
    href:()=>"/#admissions",
    provenance:"user-plan",
  },
  plans:{
    sql:`SELECT day AS id,version,updated_at AS at,day AS title,'day-plan' AS category,
      NULL AS subject,NULL AS subtype,day AS due FROM study_day_plans WHERE user_id=?`,
    href:()=>"/#today",
    provenance:"user-plan",
  },
  review:{
    sql:`SELECT day||':'||task_id AS id,occurred_at AS version,occurred_at AS at,'复习结果' AS title,
      kind AS category,NULL AS subject,outcome AS subtype,due FROM study_review_events WHERE user_id=?`,
    href:()=>"/#today",
    provenance:"self-reported-review",
  },
  projects:{
    sql:`SELECT id,CAST(revision AS TEXT) AS version,updated_at AS at,json_extract(payload,'$.title') AS title,
      'research-project' AS category,'研究' AS subject,status AS subtype,NULL AS due FROM research_projects
      WHERE owner_id=? AND status IN ('active','archived')`,
    href:()=>"/#projects",
    provenance:"user-record",
  },
};
const safeDate=(value:string)=>/^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/.test(value)&&Number.isFinite(Date.parse(value));
const safeId=(value:string)=>/^[A-Za-z0-9_:-]{1,140}$/.test(value);
export function evidenceInput(params:URLSearchParams){
  const source=params.get("source")??"training",size=params.get("limit")??"30";
  const beforeAt=params.get("beforeAt"),beforeId=params.get("beforeId");
  if(!evidenceSources.includes(source as Source)||!/^\d{1,2}$/.test(size)||Number(size)<1||Number(size)>60||
    (beforeAt===null)!==(beforeId===null)||(beforeAt!==null&&beforeAt!==''&&!safeDate(beforeAt))||
    (beforeId!==null&&!safeId(beforeId)))throw new AccessError("学习证据查询参数不正确。",400);
  return {source:source as Source,limit:Number(size),beforeAt,beforeId};
}
export async function studyEvidence(db:ReturnType<typeof storage>,owner:string,query:ReturnType<typeof evidenceInput>){
  const {source,limit,beforeAt,beforeId}=query,descriptor=sourceTables[source];
  const window=beforeAt===null?"":"WHERE (at,id)<(?,?)";
  const args=beforeAt===null?[owner,limit+1]:[owner,beforeAt,beforeId,limit+1];
  const rows=await db.prepare(`SELECT * FROM (${descriptor.sql}) ${window} ORDER BY at DESC,id DESC LIMIT ?`).bind(...args).all<Row>();
  const page=rows.results.slice(0,limit),last=page.at(-1);
  const bounded=(value:unknown,max:number)=>typeof value==="string"?value.slice(0,max):null;
  return {
    schema:1,source,availableSources:evidenceSources,
    items:page.filter(r=>safeId(r.id)).map(r=>({
      id:source+":"+r.id,sourceId:r.id,version:r.version,changedAt:r.at||null,
      title:bounded(r.title,200),category:r.category,subject:bounded(r.subject,40),subtype:bounded(r.subtype,80),due:r.due,
      provenance:descriptor.provenance,href:descriptor.href(r),
    })),
    next:rows.results.length>limit&&last?{beforeAt:last.at,beforeId:last.id}:null,
  };
}
