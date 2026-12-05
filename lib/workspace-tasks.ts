import directories from "../content/admissions-directories.json";
import {passages} from "./humanities/statistics";
import {executeQuestions} from "./ai-question-service";
import {suggestAssociations} from "./library-center/suggestions";
import {readLimitedText} from "./user-access";

import {scanChiefActivity} from "./study-chief/activity";
import {chiefSettings,settingsQuery} from "./study-chief/settings";
import {planningOptions,proposeStudyPlan} from "./study-chief/planning";

export const kinds=["admissions","study","review","document","research","ai","quality","chief"] as const;
export type Kind=typeof kinds[number];
export type Task={owner_id:string;kind:Kind;enabled:number;interval_hours:number;target:string;revision:number;next_at:string};
type Result={message:string;href:string;signature?:string;source?:string;proposal?:{mode:string;date:string;count:number;costUsd:0;status:"preview"}};
const expiry=10*60*1000;
export const hours=[6,12,24,48,168] as const;
const iso=(n:number)=>new Date(n).toISOString();
export const validTarget=(kind:Kind,v:string)=>kind==="admissions"?Object.hasOwn(directories,v):kind==="document"?/^[a-zA-Z0-9_-]{1,100}$/.test(v):kind==="chief"?["daily","weekly","review"].includes(v):kind==="ai"?v.length>0&&v.length<=60&&!/[<>\u0000-\u001f]/.test(v)&&v===v.trim():v==="";

async function perform(db:D1Database,task:Task,slot:string,stamp:string,id:string):Promise<Result>{
 const owner=task.owner_id;
 const today=iso(Date.parse(stamp)+8*3600000).slice(0,10);
 const count=async (sql:string,...args:string[])=>(await db.prepare(sql).bind(...args).first<{n:number}>())?.n??0;
 switch(task.kind){
  case "chief":{
   const config=await chiefSettings(db,owner),params=settingsQuery(config.value);
   params.set("mode",task.target);
   const options=planningOptions(params,Date.parse(stamp));
   const draft=await proposeStudyPlan(db,owner,options,Date.parse(stamp));
   const proposed=draft.days.flatMap(day=>day.tasks);
   const proposal={mode:draft.mode,date:draft.start,count:proposed.length,costUsd:0 as const,status:"preview" as const};
   return {message:proposed.length?"已准备 "+proposed.length+" 项学习建议，等待确认。":"当前证据或预算没有产生新建议。",href:"/?chiefPlan="+draft.mode+"#today",proposal};
  }
  case "study":{
   const n=await count("SELECT count(*) AS n FROM study_day_plans p,json_each(p.payload,'$.tasks') t WHERE p.user_id=? AND p.day=? AND COALESCE(json_extract(t.value,'$.status'),'planned')='planned'",owner,today);
   return {message:n?"今日还有 "+n+" 项计划待完成。":"今日没有待完成的计划任务。",href:"/#today"};
  }
  case "review":{
   const n=await count("SELECT count(*) AS n FROM entries WHERE user_id=? AND folder='active' AND review_on<>'' AND review_on<=?",owner,today);
   return {message:n?"有 "+n+" 条笔记已到复习日期。":"没有到期待复习的笔记。",href:"/#today"};
  }
  case "research":{
   const n=await count("SELECT count(*) AS n FROM research_projects p,json_each(p.payload,'$.milestones') m WHERE p.owner_id=? AND p.status='active' AND COALESCE(json_extract(m.value,'$.done'),0)=0",owner);
   return {message:n?"进行中的研究项目还有 "+n+" 项里程碑待完成。":"没有待完成的研究里程碑。",href:"/#projects"};
  }
  case "document":{
   const row=await db.prepare("SELECT v.revision,v.metadata,c.body FROM dh_text_versions v JOIN dh_content c USING(user_id,digest) WHERE v.user_id=? AND v.text_id=? ORDER BY v.revision DESC LIMIT 1").bind(owner,task.target).first<{body:string;revision:number;metadata:string}>();
   if(!row)throw new TaskError("文档已删除或不可读取，请修改任务。");
   const meta=JSON.parse(row.metadata);
   const matches=await suggestAssociations(db,owner,meta.title,row.body,meta.filename??"",meta.author);
   const related=matches.authors.length+matches.works.length+matches.notes.length+matches.projects.length;
   return {message:"文档 v"+row.revision+" · "+passages(row.body).length+" 段 · "+matches.language.title+" · "+related+" 项候选关联。请在工作台核对。",href:"/humanities?"+new URLSearchParams({id:task.target,revision:String(row.revision),suggest:"1"})};
  }
  case "ai":{
   const requestId="scheduled-"+id;
   const res=await executeQuestions({id:owner,legacyOwner:false},{requestId,subject:"英语",type:"literary",difficulty:"进阶",count:1,topic:task.target});
   const result=await res.json() as {error?:string;items?:unknown[]};
   if(!res.ok||!result.items?.length)throw new TaskError(result.error||"本次生成未得到通过审核的题目。");
   return {message:"已生成 "+result.items.length+" 组题目，请在组卷工作台核对和保存。",href:"/?"+new URLSearchParams({scheduledQuestion:requestId})+"#studio"};
  }
  case "quality":{
   const n=await count("SELECT count(*) AS n FROM quality_feedback WHERE owner_id=? AND status='open'",owner);
   const pending=await count("SELECT count(*) AS n FROM question_bank WHERE owner_id=? AND review_status='pending'",owner);
   return {message:"有 "+pending+" 组题目待审核、"+n+" 条质量反馈待处理。构建与全站回归可查看 GitHub CI。",href:"/#feedback"};
  }
  case "admissions":{
   const source=directories[task.target as keyof typeof directories];
   const response=await fetch(source,{redirect:"manual",signal:AbortSignal.timeout(10000)});
   if(!response.ok)throw new TaskError("招生官网暂未返回可读页面（HTTP "+response.status+"）。");
   const raw=await readLimitedText(response,512000);
   const text=raw.replace(/<!--[\s\S]*?-->|<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi," ").replace(/<[^>]*>/g," ").replace(/\s+/g," ").trim();
   if(text.length<30)throw new TaskError("招生官网页面缺少可比对文本。");
   const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(text));
   const signature=Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,"0")).join("");
   const before=await db.prepare("SELECT json_extract(result,'$.signature') AS signature FROM workspace_task_runs WHERE owner_id=? AND kind=? AND slot<>? AND status='succeeded' AND json_extract(result,'$.source')=? ORDER BY started_at DESC LIMIT 1").bind(owner,task.kind,slot,source).first<{signature:string}>();
   return {message:!before?"已记录官网页面基线。":before.signature===signature?"官网页面与上次核对一致。":"官网页面内容变化，请人工核对公告。",signature,source,href:source};
  }
 }
}
class TaskError extends Error{}

