import {adminDb} from './admin-access';
import {recordAIUsage,finalizeAIUsage,type BillingProvider,type UsageEvent} from './ai-usage';
import {AccessError,type Principal} from './user-access';
import {textHash} from './study-contracts';
import {reportedUsage} from './grading-contracts';
import {executeModel,type ModelFailure} from './model-transport';

export type AILink={kind:'question-job'|'grading-job'|'research'|'document'|'analysis'|'record'|'note'|'publication'|'report'|'reference'|'audio';id:string;revision?:string};
export type ExecutionContext={template:string;input:unknown;source?:AILink;sources?:AILink[];output?:AILink;retain?:boolean};
export type ExecutionTrace={template:string;inputHash:string;source?:AILink;sources?:AILink[];output?:AILink;outputHash?:string;failure?:ModelFailure;decision?:'confirmed'|'revised';decisionAt?:string;revisionNote?:string};
export const failures:Record<ModelFailure,string>={
 timeout:'模型处理超时，调用状态可能仍需核对。',connection:'无法连接模型服务，请先核对用量再重试。',
 credentials:'模型服务拒绝访问，请管理员检查 Provider 配置。', 'rate-limit':'模型服务繁忙，请稍后重试。',
 upstream:'模型服务未完成请求。',incomplete:'模型输出不完整。','invalid-output':'模型输出未通过格式或证据校验。',
};
export async function runMeteredModel<T extends Awaited<ReturnType<typeof executeModel>>>(user:Principal,provider:BillingProvider,event:Pick<UsageEvent,'task'|'requestId'>,
 context:ExecutionContext,execute:()=>Promise<T>,quota?:{since:string;limit:number}){
 const trace:ExecutionTrace={template:context.template,inputHash:await textHash(JSON.stringify(context.input)),source:context.source,sources:context.sources,output:context.output};
 const reservation=await recordAIUsage(user,provider,{...event,status:'unknown',counts:reportedUsage(null),trace},quota,'reserve');
 if(reservation.duplicate)throw new AccessError('请求已提交。',409);
 const execution=await execute();
 if(execution.failure)trace.failure=execution.failure;
 if(execution.serialized!==null)trace.outputHash=await textHash(execution.serialized);
 await finalizeAIUsage(user,provider,{...event,status:execution.status,counts:execution.counts,elapsedMs:execution.elapsedMs,trace});
 if(context.retain&&execution.serialized!==null&&new TextEncoder().encode(execution.serialized).byteLength<=65536){
  const db=adminDb(),now=new Date().toISOString();
  await db.batch([
   db.prepare('INSERT INTO ai_private_results(usage_id,owner_id,result,created_at) VALUES(?,?,?,?)').bind(reservation.id,user.id,execution.serialized,now),
   db.prepare('DELETE FROM ai_private_results WHERE owner_id=? AND usage_id IN (SELECT usage_id FROM ai_private_results WHERE owner_id=? ORDER BY created_at DESC,rowid DESC LIMIT -1 OFFSET 30)').bind(user.id,user.id)
  ]).catch(()=>{ /* The current response survives an unavailable optional private history. */ });
 }
 return execution;
}
