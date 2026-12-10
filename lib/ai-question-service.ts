import { type Principal, principal, sameOrigin, fail, AccessError, privateHeaders, readLimitedText } from "./user-access";
import { adminDb } from "./admin-access";
import { runStudyAI, studyAIProvider } from "./study-ai";
import {checkExamQuality,auditSystem,auditInput,checkAudit} from "./exam-quality";
import { textHash } from "./study-contracts";
import {groundSelection,loadGroundSources,modelGroundSources,groundFingerprint} from "./grounded-question-sources";
import {groundedPrompt,parseGroundedGeneration} from "./grounded-question-generation";
import { AI_DIFFICULTIES, AI_SUBJECTS, BankContractError } from "./question-bank-contracts";
import {
  AI_COUNTS,
  AI_TYPES,
  generationPlan,
  parseGeneration,
  promptFor,
} from "./ai-question-generation";
import {
  AI_GENERATION_LIMITS,
  REQUEST_ID_PATTERN,
  evaluateQuota,
  quotaMessage,
} from "./ai-question-limits";

const reply = (data: unknown, status = 200) => Response.json(data, { status, headers: privateHeaders });

async function quotaFor(userId: string, now: number) {
  const since = new Date(now - AI_GENERATION_LIMITS.dailySeconds * 1000).toISOString();
  const rows = await adminDb()
    .prepare("SELECT created_at, status FROM ai_question_jobs WHERE owner_id=? AND created_at>?")
    .bind(userId, since)
    .all<{ created_at: string; status: string }>();
  return evaluateQuota(rows.results.map((row) => ({ createdAt: row.created_at, status: row.status })), now);
}

function quotaPayload(decision: Awaited<ReturnType<typeof quotaFor>> | null) {
  return {
    windowSeconds: AI_GENERATION_LIMITS.windowSeconds,
    maxPerWindow: AI_GENERATION_LIMITS.maxPerWindow,
    maxPerDay: AI_GENERATION_LIMITS.maxPerDay,
    ...(decision ? { remaining: decision.remaining, dailyRemaining: decision.dailyRemaining } : {}),
  };
}

function quotaRejected(decision: Extract<Awaited<ReturnType<typeof quotaFor>>, { allowed:false }>) {
  return reply({
    error:quotaMessage(decision),
    retryable:true,
    retryAfterSeconds:decision.retryAfterSeconds,
    limit:{...quotaPayload(decision),reason:decision.reason},
  },429);
}

function jobId(userId: string, requestId: string) {
  return textHash(`${userId}|${requestId}`).then((hash) => `gen-${hash}`);
}

function replay(row: any, requestHash: string) {
  if (row.request_hash !== requestHash) {
    return reply({ error: "该请求编号已用于不同内容，请刷新页面后重新提交。", retryable: true }, 409);
  }
  if (row.status === "pending") {
    const age = Date.now() - Date.parse(row.updated_at);
    if (age > AI_GENERATION_LIMITS.requestTimeoutSeconds * 1000) {
      return reply({ error: "上一次相同请求超时未完成，请重新提交。", retryable: true }, 409);
    }
    return reply({ error: "相同请求正在生成，请稍候再试。", retryable: true, retryAfterSeconds: 5 }, 409);
  }
  if (row.status === "succeeded" && row.result) {
    try {
      const stored=JSON.parse(row.result);
      const items=Array.isArray(stored)?stored:stored?.items;
      const qualityAudit=Array.isArray(stored)?[]:Array.isArray(stored?.qualityAudit)?stored.qualityAudit:[];
      if(!Array.isArray(items))throw new Error("invalid stored result");
      return {
        cached: true,
        items,
        qualityAudit,
        model: row.model,
        elapsedMs: row.elapsed_ms,
        generatedAt: row.created_at,
        reviewStatus: "pending",
        promptVersion: items.some((item:any)=>item.sourceJobId)?"grounded-v1":"ai-topic-v1",
      };
    } catch {
      return reply({ error: "历史生成结果无法读取，请重新提交。", retryable: true }, 503);
    }
  }
  return reply({ error: `该请求上次生成失败：${row.error || "未知原因"} 请重新提交。`, retryable: true, deduplicated: true }, 409);
}

