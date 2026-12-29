import {isRecord} from "../value-guards";
import {storage} from "../../db/store";
import {AccessError,type Principal} from "../user-access";
import {studyAIProvider,runStudyAI} from "../study-ai";
import {digest} from "../research-assistant-contract";
import {version,saveAnalysis} from "./store";
import {passages} from "./statistics";
import {validatedFindings,literaryPrompt} from "./interpretation";
export async function literaryAction(actor:Principal,id:string,rev:number,b:unknown){
  if(!isRecord(b)||(b.action!=="literaryReview"&&b.action!=="literaryPreview"&&b.action!=="literaryAI")){
    throw new AccessError("文学分析请求无效。",400);
  }
  const doc=await version(actor.id,id,rev);
  if(b.action==="literaryReview"){
    if(b.parent!=null&&typeof b.parent!=="string")throw new AccessError("原分析编号无效。",400);
    const parent=b.parent||null;
    let sourceRun:string|null=null;
    if(parent){
      const old=await storage().prepare("SELECT kind,result FROM dh_analyses WHERE user_id=? AND text_id=? AND revision=? AND id=? AND kind IN ('literary-ai','literary-review')").bind(actor.id,id,rev,parent).first<{kind:string;result:string}>();
      if(!old)throw new AccessError("原分析已删除或版本不符。",409);
      if(old.kind==="literary-ai")sourceRun=parent;
      else{
        const stored:unknown=JSON.parse(old.result);
        if(!isRecord(stored)||(stored.sourceRun!=null&&typeof stored.sourceRun!=="string"))throw new AccessError("原分析记录无效。",409);
        sourceRun=stored.sourceRun??null;
      }
    }
    let items;try{items=validatedFindings(b.items,doc.body,false);}catch(e){throw new AccessError(e instanceof Error?e.message:"分析条目无效。",400);}
    return {run:await saveAnalysis(actor.id,id,rev,"literary-review",{items,parent,sourceRun})};
  }
  const target=await studyAIProvider();
  const nonce=b.action==="literaryPreview"?crypto.randomUUID():b.nonce;
  if(typeof nonce!=="string"||!/^[a-f0-9-]{36}$/.test(nonce))throw new AccessError("请重新预览。",400);
  const destination={host:new URL(target.url).host,model:target.provider.model};
  const fingerprint=await digest([actor.id,id,rev,doc.digest,nonce,target.provider.id,target.provider.revision]);
  if(b.action==="literaryPreview")return {nonce,fingerprint,destination};
  if(b.fingerprint!==fingerprint||b.confirm!==true)throw new AccessError("发送资料或模型已变化，请重新确认。",409);
  const runId=crypto.randomUUID();
  const items=await runStudyAI(target,actor,"dh-"+fingerprint,"research-assistant",[
    {role:"system",content:literaryPrompt},
    {role:"user",content:JSON.stringify(passages(doc.body).map(p=>({passage:p.id,chapter:p.chapter,text:p.text})))}
  ],raw=>{
    const response:unknown=JSON.parse(raw);
    if(!isRecord(response))throw Error("分析结果无效。");
    return validatedFindings(response.items,doc.body,true);
  },{since:new Date(Date.now()-86400000).toISOString(),limit:12},{template:"literary-interpretation-v1",source:{kind:"document",id,revision:String(rev)},output:{kind:"analysis",id:runId}});
  return {run:await saveAnalysis(actor.id,id,rev,"literary-ai",{items,model:destination.model},runId)};
}
