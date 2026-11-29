// Deliberately opt-in: real paid DeepSeek requests, no user records or deployed credentials.
import {AI_TYPES,AI_COUNTS,generationPlan,promptFor,parseGeneration,readContent} from '../lib/ai-question-generation.ts';
import {checkExamQuality,auditInput,auditSystem,checkAudit} from '../lib/exam-quality.ts';
if(!process.argv.includes('--live')||!process.env.DEEPSEEK_API_KEY||!process.env.DEEPSEEK_MODEL)throw Error('Requires --live, DEEPSEEK_API_KEY and DEEPSEEK_MODEL; paid requests.');
const repeats=Number(process.env.EXAM_BENCH_REPEATS||2);
if(!Number.isInteger(repeats)||repeats<2||repeats>5)throw Error('Repeats must be 2–5');
const topics={英语:['public libraries','scientific evidence','language learning','local history','education'],语文:['文本理解','文学与语言','论证结构','传统文化','叙事'],数学:['函数与方程','数列与不等式','概率与计数','解析几何','代数']};
const results=[];
async function model(system,user){
 const response=await fetch('https://api.deepseek.com/chat/completions',{method:'POST',redirect:'error',signal:AbortSignal.timeout(90000),headers:{Authorization:'Bearer '+process.env.DEEPSEEK_API_KEY,'Content-Type':'application/json'},body:JSON.stringify({model:process.env.DEEPSEEK_MODEL,messages:[{role:'system',content:system},{role:'user',content:user}],response_format:{type:'json_object'},max_tokens:4500,thinking:{type:'disabled'}})});
 if(!response.ok)throw Error('HTTP '+response.status);
 return readContent(await response.json());
}
for(const subject of Object.keys(topics))for(const type of AI_TYPES[subject])for(let run=0;run<repeats;run++){
 const plan=generationPlan({subject,type:type.id,topic:topics[subject][run],difficulty:run%2?'挑战':'进阶',count:AI_COUNTS[type.id].min});
 const start=Date.now();let stage='provider',status='failed';
 try{
  const output=await model(promptFor(plan),JSON.stringify(plan));
  stage='format';const items=parseGeneration(output,plan);
  stage='deterministic-quality';checkExamQuality(items);
  stage='audit-provider';const audit=await model(auditSystem,auditInput(items));
  stage='semantic-audit';checkAudit(audit,items);status='passed';stage='complete';
 }catch{/* Do not log raw model response, credentials or untrusted content. */}
 const row={subject,type:type.id,run:run+1,status,stage,elapsedMs:Date.now()-start};results.push(row);console.log(JSON.stringify(row));
}
const summary={model:process.env.DEEPSEEK_MODEL,attempts:results.length,passed:results.filter(x=>x.status==='passed').length,byType:Object.fromEntries([...new Set(results.map(x=>x.type))].map(type=>{const a=results.filter(x=>x.type===type);return [type,{attempts:a.length,passed:a.filter(x=>x.status==='passed').length,meanMs:Math.round(a.reduce((s,x)=>s+x.elapsedMs,0)/a.length),failures:a.filter(x=>x.status!=='passed').map(x=>x.stage)}]}))};
console.log(JSON.stringify(summary,null,2));if(summary.passed!==summary.attempts)process.exitCode=1;