// Owner-scoped job status; no raw responses, question text, or provider keys.
async function jobProgress(userId:string,id:string) {
  const db=adminDb();
  const job=await db.prepare("SELECT status,error,elapsed_ms,updated_at FROM ai_question_jobs WHERE id=? AND owner_id=?").bind(id,userId).first<{status:string;error:string|null;elapsed_ms:number|null;updated_at:string}>();
  const usage=await db.prepare("SELECT request_id,status,currency,estimated_cost_micros,elapsed_ms FROM ai_usage_events WHERE user_id=? AND task='question-generation' AND request_id IN (?,?)").bind(userId,id,id+"-audit").all<{request_id:string;status:string;currency:string;estimated_cost_micros:string|null;elapsed_ms:number|null}>();
  const generation=usage.results.find(row=>row.request_id===id);
  const audit=usage.results.find(row=>row.request_id===id+"-audit");
  const expired=job?.status==="pending" && Date.now()-Date.parse(job.updated_at)>AI_GENERATION_LIMITS.requestTimeoutSeconds*1000;
  const stage=!job?"waiting":expired?"interrupted":job.status==="succeeded"?"complete":job.status==="failed"?"failed":audit?"auditing":generation?.status==="success"?"validating":"generating";
  return {stage,recordedCalls:usage.results.length,failedCalls:usage.results.filter(row=>row.status==="error").length,unconfirmedCalls:usage.results.filter(row=>row.status==="unknown").length,elapsedMs:job?.elapsed_ms??null,error:job?.status==="failed"?job.error:null,calls:usage.results.map(row=>({stage:row.request_id===id?"generation":"audit",status:row.status,currency:row.currency,estimatedCostMicros:row.estimated_cost_micros,elapsedMs:row.elapsed_ms}))};
}

export async function questionStatus(request: Request) {
  try {
    const user=principal(request);
    const requestId=new URL(request.url).searchParams.get("requestId");
    if(requestId!==null){
      if(!REQUEST_ID_PATTERN.test(requestId))return reply({error:"请求编号无效。"},400);
      const id=await jobId(user.id,requestId),progress=await jobProgress(user.id,id);
      if(new URL(request.url).searchParams.get("result")!=="1")return reply(progress);
      // Read-only recovery: no new model call or quota mutation.
      if(progress.stage!=="complete")return reply({progress,items:null});
      const row=await adminDb().prepare("SELECT request_hash,status,result,model,elapsed_ms,created_at FROM ai_question_jobs WHERE id=? AND owner_id=?").bind(id,user.id).first<{request_hash:string;status:string;result:string|null;model:string;elapsed_ms:number;created_at:string}>();
      if(!row)return reply({progress,items:null});
      const cached=replay(row,row.request_hash);
      if(cached instanceof Response)return cached;
      return reply({...cached,progress,requestId,deduplicated:true});
    }
    let ready = false;
    let model = "";
    let endpointHost = "";
    try {
      const {provider,url} = await studyAIProvider('question-generation');
      ready = true;
      model = provider.model;
      endpointHost = new URL(url).hostname;
    } catch { /* The status endpoint remains usable without a default Provider. */ }
    return reply({
      ready,
      model,
      endpointHost,
      subjects: AI_SUBJECTS.map((subject) => ({
        id: subject,
        types: AI_TYPES[subject].map((type) => ({ id: type.id, label: type.label, counts: AI_COUNTS[type.id].options })),
      })),
      difficulties: AI_DIFFICULTIES,
      limits: {
        maxCountPerRequest: AI_GENERATION_LIMITS.maxCountPerRequest,
        maxPerWindow: AI_GENERATION_LIMITS.maxPerWindow,
        windowSeconds: AI_GENERATION_LIMITS.windowSeconds,
        maxPerDay: AI_GENERATION_LIMITS.maxPerDay,
      },
      message: ready ? "AI 专题出题已就绪" : "请管理员在后台配置默认 Provider 和模型。",
    });
  } catch (error) {
    return fail(error);
  }
}

export async function submitQuestions(request: Request) {
  try {
    const user = principal(request);
    sameOrigin(request);
    if (!request.headers.get("Content-Type")?.includes("application/json")) return reply({ error: "请使用 JSON 格式。" }, 415);
    let body: any;
    try {
      body = JSON.parse(await readLimitedText(request, 8000));
    } catch (error) {
      if (error instanceof AccessError) return fail(error);
      return reply({ error: "请求格式不正确。" }, 400);
    }
    return await executeQuestions(user,body,request);
  } catch(error) {
    return fail(error);
  }
}

