import {releaseStructure} from "../../../db/release-readiness";
import {storage} from "../../../db/store";

export const dynamic="force-dynamic";
const headers={"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"};
const requiredTables=[
 "workspace_tasks","workspace_task_runs","worker_runtime_heartbeat","ai_question_jobs",
 "question_bank","dh_text_versions","research_projects","literature_reading_desks","admissions_plans",
] as const;
type Heartbeat={scheduled_at:string;completed_at:string|null;cron:string;status:string;error_code:string|null};
const response=(body:unknown,status=200)=>Response.json(body,{status,headers});

export async function GET(request:Request){
 const diagnostic=new URL(request.url).searchParams.get("diagnostics")==="release";
 const unavailable=()=>response({ok:false,checks:{database:"unavailable",schema:"unknown",scheduler:"unknown"},
  ...(diagnostic?{release:{basic:"unavailable",review:"unknown",research:"unknown"}}:{})},503);
 let db:ReturnType<typeof storage>;
 try{db=storage();}catch{return unavailable();}
 try{
  const rows=await db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all<{name:string}>();
  const names=new Set(rows.results.map(row=>row.name)),missing=requiredTables.filter(name=>!names.has(name));
  const heartbeat=names.has("worker_runtime_heartbeat")
   ?await db.prepare("SELECT scheduled_at,completed_at,cron,status,error_code FROM worker_runtime_heartbeat WHERE id=1").first<Heartbeat>()
   :null;
  const now=Date.now(),completed=heartbeat?.completed_at?Date.parse(heartbeat.completed_at):NaN;
  const ageMs=Number.isFinite(completed)?Math.max(0,now-completed):null;
  let scheduler="not_seen";
  if(!names.has("worker_runtime_heartbeat"))scheduler="migration_missing";
  else if(heartbeat?.status==="failed")scheduler="failed";
  else if(heartbeat?.status==="running")scheduler="running";
  else if(heartbeat?.status==="succeeded")scheduler=ageMs!==null&&ageMs<=45*60*1000?"ok":"stale";
  const schema=missing.length?"missing":"ok";
  // This opt-in probe can only make acceptance stricter. A stale or absent
  // heartbeat is still a failure even with matching schema definitions.
  const release=diagnostic?{basic:schema,...await releaseStructure(db)}:null;
  const ok=schema==="ok"&&scheduler==="ok"&&
   (!release||(release.review==="matched"&&release.research==="matched"));
  return response({
   ok,
   checks:{database:"ok",schema,scheduler},
   ...(release?{release}:{}),
   scheduler:{cron:heartbeat?.cron??null,lastScheduledAt:heartbeat?.scheduled_at??null,lastCompletedAt:heartbeat?.completed_at??null,ageSeconds:ageMs===null?null:Math.floor(ageMs/1000),errorCode:heartbeat?.error_code??null},
  },ok?200:503);
 }catch{
  return unavailable();
 }
}
