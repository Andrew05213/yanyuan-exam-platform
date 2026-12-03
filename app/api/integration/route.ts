import {storage} from "../../../db/store";
import {fail,principal,privateHeaders} from "../../../lib/user-access";
import {buildLearningReport} from "../../../lib/learning-report";
import {studyReferences} from "../../../lib/study-references";
import {readLibrary} from "../../../lib/references/store";

export const dynamic="force-dynamic";
const safe=(value:unknown):value is string=>typeof value==="string"&&/^[A-Za-z0-9_-]{1,100}$/.test(value);
const labels:Record<string,string>={packet:"训练卷","oral-attempt":"口试作答","written-attempt":"笔试作答","review-attempt":"错题复习",essay:"作文与翻译","error-set":"错题档案"};
const recordHref=(kind:string,id:string)=>"/"+({packet:"#packet/",essay:"#essay/","error-set":"#mistake/"}[kind]||"#attempt/")+encodeURIComponent(id);

export async function GET(request:Request){
 try{
  const {id:owner}=principal(request),db=storage();
  const [noteCount,notes,textCount,texts,projectCount,projects,reportCount,reports,trainingCount,trainingRows,planCount,graph,learningRows,analysisCount,library]=await Promise.all([
   db.prepare("SELECT count(*) AS count FROM entries WHERE user_id=? AND folder='active'").bind(owner).first<{count:number}>(),
   db.prepare("SELECT id,title,updated_at AS version,work_id AS workId,coalesce(source_language,language) AS language FROM entries WHERE user_id=? AND folder='active' ORDER BY updated_at DESC,id LIMIT 9").bind(owner).all<{id:string;title:string;version:string;workId:string|null;language:string|null}>(),
   db.prepare("SELECT count(*) AS count FROM dh_text_versions v JOIN dh_content c ON c.user_id=v.user_id AND c.digest=v.digest WHERE v.user_id=? AND v.revision=(SELECT MAX(x.revision) FROM dh_text_versions x WHERE x.user_id=v.user_id AND x.text_id=v.text_id)").bind(owner).first<{count:number}>(),
   db.prepare("SELECT v.text_id AS id,v.revision,json_extract(v.metadata,'$.title') AS title,json_extract(v.metadata,'$.language') AS language,json_extract(v.metadata,'$.author') AS author,v.created_at AS updatedAt FROM dh_text_versions v JOIN dh_content c ON c.user_id=v.user_id AND c.digest=v.digest WHERE v.user_id=? AND v.revision=(SELECT MAX(x.revision) FROM dh_text_versions x WHERE x.user_id=v.user_id AND x.text_id=v.text_id) ORDER BY v.created_at DESC,v.text_id LIMIT 9").bind(owner).all<{id:string;revision:number;title:string|null;language:string|null;author:string|null;updatedAt:string}>(),
   db.prepare("SELECT count(*) AS count FROM research_projects WHERE owner_id=? AND status IN ('active','archived')").bind(owner).first<{count:number}>(),
   db.prepare("SELECT id,status,revision,updated_at AS updatedAt,json_extract(payload,'$.title') AS title FROM research_projects WHERE owner_id=? AND status IN ('active','archived') ORDER BY updated_at DESC,id LIMIT 8").bind(owner).all<{id:string;status:string;revision:number;updatedAt:string;title:string|null}>(),
   db.prepare("SELECT count(*) AS count FROM research_projects p,json_each(p.payload,'$.workbench.reports') r WHERE p.owner_id=? AND p.status IN ('active','archived')").bind(owner).first<{count:number}>(),
   db.prepare("SELECT p.id AS projectId,json_extract(r.value,'$.id') AS id,json_extract(r.value,'$.at') AS version,json_extract(r.value,'$.report.title') AS title FROM research_projects p,json_each(p.payload,'$.workbench.reports') r WHERE p.owner_id=? AND p.status IN ('active','archived') ORDER BY version DESC,id LIMIT 9").bind(owner).all<{projectId:string;id:string;version:string;title:string|null}>(),
   db.prepare("SELECT count(*) AS count FROM archive_records WHERE owner_id=? AND kind IN ('packet','oral-attempt','written-attempt','review-attempt','essay','error-set')").bind(owner).first<{count:number}>(),
   db.prepare("SELECT id,kind,title,revision,updated_at AS updatedAt,school_id AS schoolId FROM archive_records WHERE owner_id=? AND kind IN ('packet','oral-attempt','written-attempt','review-attempt','essay','error-set') ORDER BY updated_at DESC,id LIMIT 8").bind(owner).all<{id:string;kind:string;title:string;revision:number;updatedAt:string;schoolId:string}>(),
   db.prepare("SELECT count(*) AS count FROM study_day_plans WHERE user_id=?").bind(owner).first<{count:number}>(),
   db.prepare("SELECT updated_at AS updatedAt FROM private_knowledge_graphs WHERE user_id=?").bind(owner).first<{updatedAt:string}>(),
   db.prepare("SELECT id,length(cast(payload AS blob)) AS size FROM archive_records WHERE owner_id=? AND kind IN ('error-set','written-attempt','review-attempt','oral-attempt','essay') ORDER BY updated_at DESC,id LIMIT 2001").bind(owner).all<{id:string;size:number}>(),
   db.prepare("SELECT count(*) AS count FROM dh_analyses WHERE user_id=?").bind(owner).first<{count:number}>(),
   readLibrary(db,owner),
  ]);
  let bytes=0;const ids:string[]=[];
  for(const record of learningRows.results.slice(0,2000)){if(bytes+record.size>8_000_000)break;bytes+=record.size;ids.push(record.id);}
  const records:{id:string;kind:string;updatedAt:string;createdAt:string;payload:any}[]=[];
  for(let offset=0;offset<ids.length;offset+=50){
   const batch=await db.prepare("SELECT id,kind,updated_at AS updatedAt,created_at AS createdAt,payload FROM archive_records WHERE owner_id=? AND id IN (SELECT value FROM json_each(?)) AND kind IN ('error-set','written-attempt','review-attempt','oral-attempt','essay')").bind(owner,JSON.stringify(ids.slice(offset,offset+50))).all<{id:string;kind:string;updatedAt:string;createdAt:string;payload:string}>();
   records.push(...batch.results.map(record=>({...record,payload:JSON.parse(record.payload)})));
  }
  const learning=buildLearningReport(records),learningTruncated=learningRows.results.length>2000||ids.length<Math.min(learningRows.results.length,2000);
  const sourceNotes=notes.results.filter(note=>safe(note.id)&&typeof note.version==="string").map(note=>({...note,kind:"private" as const}));
  const sourceTexts=texts.results.filter(item=>safe(item.id)&&Number.isSafeInteger(item.revision)&&item.revision>0).map(item=>({...item,title:item.title||"未命名文本",version:String(item.revision),kind:"text" as const}));
  const sourceReports=reports.results.filter(item=>safe(item.id)&&safe(item.projectId)&&typeof item.version==="string"&&Number.isFinite(Date.parse(item.version))).map(item=>({...item,title:item.title||"未命名研究报告",kind:"report" as const}));
  return Response.json({
   summary:{notes:Number(noteCount?.count)||0,texts:Number(textCount?.count)||0,projects:Number(projectCount?.count)||0,reports:Number(reportCount?.count)||0,trainingRecords:Number(trainingCount?.count)||0,studyPlanDays:Number(planCount?.count)||0,analyses:Number(analysisCount?.count)||0,references:library.state.items.length,knowledgeGraphUpdatedAt:graph?.updatedAt??null},
   sources:{notes:sourceNotes,texts:sourceTexts,reports:sourceReports},
   recommendations:{tags:learning.tags.filter(tag=>tag.uniqueWrong>=2).slice(0,8),resources:studyReferences(learning.tags),evidence:learning.evidence,truncated:learningTruncated},
   projects:projects.results.filter(project=>safe(project.id)).map(project=>({...project,title:project.title||"未命名研究项目"})),
   recentTraining:trainingRows.results.filter(record=>safe(record.id)).map(record=>({...record,kindLabel:labels[record.kind]||"学习档案",href:recordHref(record.kind,record.id)})),
   limits:{notes:Number(noteCount?.count)>sourceNotes.length,texts:Number(textCount?.count)>sourceTexts.length,reports:Number(reportCount?.count)>sourceReports.length,projects:Number(projectCount?.count)>projects.results.length,training:Number(trainingCount?.count)>trainingRows.results.length},
  },{headers:privateHeaders});
 }catch(error){return fail(error,"两条主线联动资料暂不可用，请稍后重试。");}
}
