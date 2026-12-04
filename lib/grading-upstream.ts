import {AdminInputError,isOpenAIProtocol} from './admin-contracts';
import {gradingPrompt,validatedGrade,type gradingSource} from './grading-contracts';
import {executeModel,modelEndpoint} from './model-transport';
import {upstreamFetch} from './upstream-fetch';

export async function executeGrading(provider:{baseUrl:string;protocol:string;model:string;apiKey:string},source:ReturnType<typeof gradingSource>,essay:boolean,extraHosts='',request:typeof fetch=upstreamFetch){
 if(!isOpenAIProtocol(provider.protocol))throw new AdminInputError('默认 Provider 须使用 OpenAI Chat Completions / Responses 协议。');
 const result=await executeModel(provider,modelEndpoint(provider,extraHosts),gradingPrompt(source,essay).map(({role,content})=>({role:role==="system"?"system":"user",content})),content=>validatedGrade(JSON.parse(content),source,essay),request,{tokens:essay?8000:4000,compatibleTokens:essay?8000:3000,stream:false});
 const notices={credentials:'上游拒绝访问，请管理员检查默认 Provider 的密钥。','rate-limit':'上游繁忙，请稍后重试。',incomplete:'AI 输出被截断或未正常完成，本次未计入成绩。'};
 const error=result.failure?(notices[result.failure as keyof typeof notices]??'AI 批改未完成或返回格式无效，请稍后重试。'):'';
 return {...result,error};
}
