import {storage} from "../../db/store";
import {admissionsPolicies} from "../admissions/policies";
import catalog from "../../public/schools.json";
import {buildLearningReport} from "../learning-report";
import {AccessError} from "../user-access";
import {loadTraining} from "./training";

const metrics=["errors","urgency","coverage","gap","reviewAge","retention","workload"] as const;
const baseline={errors:5,urgency:3,coverage:2,gap:3,reviewAge:2,retention:2,workload:2};
const subjects=["英语","语文","数学"] as const;
const millisecondsPerDay=86_400_000;
const minItems=5;
const recordLink=(kind:string,id:string)=>(kind==="error-set"?"/#mistake/":kind==="essay"?"/#essay/":"/#attempt/")+encodeURIComponent(id);

export function diagnosticOptions(params:URLSearchParams){
  const weights={...baseline};
  for(const key of metrics){
    const value=params.get(key);
    if(value===null)continue;
    if(!/^(?:[0-9]|10)$/.test(value))throw new AccessError("优先级权重须在 0 至 10 之间。",400);
    weights[key]=Number(value);
  }
  const raw=params.get("target");
  if(raw!==null&&!/^(?:[1-9][0-9]?|100)$/.test(raw))throw new AccessError("目标正确率须在 1 至 100 之间。",400);
  return {weights,target:raw===null?null:Number(raw)};
}
type Options=ReturnType<typeof diagnosticOptions>;
type Point={answered:number;correct:number};
const rate=(point:Point)=>point.answered>=minItems?Math.round(100*point.correct/point.answered):null;
type DB=ReturnType<typeof storage>;

