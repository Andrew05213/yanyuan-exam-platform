import {storage} from "../../db/store";
import {admissionsSchools} from "../admissions/policies";
import {buildLearningReport} from "../learning-report";
import {stats,type DayPlan} from "../study-planning/workspace";
import {evidenceInput,studyEvidence} from "./evidence";

type DB=ReturnType<typeof storage>;
type Archive={id:string;kind:string;createdAt:string;updatedAt:string;payload:string};
const dateValue=(value:unknown)=>typeof value==="string"&&/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(value)
  ?Date.parse(value+"+08:00"):NaN;

export async function studyOverview(db:DB,owner:string,now=Date.now()){
  const day=new Date(now+8*3600000).toISOString().slice(0,10);
  const [sizes,planRow,admissions,activities,runs,due]=await Promise.all([
    db.prepare(`SELECT id,length(cast(payload AS blob)) AS size FROM archive_records
      WHERE owner_id=? AND kind IN ('written-attempt','oral-attempt','essay','error-set','review-attempt')
      ORDER BY updated_at DESC,id DESC LIMIT 251`).bind(owner).all<{id:string;size:number}>(),
    db.prepare("SELECT payload FROM study_day_plans WHERE user_id=? AND day=?").bind(owner,day).first<{payload:string}>(),
    db.prepare("SELECT payload FROM admissions_plans WHERE user_id=?").bind(owner).first<{payload:string}>(),
    studyEvidence(db,owner,evidenceInput(new URLSearchParams({source:"training",limit:"5"}))),
    db.prepare("SELECT kind,status,started_at AS startedAt,ended_at AS endedAt FROM workspace_task_runs WHERE owner_id=? ORDER BY started_at DESC,id DESC LIMIT 3")
      .bind(owner).all<{kind:string;status:string;startedAt:string;endedAt:string|null}>(),
    db.prepare("SELECT count(*) AS count FROM entries WHERE user_id=? AND folder='active' AND review_on<>'' AND review_on<=?")
      .bind(owner,day).first<{count:number}>(),
  ]);
  let size=0;
  const ids:string[]=[];
  for(const row of sizes.results.slice(0,250)){
    size+=row.size;
    if(size>3_000_000)break;
    ids.push(row.id);
  }
  const records=ids.length?await db.prepare(`SELECT id,kind,created_at AS createdAt,updated_at AS updatedAt,payload FROM archive_records
    WHERE owner_id=? AND id IN (SELECT value FROM json_each(?))`).bind(owner,JSON.stringify(ids)).all<Archive>():{results:[] as Archive[]};
  const report=buildLearningReport(records.results.map(row=>({...row,payload:JSON.parse(row.payload)})));
  const plan=planRow?JSON.parse(planRow.payload) as DayPlan:null;
  const progress=plan?stats([plan]):null;
  const calendar=admissions?JSON.parse(admissions.payload):null;
  const exams=(Array.isArray(calendar?.exams)?calendar.exams:[]).flatMap((exam:{schoolId:string;start:string})=>{
    const school=admissionsSchools.find(item=>item.id===exam?.schoolId),start=dateValue(exam?.start);
    return school&&start>=now?[{school:school.name,startAt:start,date:exam.start,
      daysLeft:Math.max(0,Math.ceil((start-now)/86_400_000)),provenance:"user-entered"}]:[];
  }).sort((a:{startAt:number},b:{startAt:number})=>a.startAt-b.startAt).slice(0,3);
  const focus=report.tags.filter(item=>item.uniqueWrong>=2||item.sources.length>=2).slice(0,4).map(item=>({
    subject:item.subject,tag:item.tag,uniqueWrong:item.uniqueWrong,lastSeen:item.lastSeen,
    first:item.first,repeat:item.repeat,provenance:"rule-based",
    evidence:item.sources.slice(0,3).map(source=>({
      title:source.kind==="error-set"?"错题档案":"训练作答",
      href:(source.kind==="error-set"?"/#mistake/":"/#attempt/")+encodeURIComponent(source.id),
    })),
  }));
  return {
    day,plan:progress&&plan?{done:progress.done,total:progress.total,budgetMinutes:plan.budgetMinutes,
      actualMinutes:progress.actualMinutes}:null,
    dueNotes:due?.count??0,exams,focus,training:activities.items,runs:runs.results,
    observed:{first:report.objective.first,repeat:report.objective.repeat,
      records:records.results.length,truncated:sizes.results.length>ids.length},
  };
}
