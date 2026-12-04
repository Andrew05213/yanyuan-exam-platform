import {env} from 'cloudflare:workers';
import {isOpenAIProtocol} from './admin-contracts';
import {providerForTask} from './ai-task-routing';
import type {UsageEvent} from './ai-usage';
import {configuredAIFetch} from './configured-ai-fetch';
import {executeModel,modelEndpoint} from './model-transport';
import {failures,runMeteredModel,type ExecutionContext} from './ai-execution';
import {AccessError,type Principal} from './user-access';

export async function studyAIProvider(task:Parameters<typeof providerForTask>[0]='research-assistant') {
 const provider=await providerForTask(task);
 if(!isOpenAIProtocol(provider.protocol))throw new AccessError('默认 Provider 须支持 Chat Completions 或 Responses。',409);
 return {provider,...modelEndpoint(provider,env.AI_MODEL_HOSTS)};
}

type Target=Awaited<ReturnType<typeof studyAIProvider>>;
type Message={role:'system'|'user';content:string};
export async function runStudyAI<T>(
 target:Target,user:Principal,requestId:string,
 task:Extract<UsageEvent['task'],'question-generation'|'literature-feedback'|'research-assistant'|'admissions-followup'>,
 messages:Message[],parse:(text:string)=>T,quota?:{since:string;limit:number},context?:Omit<ExecutionContext,'input'>,
){
 const trace={template:task+'-v1',...context,input:messages};
 const result=await runMeteredModel(user,target.provider,{task,requestId},trace,()=>executeModel(target.provider,target,messages,parse,configuredAIFetch(),{tokens:8000,compatibleTokens:4500}),quota);
 if(result.status!=='success')throw new AccessError(result.failure==='invalid-output'||result.failure==='incomplete'?'模型未返回完整有效的结果，请重试。':failures[result.failure??'upstream'],502);
 return result.result as T;
}
