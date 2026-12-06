import {AccessError} from "../user-access";
import {stats,shift,type DayPlan} from "../study-planning/workspace";
import {chiefSettings,settingsQuery} from "./settings";
import {planningOptions,proposeStudyPlan} from "./planning";

type RunType="morning"|"evening"|"weekly"|"watch";
const iso=(n:number)=>new Date(n).toISOString();
type Event={source:string;sourceId:string;change:string;at:string;version:string};

export async function chiefEvents(db:D1Database,user:string){
 const rows=await db.prepare(`SELECT source,source_id AS sourceId,change,happened_at AS at,version
  FROM study_chief_events WHERE user_id=? ORDER BY happened_at DESC,source,source_id LIMIT 30`).bind(user).all<Event>();
 return rows.results;
}

export async function chiefReport(db:D1Database,user:string,from:string,to:string){
 const days=await db.prepare("SELECT payload FROM study_day_plans WHERE user_id=? AND day BETWEEN ? AND ? ORDER BY day")
  .bind(user,from,to).all<{payload:string}>();
 const plans=days.results.map(row=>JSON.parse(row.payload) as DayPlan);
 const observed=stats(plans);
 const daysCount=Math.round((Date.parse(to)-Date.parse(from))/86400000)+1;
 const priorRows=await db.prepare("SELECT payload FROM study_day_plans WHERE user_id=? AND day BETWEEN ? AND ? ORDER BY day")
  .bind(user,shift(from,-daysCount),shift(from,-1)).all<{payload:string}>();
 const prior=stats(priorRows.results.map(row=>JSON.parse(row.payload) as DayPlan));
 return {from,to,savedDays:plans.length,done:observed.done,partial:observed.partial,planned:observed.planned,
  skipped:observed.skipped,actualMinutes:observed.actualMinutes,subjects:observed.subjects,
  priorWindow:{savedDays:priorRows.results.length,done:prior.done,total:prior.total,actualMinutes:prior.actualMinutes},
  unfinished:plans.flatMap(plan=>plan.tasks.filter(task=>task.status==="planned"||task.status==="partial").map(task=>({date:plan.date,title:task.title}))).slice(0,12)};
}

export async function runChiefActivity(db:D1Database,user:string,kind:RunType,slot:string,now:number){
 const stamp=iso(now),day=iso(now+28800000).slice(0,10),id=crypto.randomUUID(),settings=await chiefSettings(db,user);
 const enabled=kind==="watch"?settings.value.watch:!!settings.value[kind];
 if(!enabled)throw new AccessError("这项自动执行未启用。",409);
 const claimed=await db.prepare(`INSERT INTO workspace_task_runs(owner_id,kind,slot,id,status,started_at)
  SELECT owner_id,kind,?,?,'running',? FROM workspace_tasks
  WHERE owner_id=? AND kind='chief' AND enabled=1
   AND EXISTS(SELECT 1 FROM study_chief_settings WHERE user_id=? AND revision=?)
   AND NOT EXISTS(SELECT 1 FROM workspace_task_runs WHERE owner_id=? AND kind='chief' AND status='running')
  ON CONFLICT(owner_id,kind,slot) DO NOTHING`).bind(slot,id,stamp,user,user,settings.revision,user).run();
 if(!claimed.meta.changes)return false;
 let result:unknown,status="succeeded";
 try{
  const params=settingsQuery(settings.value);
  params.set("mode",kind==="weekly"?"weekly":"daily");
  if(kind==="weekly"||kind==="evening")params.set("start",shift(day,1));
  const [report,plan]=await Promise.all([
   chiefReport(db,user,kind==="weekly"?shift(day,-6):kind==="morning"?shift(day,-1):day,kind==="morning"?shift(day,-1):day),
   proposeStudyPlan(db,user,planningOptions(params,now),now),
  ]);
  result={message:"已保存复盘与草案摘要，等待本人确认。",href:"/?chiefPlan="+plan.mode+"&chiefStart="+plan.start+"#today",kind,report,
   proposal:{mode:plan.mode,items:plan.days.flatMap(item=>item.tasks).length},costUsd:0};
 }catch{
  status="failed";result={message:"学习复盘暂未生成，可重新运行。",href:"/#task-center",kind};
 }
 await db.prepare("UPDATE workspace_task_runs SET status=?,ended_at=?,result=? WHERE owner_id=? AND kind='chief' AND slot=? AND id=? AND status='running'")
  .bind(status,iso(Date.now()),JSON.stringify(result),user,slot,id).run();
 return true;
}

export async function scanChiefActivity(db:D1Database,now:number,owner?:string){
 const date=new Date(now+28800000),day=date.toISOString().slice(0,10),time=date.toISOString().slice(11,16);

 const rows=await db.prepare(`WITH candidate AS (
  SELECT t.owner_id AS owner,s.payload,
   (SELECT MAX(e.happened_at) FROM study_chief_events e WHERE e.user_id=t.owner_id AND e.happened_at<=?) AS latest,
   (SELECT MAX(r.started_at) FROM workspace_task_runs r WHERE r.owner_id=t.owner_id AND r.kind='chief' AND r.slot LIKE 'chief:watch:%') AS watchedAt
  FROM workspace_tasks t JOIN study_chief_settings s ON s.user_id=t.owner_id
  WHERE t.kind='chief' AND t.enabled=1 ${owner?"AND t.owner_id=?":""}
 )
 SELECT * FROM candidate c WHERE
  (json_extract(c.payload,'$.watch')=1 AND latest>COALESCE(watchedAt,?))
  OR EXISTS(SELECT 1 FROM json_each(?) p WHERE COALESCE(json_extract(c.payload,'$.'||p.value),'') BETWEEN '00:00' AND ?
    AND NOT EXISTS(SELECT 1 FROM workspace_task_runs r WHERE r.owner_id=c.owner AND r.kind='chief' AND r.slot='chief:'||p.value||':'||?))
 ORDER BY COALESCE(watchedAt,''),c.owner LIMIT 8`)
  .bind(iso(now),...(owner?[owner]:[]),iso(now-86400000),JSON.stringify(date.getUTCDay()===0?["morning","evening","weekly"]:["morning","evening"]),time,day)
  .all<{owner:string;payload:string;latest:string|null;watchedAt:string|null}>();
 for(const row of rows.results){
  const settings=JSON.parse(row.payload);
  const phases=(["morning","evening","weekly"] as const).filter(kind=>settings[kind]&&settings[kind]<=time
   &&(kind!=="weekly"||date.getUTCDay()===0));
  for(const kind of phases){
   if(await runChiefActivity(db,row.owner,kind,"chief:"+kind+":"+day,now))break;
  }
  if(settings.watch&&row.latest&&row.latest>(row.watchedAt??iso(now-86400000)))await runChiefActivity(db,row.owner,"watch","chief:watch:"+iso(Math.floor(now/900000)*900000),now);
 }
}