export async function executeQuestions(user:Principal,body:any,request?:Request) {
  const started=Date.now();
  let inserted=false;
  let id="";
  try {
    if (!body || typeof body !== "object" || Array.isArray(body)) return reply({ error: "请求格式不正确。" }, 400);
    if (typeof body.requestId !== "string" || !REQUEST_ID_PATTERN.test(body.requestId)) {
      return reply({ error: "缺少或无效的请求编号，请刷新页面后重试。", retryable: true }, 400);
    }
    const plan = generationPlan({
      subject: body.subject,
      topic: body.topic,
      difficulty: body.difficulty,
      type: body.type,
      count: body.count, focus: body.focus, words: body.words,
    });
    const selection=body.ground!==undefined?groundSelection(body.ground):null;
    if(body.action==="preview"&&!selection)return reply({error:"请选择材料。"},400);
    if(selection&&!request)return reply({error:"请在组卷工作台预览并确认材料。"},400);
    const sources=selection&&request?await loadGroundSources(request,user.id,selection):null;
    const groundTarget=selection?await studyAIProvider('question-generation'):null;
    const destination=groundTarget?{host:new URL(groundTarget.url).hostname,model:groundTarget.provider.model}:null;
    const fingerprint=groundTarget&&sources?await groundFingerprint({user:user.id,plan,selection,sources,provider:groundTarget.provider.id,revision:groundTarget.provider.revision,destination}):null;
    if(body.action==="preview")return reply({sources,plan,destination,fingerprint});
    if(selection&&(body.confirm!==true||body.fingerprint!==fingerprint))return reply({error:"材料、题型或模型配置已变化，请重新预览并确认。"},409);
    const requestHash = await textHash(JSON.stringify(selection?{plan,fingerprint}:plan));
    id = await jobId(user.id, body.requestId);
    const db = adminDb();
    const prior = await db.prepare("SELECT * FROM ai_question_jobs WHERE id=? AND owner_id=?").bind(id, user.id).first<any>();
    if (prior) {
      const cached = replay(prior, requestHash);
      if (cached instanceof Response) {
        const data=await cached.json() as Record<string,unknown>;
        return reply({...data,progress:await jobProgress(user.id,id).catch(()=>null)},cached.status);
      }
      return reply({ ...cached, progress:await jobProgress(user.id,id).catch(()=>null), requestId: body.requestId, deduplicated: true, quota: quotaPayload(await quotaFor(user.id, Date.now())) });
    }

    const now = Date.now();
    const quota = await quotaFor(user.id, now);
    if (!quota.allowed) return quotaRejected(quota);

    const target = groundTarget||await studyAIProvider('question-generation');
    const {provider} = target;
    const stamp = new Date(now).toISOString();
    try {
      const result = await db
        // Check and reserve in one database write so simultaneous tabs share one cap.
        .prepare(`INSERT INTO ai_question_jobs(id,owner_id,request_hash,status,model,created_at,updated_at)
          SELECT ?,?,?,'pending',?,?,?
          WHERE (SELECT COUNT(*) FROM ai_question_jobs WHERE owner_id=? AND created_at>?)<?
            AND (SELECT COUNT(*) FROM ai_question_jobs WHERE owner_id=? AND created_at>?)<?`)
        .bind(id,user.id,requestHash,provider.model,stamp,stamp,
          user.id,new Date(now-AI_GENERATION_LIMITS.windowSeconds*1000).toISOString(),AI_GENERATION_LIMITS.maxPerWindow,
          user.id,new Date(now-AI_GENERATION_LIMITS.dailySeconds*1000).toISOString(),AI_GENERATION_LIMITS.maxPerDay)
        .run();
      if (!result.meta.changes) {
        const concurrent = await db.prepare("SELECT * FROM ai_question_jobs WHERE id=? AND owner_id=?").bind(id, user.id).first<any>();
        if (concurrent) {
          const cached = replay(concurrent, requestHash);
          if (cached instanceof Response) return cached;
          return reply({ ...cached, progress:await jobProgress(user.id,id).catch(()=>null), requestId: body.requestId, deduplicated: true, quota: quotaPayload(quota) });
        }
        const latestQuota=await quotaFor(user.id,now);
        if(!latestQuota.allowed)return quotaRejected(latestQuota);
        return reply({error:"无法创建出题任务，请稍后重试。",retryable:true},503);
      }
    } catch {
      const concurrent = await db.prepare("SELECT * FROM ai_question_jobs WHERE id=? AND owner_id=?").bind(id, user.id).first<any>();
      if (concurrent) return reply({ error: "相同请求正在生成，请稍候再试。", retryable: true, retryAfterSeconds: 5 }, 409);
      return reply({ error: "无法创建出题任务，请稍后重试。", retryable: true }, 503);
    }
    inserted = true;

    const items = await runStudyAI(target,user,id,"question-generation",[
      {role:"system",content:sources?groundedPrompt(promptFor(plan)):promptFor(plan)},
      {role:"user",content:JSON.stringify({subject:plan.subject,type:plan.type.id,topic:plan.topic,difficulty:plan.difficulty,count:plan.count,...(sources?{sources:modelGroundSources(sources)}:{})})},
    ],text => sources?parseGroundedGeneration(text,plan,sources,id):parseGeneration(text,plan),{
      since:new Date(now-AI_GENERATION_LIMITS.dailySeconds*1000).toISOString(),
      limit:AI_GENERATION_LIMITS.maxPerDay,
    },{template:sources?"grounded-question-v1":"topic-question-v1",output:{kind:"question-job",id},
      sources:sources?.map(({kind,id,version})=>({kind:kind==="private"?"note":kind==="text"?"document":kind,id,revision:version}))});
    // The second call is independently billed and remains inside the existing daily usage cap.
    let qualityAudit:ReturnType<typeof checkAudit>=[];
    if(["英语","语文","数学"].includes(plan.subject)){
      checkExamQuality(items);
      try {
        qualityAudit=await runStudyAI(target,user,id+"-audit","question-generation",[
          {role:"system",content:auditSystem},{role:"user",content:auditInput(items)},
        ],text=>checkAudit(text,items),{
          since:new Date(now-AI_GENERATION_LIMITS.dailySeconds*1000).toISOString(),
          limit:AI_GENERATION_LIMITS.maxPerDay,
        },{template:"question-audit-v1",source:{kind:"question-job",id}});
      } catch(error) {
        const reason=error instanceof AccessError ? error.message : "审题服务未返回可用结果。";
        throw new AccessError(`独立审题未完成：${reason} 本次未保存题目。`,422);
      }
    }
    if(selection&&sources&&request){const current=await loadGroundSources(request,user.id,selection);if(await groundFingerprint(current)!==await groundFingerprint(sources))throw new AccessError("生成期间材料已变化，请重新预览。",409);}
    const elapsedMs = Date.now() - started;
    const generatedAt = new Date().toISOString();
    await finish(id, user.id, "succeeded", { result: JSON.stringify({schema:1,items,qualityAudit}), elapsedMs, model: provider.model });
    const progress=await jobProgress(user.id,id).catch(()=>null);
    return reply({
      items,
      qualityAudit,
      progress,
      model: provider.model,
      provider: provider.name,
      generatedAt,
      elapsedMs,
      reviewStatus: "pending",
      promptVersion: sources?"grounded-v1":"ai-topic-v1",
      requestId: body.requestId,
      deduplicated: false,
      quota: quotaPayload(quota),
    });
  } catch (error) {
    if (inserted && id) {
      await finish(id, user.id, "failed", { error: error instanceof BankContractError || error instanceof AccessError ? error.message : "AI 出题未完成，请重试。", elapsedMs: Date.now() - started }).catch(() => undefined);
    }
    if(inserted&&id){
      const progress=await jobProgress(user.id,id).catch(()=>null);
      const message=error instanceof BankContractError||error instanceof AccessError?error.message:"AI 出题未完成，本次未保存任何题目，可重试。";
      return reply({error:message,progress,retryable:true},error instanceof BankContractError?400:error instanceof AccessError?error.status:503);
    }
    if (error instanceof BankContractError) return reply({ error: error.message }, 400);
    if (error instanceof AccessError) return fail(error);
    return reply({ error: "AI 出题未完成，本次未保存任何题目，可重试。", retryable: true }, 503);
  }
}

async function finish(id: string, userId: string, status: "succeeded" | "failed", data: { result?: string; error?: string; elapsedMs: number; model?: string }) {
  await adminDb()
    .prepare("UPDATE ai_question_jobs SET status=?, result=?, error=?, elapsed_ms=?, model=COALESCE(?,model), updated_at=? WHERE id=? AND owner_id=?")
    .bind(status, data.result ?? null, data.error ?? null, data.elapsedMs, data.model ?? null, new Date().toISOString(), id, userId)
    .run();
}
