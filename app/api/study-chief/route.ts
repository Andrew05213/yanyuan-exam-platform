import {storage} from "../../../db/store";
import {AccessError,fail,principal,privateHeaders,readLimitedText,sameOrigin} from "../../../lib/user-access";
import {evidenceInput,studyEvidence} from "../../../lib/study-chief/evidence";
import {studyOverview} from "../../../lib/study-chief/overview";
import {diagnosticOptions,studyDiagnostics} from "../../../lib/study-chief/diagnostics";
import {planningOptions,proposeStudyPlan} from "../../../lib/study-chief/planning";
import {chiefSettings,saveChiefSettings} from "../../../lib/study-chief/settings";
import {chiefEvents,runChiefActivity} from "../../../lib/study-chief/activity";
import {chiefAnalysis} from "../../../lib/study-chief/analysis";
import {chiefHandoffs} from "../../../lib/study-chief/handoffs";

export const dynamic="force-dynamic";
const reply=(data:unknown)=>Response.json(data,{headers:privateHeaders});
export async function GET(request:Request){
 try{
  const {id}=principal(request),params=new URL(request.url).searchParams,db=storage();
  if(params.has("source"))return reply(await studyEvidence(db,id,evidenceInput(params)));
  switch(params.get("view")){
   case "settings":return reply(await chiefSettings(db,id));
   case "events":return reply({items:await chiefEvents(db,id)});
   case "diagnostics":return reply(await studyDiagnostics(db,id,diagnosticOptions(params)));
   case "planning":return reply(await proposeStudyPlan(db,id,planningOptions(params)));
   case "handoffs":return reply(await chiefHandoffs(db,id));
   default:return reply(await studyOverview(db,id));
  }
 }catch(error){return fail(error,"学习统筹资料暂时无法读取。");}
}
export async function POST(request:Request){
 try{
  const user=principal(request),db=storage();sameOrigin(request);
  const body=JSON.parse(await readLimitedText(request,24000));
  switch(body?.action){
   case "settings":return reply(await saveChiefSettings(db,user.id,body.revision,body.value));
   case "ai":return reply(await chiefAnalysis(db,user,body));
   case "retry":{
    const kind=body.kind;
    if(kind!=="morning"&&kind!=="evening"&&kind!=="weekly"&&kind!=="watch")break;
    const now=Date.now();
    if(!await runChiefActivity(db,user.id,kind,"chief:retry:"+kind+":"+Math.floor(now/300000),now))
     throw new AccessError("当前任务未启用、正在运行或刚运行过。",409);
    return reply({ok:true});
   }
  }
  throw new AccessError("学习统筹操作无效。",400);
 }catch(error){return fail(error instanceof SyntaxError?new AccessError("请求格式无效。",400):error,"学习统筹操作未完成。");}
}
