import {storage} from "../../db/store";
import {AccessError} from "../user-access";
import {day,shift,type DayPlan} from "../study-planning/workspace";
import {defaults,preferences} from "../study-planning/preferences";
import {studyDiagnostics,diagnosticOptions} from "./diagnostics";

const horizons={daily:1,weekly:7,sprint:14,school:7,review:7} as const;
type Mode=keyof typeof horizons;
type DB=ReturnType<typeof storage>;
const weekday=(date:string)=>(new Date(date+"T00:00:00Z").getUTCDay()+6)%7;
const keyFor=async(subject:string,tag:string)=>{
  const hash=new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(JSON.stringify([subject,tag]))));
  return [...hash.slice(0,12)].map(n=>n.toString(16).padStart(2,"0")).join("");
};
const denied=(message:string)=>new AccessError(message,400);
export function planningOptions(params:URLSearchParams,now=Date.now()){
  const today=new Date(now+8*3600000).toISOString().slice(0,10);
  const mode=params.get("mode")??"weekly";
  const start=day(params.get("start")??today);
  const lock=params.getAll("lock"),reject=params.getAll("reject");
  if(!Object.hasOwn(horizons,mode)||start<today||start>shift(today,30)||
    lock.length>12||reject.length>12||[...lock,...reject].some(id=>!/^[a-f0-9]{24}$/.test(id))||
    lock.some(id=>reject.includes(id)))throw denied("计划日期、模式或锁定任务不正确。");
  return {mode:mode as Mode,start,lock:new Set(lock),reject:new Set(reject),diagnostics:diagnosticOptions(params)};
}

export async function proposeStudyPlan(db:DB,owner:string,options:ReturnType<typeof planningOptions>,now=Date.now()){
  const {mode,start}=options;
  const days=Array.from({length:horizons[mode]},(_,i)=>shift(start,i));
  const [diagnosis,saved,schedule,reviews,calendar]=await Promise.all([
    studyDiagnostics(db,owner,options.diagnostics,now),
    db.prepare("SELECT payload FROM study_plan_preferences WHERE user_id=?").bind(owner).first<{payload:string}>(),
    db.prepare("SELECT day,payload FROM study_day_plans WHERE user_id=? AND day BETWEEN ? AND ?")
      .bind(owner,days[0],days[days.length-1]).all<{day:string;payload:string}>(),
    db.prepare(`SELECT id,title,review_on AS due FROM entries
      WHERE user_id=? AND folder='active' AND length(trim(content))>0 AND review_on<>'' AND review_on<=?
      ORDER BY review_on,id LIMIT 25`).bind(owner,days[days.length-1]).all<{id:string;title:string;due:string}>(),
    db.prepare("SELECT payload FROM admissions_plans WHERE user_id=?").bind(owner).first<{payload:string}>(),
  ]);
  const pref=saved?preferences(JSON.parse(saved.payload)):defaults();
  const existing=new Map(schedule.results.map(row=>[row.day,JSON.parse(row.payload) as DayPlan]));
  const schoolPlan=calendar?JSON.parse(calendar.payload):null;
  const priorities=mode==="school"?diagnosis.priorities.filter(item=>item.firstChoice&&item.factors.find(f=>f.key==="coverage")?.value===1):diagnosis.priorities;
  const allowedPriority=pref.allowedKinds.includes("error-review");
  const allowedNotes=pref.allowedKinds.includes("note-review")&&mode!=="school";
  const candidates=await Promise.all([
    ...(allowedPriority?priorities.map(async(item,index)=>({
      id:await keyFor(item.subject,item.tag),title:(item.subject+" · 复习 "+item.tag).slice(0,200),
      minutes:item.minutes,rank:index+30,due:null,href:item.evidence[0]?.href??"/#report",reason:"基于已保存错题证据",
    })):[]),
    ...(allowedNotes?reviews.results.map(async item=>({
      id:await keyFor("note",item.id),title:("复习笔记 · "+item.title).slice(0,200),minutes:15,rank:0,
      due:day(item.due),href:"/reading-notes#note/"+encodeURIComponent(item.id),reason:"笔记已设置复习日期",
    })):[]),
  ]);
  const selected=candidates.filter(item=>!options.reject.has(item.id)).sort((a,b)=>
    Number(options.lock.has(b.id))-Number(options.lock.has(a.id))||a.rank-b.rank);
  const used=new Set<string>();
  const scheduledTitles=new Set([...existing.values()].flatMap(plan=>plan.tasks.map(task=>task.title)));
  const plan=days.map(date=>{
    const current=existing.get(date),budgetMinutes=current?.budgetMinutes??pref.budgets[weekday(date)];
    const recordedMinutes=current?.tasks.reduce((sum,task)=>sum+task.minutes+task.breakBefore,0)??0;
    const reserved=current?recordedMinutes:Math.min(budgetMinutes,pref.routines.filter(r=>r.days.includes(weekday(date))).reduce((sum,r)=>sum+r.minutes+(sum?5:0),0));
    let available=Math.max(0,budgetMinutes-reserved),hasTask=reserved>0;
    const tasks=[];
    for(const task of selected){
      if(used.has(task.id)||scheduledTitles.has(task.title)||task.due&&task.due>date)continue;
      const breakBefore=hasTask?5:0;
      if(task.minutes+breakBefore>available)continue;
      tasks.push({...task,breakBefore,locked:options.lock.has(task.id)});
      used.add(task.id);available-=task.minutes+breakBefore;hasTask=true;
    }
    return {date,budgetMinutes,reservedMinutes:reserved,freeMinutes:available,tasks};
  });
  return {
    mode,start,school:mode==="school"?schoolPlan?.preferredSchool??null:null,provenance:"rule-based",status:"preview",
    days:plan,
    deferred:selected.filter(item=>!used.has(item.id)&&!scheduledTitles.has(item.title)).map(item=>({id:item.id,title:item.title,reason:"可用时间或复习日期不匹配"})),
    unavailableLocks:[...options.lock].filter(id=>!selected.some(item=>item.id===id)),
  };
}
