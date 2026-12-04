import {storage} from '../../../db/store';

export const dynamic='force-dynamic';
const requiredTables=['archive_records','entries','question_bank','ai_question_jobs','dh_text_versions','research_projects','workspace_tasks','workspace_task_runs','workspace_scheduler_heartbeat'];
const freshnessMs=70*60*1000;
const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};

export async function GET(){
 const now=Date.now(),checkedAt=new Date(now).toISOString();
 try{
  const db=storage(),placeholders=requiredTables.map(()=>'?').join(',');
  const result=await db.prepare(`SELECT name FROM sqlite_master WHERE type='table' AND name IN (${placeholders})`).bind(...requiredTables).all<{name:string}>();
  const found=new Set((result.results??[]).map(row=>row.name)),missingTables=requiredTables.filter(name=>!found.has(name));
  const heartbeat=found.has('workspace_scheduler_heartbeat')?await db.prepare("SELECT scheduled_at FROM workspace_scheduler_heartbeat WHERE id='main'").first<{scheduled_at:string}>():null;
  const timestamp=heartbeat?.scheduled_at?Date.parse(heartbeat.scheduled_at):NaN,ageMs=Number.isFinite(timestamp)?now-timestamp:null;
  const schedulerStatus=ageMs===null?'unobserved':ageMs < -5*60*1000?'clock_skew':ageMs>freshnessMs?'stale':'ok';
  const schemaStatus=missingTables.length?'missing':'ok',healthy=schemaStatus==='ok'&&schedulerStatus==='ok';
  return Response.json({status:healthy?'ok':'degraded',checkedAt,checks:{database:'ok',schema:{status:schemaStatus,missingTables},scheduler:{status:schedulerStatus,lastScheduledAt:heartbeat?.scheduled_at??null,ageMinutes:ageMs===null?null:Math.max(0,Math.floor(ageMs/60000))}}},{status:healthy?200:503,headers});
 }catch{
  return Response.json({status:'degraded',checkedAt,checks:{database:'unavailable',schema:{status:'unknown',missingTables:[]},scheduler:{status:'unknown',lastScheduledAt:null,ageMinutes:null}}},{status:503,headers});
 }
}
