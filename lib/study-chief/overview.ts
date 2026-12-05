import {loadTraining} from "./training";
import {storage} from "../../db/store";
import {admissionsSchools} from "../admissions/policies";
import {buildLearningReport} from "../learning-report";
import {stats,type DayPlan} from "../study-planning/workspace";
import {evidenceInput,studyEvidence} from "./evidence";

type DB=ReturnType<typeof storage>;
const dateValue=(value:unknown)=>typeof value==="string"&&/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(value)
  ?Date.parse(value+"+08:00"):NaN;

export async function studyOverview(db:DB,owner:string,now=Date.now()){
  const day=new Date(now+8*3600000).toISOString().slice(0,10);
  const [training,planRow,admissions,activities,runs,due,usage]=await Promise.all([
    loadTraining(db,owner),
    db.prepare("SELECT payload FROM study_day_plans WHERE user_id=? AND day=?").bind(owner,day).first<{payload:string}>(),
    db.prepare("SELECT payload FROM admissions_plans WHERE user_id=?").bind(owner).first<{payload:string}>(),
    studyEvidence(db,owner,evidenceInput(new URLSearchParams({source:"training",limit:"5"}))),
    db.prepare(`SELECT kind,status,started_at AS startedAt,ended_at AS endedAt,
      CASE WHEN kind='chief' THEN json_extract(result,'$.report') END AS review,
      CASE WHEN kind='chief' THEN json_extract(result,'$.kind') END AS phase FROM workspace_task_runs WHERE owner_id=? ORDER BY started_at DESC,id DESC LIMIT 3`)
      .bind(owner).all<{kind:string;status:string;startedAt:string;endedAt:string|null;review:string|null;phase:string|null}>(),
    db.prepare("SELECT count(*) AS count FROM entries WHERE user_id=? AND folder='active' AND review_on<>'' AND review_on<=?")
      .bind(owner,day).first<{count:number}>(),
    db.prepare(`SELECT currency,COUNT(*) AS calls,COUNT(*)-COUNT(estimated_cost_micros) AS unpriced,
      SUM(input_tokens) AS inputTokens,SUM(output_tokens) AS outputTokens,
      CAST(SUM(CAST(estimated_cost_micros AS INTEGER)) AS TEXT) AS micros
      FROM ai_usage_events WHERE user_id=? AND created_at>=? AND created_at<? GROUP BY currency`)
      .bind(owner,new Date(day+"T00:00:00+08:00").toISOString(),
        new Date(Date.parse(day+"T00:00:00+08:00")+86400000).toISOString())
      .all<{currency:string;calls:number;unpriced:number;inputTokens:number|null;outputTokens:number|null;micros:string|null}>(),

  ]);
  const report=buildLearningReport(training.records);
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
    dueNotes:due?.count??0,exams,focus,training:activities.items,runs:runs.results,usage:usage.results,
    observed:{first:report.objective.first,repeat:report.objective.repeat,
      records:training.records.length,truncated:training.truncated},
  };
}
