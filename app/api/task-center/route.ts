import {storage} from "../../../db/store";
import {AccessError,fail,principal,privateHeaders,readLimitedText,sameOrigin} from "../../../lib/user-access";
import {hours,kinds,runDueTasks,runTask,validTarget,type Kind,type Task} from "../../../lib/workspace-tasks";

export const dynamic="force-dynamic";
const reply=(body:unknown)=>Response.json(body,{headers:privateHeaders});
type Run={kind:Kind;status:string;startedAt:string;endedAt:string|null;result:string|null};
export async function GET(request:Request){try{
 const owner=principal(request).id,db=storage(),q=new URL(request.url).searchParams,kind=q.get("kind"),value=kind as Kind;
 if(kind&&!kinds.includes(value))throw new AccessError("任务类型无效。",400);
 const [tasks,runs]=await Promise.all([
  db.prepare("SELECT kind,enabled,interval_hours AS intervalHours,target,revision,next_at AS nextAt FROM workspace_tasks WHERE owner_id=? ORDER BY kind").bind(owner).all(),
  db.prepare("SELECT kind,status,started_at AS startedAt,ended_at AS endedAt,result FROM workspace_task_runs WHERE owner_id=? AND (?='' OR kind=?) ORDER BY started_at DESC,id DESC LIMIT 30").bind(owner,kind??"",kind??"").all<Run>(),
 ]);
 return reply({tasks:tasks.results,runs:runs.results.map(r=>({...r,result:r.result?JSON.parse(r.result):null}))});
}catch(e){return fail(e,"无法读取任务中心。");}}
export async function POST(request:Request){try{
 const owner=principal(request).id;sameOrigin(request);
 const db=storage(),b=JSON.parse(await readLimitedText(request,4096)),now=Date.now();
 if(b?.action==="due"){await runDueTasks(db,now,owner);return reply({ok:true});}
 if(!b||!kinds.includes(b.kind)||!Number.isSafeInteger(b.revision)||b.revision<0)throw new AccessError("任务设置无效。",400);
 const row=await db.prepare("SELECT * FROM workspace_tasks WHERE owner_id=? AND kind=?").bind(owner,b.kind).first<Task>();
 if((row?.revision??0)!==b.revision)throw new AccessError("设置已变化，请刷新。",409);
 if(b.action==="run"){
  if(!row?.enabled)throw new AccessError("请先启用此任务。",409);
  if(!await runTask(db,row,now,true))throw new AccessError("任务进行中或刚执行过，请查看运行记录。",409);
  return reply({ok:true});
 }
 if(b.action!=="save"||typeof b.enabled!=="boolean"||!hours.includes(b.intervalHours)||typeof b.target!=="string"||!validTarget(b.kind,b.target))throw new AccessError("请检查执行间隔与任务对象。",400);
 if(b.enabled&&b.kind==="document"&&!await db.prepare("SELECT 1 FROM dh_text_versions WHERE user_id=? AND text_id=?").bind(owner,b.target).first())throw new AccessError("该文档不可用。",404);
 if(b.enabled&&b.kind==="ai"&&b.confirm!==true)throw new AccessError("请确认定时生成及模型用量。",400);
 const write=await db.prepare(`INSERT INTO workspace_tasks(owner_id,kind,enabled,interval_hours,target,revision,next_at)
 SELECT ?,?,?,?,?,1,? WHERE ?=0 OR EXISTS(SELECT 1 FROM workspace_tasks WHERE owner_id=? AND kind=? AND revision=?)
 ON CONFLICT(owner_id,kind) DO UPDATE SET enabled=excluded.enabled,interval_hours=excluded.interval_hours,target=excluded.target,
 revision=workspace_tasks.revision+1,next_at=excluded.next_at WHERE workspace_tasks.revision=?`).bind(owner,b.kind,b.enabled?1:0,b.intervalHours,b.target,new Date(now+b.intervalHours*3600000).toISOString(),b.revision,owner,b.kind,b.revision,b.revision).run();
 if(!write.meta.changes)throw new AccessError("设置已变化，请刷新。",409);
 return reply({ok:true});
}catch(e){return fail(e instanceof SyntaxError?new AccessError("任务请求格式无效。",400):e,"任务操作失败。");}}
