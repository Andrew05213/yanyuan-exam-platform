import {adminDb} from '../../../lib/admin-access';
import {failures,type ExecutionTrace} from '../../../lib/ai-execution';
import {AccessError,fail,principal,privateHeaders,readLimitedText,sameOrigin} from '../../../lib/user-access';

export const dynamic='force-dynamic';
const reply=(body:unknown)=>Response.json(body,{headers:privateHeaders});
const missing=()=>new AccessError('找不到这条 AI 记录。',404);
const invalid=()=>new AccessError('AI 记录操作无效。',400);
const database=adminDb;
type DB=ReturnType<typeof database>;
type Row={canClear:number;researchLinked:number;id:string;task:string;status:string;model:string;providerName:string;createdAt:string;elapsedMs:number|null;trace:string|null;resultSize:number|null;jobStatus:string|null;jobError:string|null;archivedResult?:string|null};
const columns=`e.id,e.task,e.status,e.model,e.provider_name AS providerName,e.created_at AS createdAt,e.elapsed_ms AS elapsedMs,e.execution_trace AS trace,
 length(COALESCE(d.result,a.result,q.result,p.result)) AS resultSize,
 (p.usage_id IS NOT NULL) AS canClear, (r.id IS NOT NULL) AS researchLinked,
 COALESCE(a.status,q.status) AS jobStatus,COALESCE(a.error,q.error) AS jobError`;
const tables=` FROM ai_usage_events e
 LEFT JOIN ai_private_results p ON p.usage_id=e.id AND p.owner_id=e.user_id
 LEFT JOIN ai_question_jobs q ON q.id=json_extract(e.execution_trace,'$.output.id') AND q.owner_id=e.user_id AND json_extract(e.execution_trace,'$.output.kind')='question-job'
 LEFT JOIN ai_grading_jobs a ON a.id=json_extract(e.execution_trace,'$.output.id') AND a.owner_id=e.user_id AND json_extract(e.execution_trace,'$.output.kind')='grading-job'
 LEFT JOIN dh_analyses d ON d.id=json_extract(e.execution_trace,'$.output.id') AND d.user_id=e.user_id AND json_extract(e.execution_trace,'$.output.kind')='analysis'
 LEFT JOIN private_research_runs r ON r.id=json_extract(e.execution_trace,'$.output.id') AND r.user_id=e.user_id AND json_extract(e.execution_trace,'$.output.kind')='research' AND json_extract(r.payload,'$.analysis.executionId')=e.request_id`;
const idValid=(id:unknown):id is string=>typeof id==='string'&&/^usage-[a-f0-9-]{36}$/.test(id);
async function find(db:DB,owner:string,id:string,includeResult=false){
 const row=await db.prepare('SELECT '+columns+(includeResult?', CASE WHEN length(COALESCE(d.result,a.result,q.result,p.result))<=262144 THEN COALESCE(d.result,a.result,q.result,p.result) END AS archivedResult':'')+tables+' WHERE e.id=? AND e.user_id=?').bind(id,owner).first<Row>();
 if(!row)throw missing();
 return row;
}
function present(row:Row){
 const trace:ExecutionTrace|null=row.trace?JSON.parse(row.trace):null;
 const reviewable=row.status==='success'&&(!row.jobStatus||row.jobStatus==='succeeded')&&((row.resultSize??0)>0||row.researchLinked===1);
 const status=row.jobStatus==='failed'||row.status==='error'?'failed':
  row.jobStatus==='pending'||row.status==='unknown'?(row.elapsedMs===null&&Date.now()-Date.parse(row.createdAt)<300000?'running':'unknown'):
  trace?.decision??(reviewable?'review':trace?.output?'unavailable':'logged');
 const output=trace?.output;
 const href=output?.kind==='analysis'&&reviewable?'/humanities?'+new URLSearchParams({run:output.id}):
  output?.kind==='research'&&reviewable?'/?'+new URLSearchParams({openResearch:output.id})+'#deep-research':null;
 return {id:row.id,task:row.task,status,model:row.model,providerName:row.providerName,createdAt:row.createdAt,elapsedMs:row.elapsedMs,
  template:trace?.template??null,source:trace?.source??null,sources:trace?.sources??[],
  hasResult:reviewable&&(row.resultSize??0)>0&&(row.resultSize??0)<=262144,canClear:row.canClear===1,reviewable,href,
  error:row.jobError||(trace?.failure?failures[trace.failure]:null)};
}
export async function GET(request:Request){try{
 const user=principal(request),db=database(),p=new URL(request.url).searchParams;
 if(p.has('id')){
  const id=p.get('id');if(!idValid(id))throw invalid();
  const row=await find(db,user.id,id,true),view=present(row),trace:ExecutionTrace|null=row.trace?JSON.parse(row.trace):null;
  const stored=view.hasResult&&row.archivedResult?JSON.parse(row.archivedResult):null;
  const questionResult=trace?.output?.kind==='question-job'&&stored?.schema===1&&Array.isArray(stored.items);
  return reply({
   ...view,
   result:questionResult?stored.items:stored,
   ...(questionResult&&Array.isArray(stored.qualityAudit)?{qualityAudit:stored.qualityAudit}:{}),
   revisionNote:trace?.revisionNote??null,
   decisionAt:trace?.decisionAt??null,
  });
 }
 const offset=Number(p.get('offset')??0);if(!Number.isSafeInteger(offset)||offset<0||offset>2000)throw invalid();
 const rows=await db.prepare('SELECT '+columns+tables+' WHERE e.user_id=? ORDER BY e.created_at DESC,e.id DESC LIMIT 21 OFFSET ?').bind(user.id,offset).all<Row>();
 return reply({items:rows.results.slice(0,20).map(present),next:rows.results.length>20?offset+20:null});
}catch(error){return fail(error,'AI 使用记录暂不可用。');}}
export async function POST(request:Request){try{
 const user=principal(request);sameOrigin(request);
 let body;try{body=JSON.parse(await readLimitedText(request,4096));}catch(error){throw error instanceof AccessError?error:invalid();}
 if(!body||!idValid(body.id))throw invalid();
 const db=database(),row=await find(db,user.id,body.id);
 if(body.action==='clear-copy'){
  await db.prepare('DELETE FROM ai_private_results WHERE usage_id=? AND owner_id=?').bind(body.id,user.id).run();
  return reply({ok:true});
 }
 const decision=body.action==='confirm'?'confirmed':body.action==='revise'?'revised':null;
 const note=typeof body.note==='string'?body.note.trim():'';
 if(!decision||note.length>600||decision==='revised'&&!note)throw invalid();
 if(!present(row).reviewable||!row.trace)throw new AccessError('此结果尚未通过校验或已不可用。',409);
 const saved=await db.prepare("UPDATE ai_usage_events SET execution_trace=json_set(execution_trace,'$.decision',?,'$.decisionAt',?,'$.revisionNote',?) WHERE id=? AND user_id=? AND execution_trace=?").bind(decision,new Date().toISOString(),decision==='revised'?note:null,body.id,user.id,row.trace).run();
 if(!saved.meta.changes)throw new AccessError('记录已更新，请重新打开后再确认。',409);
 return reply({status:decision});
}catch(error){return fail(error,'AI 审核记录保存失败。');}}
