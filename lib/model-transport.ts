import {modelListUrl} from './provider-models';
import {isRecord,isList} from './value-guards';
import {reportedUsage} from './grading-contracts';
async function readModelResponse(response:Response,max:number){
 const reader=response.body?.getReader();
 if(!reader)throw Error();
 const decoder=new TextDecoder('utf-8',{fatal:true});
 let size=0,text='';
 try{
  while(true){
   const {done,value}=await reader.read();
   if(done)break;
   size+=value.byteLength;
   if(size>max){await reader.cancel();throw Error();}
   text+=decoder.decode(value,{stream:true});
  }
  return text+decoder.decode();
 }finally{reader.releaseLock();}
}

type Provider={protocol:string;baseUrl:string;model:string;apiKey:string};
type Message={role:'system'|'user';content:string|unknown[]};
export type ModelFailure='timeout'|'connection'|'credentials'|'rate-limit'|'upstream'|'incomplete'|'invalid-output';

export function modelEndpoint(provider:Provider,hosts='',audio=false){
 const responses=!audio&&provider.protocol==='openai-responses';
 return {responses,url:modelListUrl(provider.baseUrl,hosts).replace(/\/models$/,responses?'/responses':'/chat/completions')};
}

export async function executeModel<T>(provider:Provider,target:{url:string;responses:boolean},messages:Message[],parse:(text:string)=>T,
 request:typeof fetch,options:{tokens:number;compatibleTokens?:number;audio?:boolean;maxBytes?:number;stream?:false;reasoningEffort?:'low'|'medium'|'high'}){
 const {url,responses}=target,start=Date.now(),signal=AbortSignal.timeout(90000);
 const host=new URL(url).hostname,common={model:provider.model,...(options.stream===false?{stream:false}:{})};
 const body=options.audio?{...common,modalities:['text'],store:false,max_completion_tokens:options.tokens,messages}:
   responses?{...common,input:messages,store:false,text:{format:{type:'json_object'}},max_output_tokens:options.tokens,...(options.reasoningEffort?{reasoning:{effort:options.reasoningEffort}}:{})}:
   {...common,messages,response_format:{type:'json_object'},...(host==='api.openai.com'?{store:false,max_completion_tokens:options.tokens}:{max_tokens:options.compatibleTokens??options.tokens}),...(host==='api.deepseek.com'?{thinking:{type:'disabled'}}:{})};
 let failure:ModelFailure='connection',counts=reportedUsage(null),received=false;
 try{
  const response=await request.call(globalThis,url,{method:'POST',redirect:'manual',signal,headers:{Authorization:'Bearer '+provider.apiKey,'Content-Type':'application/json'},body:JSON.stringify(body)});
  received=true;
  failure=response.status===401||response.status===403?'credentials':response.status===429?'rate-limit':response.ok?'invalid-output':'upstream';
  const payload:unknown=JSON.parse(await readModelResponse(response,options.maxBytes??1_000_000));
  if(!isRecord(payload))throw Error();
  counts=reportedUsage(payload.usage,options.audio?undefined:provider.protocol);
  if(!response.ok)throw Error();
  let content:unknown;
  failure='incomplete';
  if(responses){
   if(payload.status!=='completed'||payload.error||payload.incomplete_details||!isList(payload.output))throw Error();
   const parts:string[]=[];
   for(const item of payload.output){
    if(!isRecord(item)||item.type!=='message'||item.role!=='assistant')continue;
    if(item.status&&item.status!=='completed'||!isList(item.content))throw Error();
    for(const part of item.content){
     if(!isRecord(part)||part.type!=='output_text'||typeof part.text!=='string')throw Error();
     parts.push(part.text);
    }
   }
   if(!parts.length)throw Error();
   content=parts.join('');
  }else if(isList(payload.choices)){
   const first=payload.choices[0];
   if(isRecord(first)&&first.finish_reason==='stop'&&isRecord(first.message))content=first.message.content;
  }
  failure='invalid-output';
  if(typeof content!=='string'||!content.trim()||content.includes(provider.apiKey))throw Error();
  const result=parse(content);
  const serialized=JSON.stringify(result);
  if(serialized===undefined||serialized.includes(provider.apiKey))throw Error();
  return {status:'success' as const,counts,result,serialized,failure:null,elapsedMs:Date.now()-start};
 }catch{
  return {status:received?'error' as const:'unknown' as const,counts,result:null,serialized:null,failure:signal.aborted?'timeout' as const:failure,elapsedMs:Date.now()-start};
 }
}