export async function runTask(db:D1Database,task:Task,now:number,manual=false){
 const stamp=iso(now),slot=manual?"manual:"+iso(Math.floor(now/300000)*300000):task.next_at,id=crypto.randomUUID();
 const [claimed]=await db.batch([
  db.prepare(`INSERT INTO workspace_task_runs(owner_id,kind,slot,id,status,started_at)
   SELECT owner_id,kind,?,?,'running',? FROM workspace_tasks t WHERE owner_id=? AND kind=? AND revision=? AND enabled=1
   AND (?=1 OR next_at<=?) AND NOT EXISTS(SELECT 1 FROM workspace_task_runs r WHERE r.owner_id=t.owner_id AND r.kind=t.kind
    AND (r.status='running' OR (?=1 AND r.started_at>? AND r.slot LIKE 'manual:%')))
   ON CONFLICT(owner_id,kind,slot) DO NOTHING`).bind(slot,id,stamp,task.owner_id,task.kind,task.revision,manual?1:0,stamp,manual?1:0,iso(now-300000)),
  db.prepare("UPDATE workspace_tasks SET next_at=? WHERE owner_id=? AND kind=? AND EXISTS(SELECT 1 FROM workspace_task_runs WHERE id=? AND owner_id=? AND kind=? AND slot=?)").bind(iso(now+task.interval_hours*3600000),task.owner_id,task.kind,id,task.owner_id,task.kind,slot),
 ]);
 if(!claimed.meta.changes)return false;
 let result:Result,status="succeeded";
 try{result=await perform(db,task,slot,stamp,id);}
 catch(error){status="failed";result={message:error instanceof TaskError?error.message:"本次任务失败，请检查资料或连接后手动重试。",href:""};}
 await db.batch([
  db.prepare("UPDATE workspace_task_runs SET status=?,ended_at=?,result=? WHERE owner_id=? AND kind=? AND slot=? AND id=? AND status='running'").bind(status,iso(Date.now()),JSON.stringify(result),task.owner_id,task.kind,slot,id),
  db.prepare("DELETE FROM workspace_task_runs WHERE owner_id=? AND kind=? AND slot IN (SELECT slot FROM workspace_task_runs WHERE owner_id=? AND kind=? AND status<>'running' ORDER BY started_at DESC,id DESC LIMIT -1 OFFSET 30)").bind(task.owner_id,task.kind,task.owner_id,task.kind),
 ]);
 return true;
}
export async function runDueTasks(db:D1Database,now=Date.now(),owner?:string){
 const scope=owner?" AND owner_id=?":"",accounts=owner?[owner]:[];
 await db.prepare("UPDATE workspace_task_runs SET status='failed',ended_at=?,result=? WHERE status='running' AND started_at<?"+scope).bind(iso(now),JSON.stringify({message:"执行中断，可手动重试。",href:""}),iso(now-expiry),...accounts).run();
 const tasks=await db.prepare("SELECT * FROM workspace_tasks WHERE enabled=1 AND next_at<=?"+scope+" ORDER BY next_at,owner_id,kind LIMIT 14").bind(iso(now),...accounts).all<Task>();
 for(let i=0;i<tasks.results.length;i+=4)await Promise.all(tasks.results.slice(i,i+4).map(task=>runTask(db,task,now)));
 await scanChiefActivity(db,now,owner);
}
