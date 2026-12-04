import {env} from 'cloudflare:workers';
import {providerForExecution} from './admin-providers';
import type {UsageEvent} from './ai-usage';
import {AccessError} from './user-access';

export async function providerForTask(task:Exclude<UsageEvent['task'],'oral-audio'>){
 let providers:Record<string,unknown>={};
 if(env.AI_TASK_PROVIDERS){
  try{
   const value=JSON.parse(env.AI_TASK_PROVIDERS);
   if(!value||typeof value!=='object'||Array.isArray(value))throw Error();
   providers=value;
  }catch{throw new AccessError('AI 任务的 Provider 配置无效，请联系管理员。',503);}
 }
 const selected=providers[task];
 if(selected!==undefined&&(typeof selected!=='string'||!/^provider-[a-f0-9-]{36}$/.test(selected)))throw new AccessError('此 AI 任务的 Provider 配置无效，请联系管理员。',503);
 return providerForExecution(typeof selected==='string'?selected:undefined);
}