export async function studyDiagnostics(db:DB,owner:string,options:Options,now=Date.now()){
  const date=new Date(now+8*3600000).toISOString().slice(0,10);
  const [training,calendar,dayPlan]=await Promise.all([
    loadTraining(db,owner),
    db.prepare("SELECT payload FROM admissions_plans WHERE user_id=?").bind(owner).first<{payload:string}>(),
    db.prepare("SELECT payload FROM study_day_plans WHERE user_id=? AND day=?").bind(owner,date).first<{payload:string}>(),
  ]);
  const {records,truncated}=training,report=buildLearningReport(records);
  const admissions=calendar?JSON.parse(calendar.payload):null;
  const preferred=catalog.schools.find(school=>school.id===admissions?.preferredSchool);
  const upcoming=(Array.isArray(admissions?.exams)?admissions.exams:[]).flatMap((item:{schoolId:string;start:string})=>{
    const start=typeof item?.start==="string"?Date.parse(item.start+"+08:00"):NaN;
    return Number.isFinite(start)&&start>=now?[{schoolId:item.schoolId,days:Math.ceil((start-now)/millisecondsPerDay)}]:[];
  }) as {schoolId:string;days:number}[];
  const plan=dayPlan?JSON.parse(dayPlan.payload):null;
  const remaining=plan?Math.max(0,Number(plan.budgetMinutes)-plan.tasks.reduce((sum:number,t:{minutes:number;breakBefore:number})=>sum+t.minutes+t.breakBefore,0)-(plan.tasks.length?5:0)):null;
  const dimensions=subjects.map(subject=>{
    const related=records.filter(record=>record.payload?.packet?.subject===subject);
    const written=related.filter(record=>record.kind==="written-attempt")
      .sort((a,b)=>a.createdAt.localeCompare(b.createdAt)||a.id.localeCompare(b.id));
    const single=buildLearningReport(related);
    const distinct=single.objective.first;
    const days=[7,14,21,28].reverse().map(end=>{
      const from=now-end*millisecondsPerDay,to=from+7*millisecondsPerDay;
      const eligible=written.filter(record=>{const at=Date.parse(record.createdAt);return at>=from&&at<to;});
      const objective=buildLearningReport(eligible).objective;
      return {from:new Date(from).toISOString().slice(0,10),correct:objective.correct,
        answered:objective.answered,percent:rate(objective),records:eligible.length};
    });
    return {subject,distinct,repeat:single.objective.repeat,coverage:distinct.answered>=minItems?"supported":"insufficient",
      lastTrainingAt:written.at(-1)?.createdAt??null,percent:rate(distinct),weeks:days,
      weakTags:single.tags.slice(0,5).map(t=>({tag:t.tag,uniqueWrong:t.uniqueWrong})),
      evidence:written.slice(-3).reverse().map(record=>({href:recordLink(record.kind,record.id),createdAt:record.createdAt}))};
  });
  const priorities=report.tags.filter(tag=>tag.uniqueWrong>=2||tag.sources.length>=2).map(tag=>{
    const exam=upcoming.filter(item=>catalog.schools.some(school=>school.id===item.schoolId&&school.subjects.includes(tag.subject))).sort((a,b)=>a.days-b.days)[0];
    const age=Number.isFinite(Date.parse(tag.lastSeen))?Math.max(0,Math.floor((now-Date.parse(tag.lastSeen))/millisecondsPerDay)):null;
    const first=rate(tag.first),repeat=rate(tag.repeat),target=options.target;
    const values:Record<typeof metrics[number],number|null>={
      errors:Math.min(1,tag.uniqueWrong/5),
      urgency:exam?Math.max(0,1-exam.days/30):null,
      coverage:preferred?Number(preferred.subjects.includes(tag.subject)):null,
      gap:target!==null&&first!==null?Math.max(0,target-first)/100:null,
      reviewAge:age===null?null:Math.min(1,age/14),
      retention:first!==null&&repeat!==null?Math.max(0,first-repeat)/100:null,
      workload:remaining===null?null:Math.max(-1,Math.min(0,(remaining-15)/15)),
    };
    const factors=metrics.map(key=>({key,value:values[key],weight:options.weights[key],
      contribution:values[key]===null?null:Number((values[key]*options.weights[key]).toFixed(2))}));
    return {subject:tag.subject,tag:tag.tag,uniqueWrong:tag.uniqueWrong,minutes:15,score:Number(factors.reduce((sum,item)=>sum+(item.contribution??0),0).toFixed(2)),
      factors,objectiveTarget:target,first,repeat,daysSinceError:age,daysToExam:exam?.days??null,
      firstChoice:preferred?.id??null,remainingMinutes:remaining,
      evidence:tag.sources.map(source=>({kind:source.kind,href:recordLink(source.kind,source.id)}))};
  }).sort((a,b)=>b.score-a.score||a.subject.localeCompare(b.subject)||a.tag.localeCompare(b.tag)).slice(0,12);
  const schoolRequirements=preferred?admissionsPolicies.filter(policy=>policy.schoolId===preferred.id).map(policy=>({
    school:preferred.name,year:policy.year,status:policy.year===admissions?.year?"matching-year":"historical",
    href:policy.source,requirements:policy.condition,
  })):[];
  const assessed=report.performance;
  const history=(items:typeof assessed.oral,kind:string)=>items.slice(-10).map(item=>({
    ...item,href:recordLink(kind,item.id),
  }));
  return {provenance:"rule-based",date,records:records.length,truncated,weights:options.weights,minItems,
    dimensions,priorities,schoolRequirements,assessmentHistory:{oral:history(assessed.oral,"oral-attempt"),oralAI:history(assessed.oralAI,"oral-attempt"),essay:history(assessed.essay,"essay")},
    limitations:[
      "客观正确率以本次可见数据为依据。低于五题保留计数，不给出比率。每周各自统计题次，不能视为独立能力评级。",
      "首选校科目只采用站内已收录的训练范围。考试时间来自用户录入，暂无可靠依据时权重项留空。",
      "同题后续成绩只作为复习观察。训练的因果收益、官方考试等值分和睡眠由现有证据无法确定。",
    ]};
}
