import { checkPageIdentity } from "../lib/page-identity";
import handler from "vinext/server/fetch-handler";
import { runWithConnectorBinding } from "../lib/connector-context";
import {runDueTasks} from "../lib/workspace-tasks";
import type { ConnectorBinding } from "../lib/connector-contract.mjs";

async function runScheduledTick(db:D1Database,scheduledTime:number,cron:string){
  const runId=crypto.randomUUID(),startedAt=new Date(scheduledTime).toISOString();
  await db.prepare(`INSERT INTO worker_runtime_heartbeat(id,run_id,scheduled_at,completed_at,cron,status,error_code,updated_at)
   VALUES(1,?,?,NULL,?,'running',NULL,?)
   ON CONFLICT(id) DO UPDATE SET run_id=excluded.run_id,scheduled_at=excluded.scheduled_at,completed_at=NULL,
   cron=excluded.cron,status='running',error_code=NULL,updated_at=excluded.updated_at`).bind(runId,startedAt,cron,startedAt).run();
  try{
    await runDueTasks(db,scheduledTime);
    const completedAt=new Date().toISOString();
    await db.prepare("UPDATE worker_runtime_heartbeat SET status='succeeded',completed_at=?,error_code=NULL,updated_at=? WHERE id=1 AND run_id=?").bind(completedAt,completedAt,runId).run();
  }catch(error){
    const completedAt=new Date().toISOString();
    await db.prepare("UPDATE worker_runtime_heartbeat SET status='failed',completed_at=?,error_code='task_scan_failed',updated_at=? WHERE id=1 AND run_id=?").bind(completedAt,completedAt,runId).run().catch(()=>undefined);
    throw error;
  }
}

const worker = {
  scheduled(controller:ScheduledController, env:Cloudflare.Env, ctx:ExecutionContext) {
    if(env.DB) ctx.waitUntil(runScheduledTick(env.DB,controller.scheduledTime,controller.cron||"unspecified"));
  },
  fetch(request: Request, env: Cloudflare.Env, ctx: ExecutionContext<{ CONNECTORS?: ConnectorBinding }>) {
    const changed = checkPageIdentity(request);
    if (changed) return changed;
    let binding = ctx.props?.CONNECTORS;
    // Local preview emulates the same request-scoped capability. This branch and
    // the auxiliary service binding are absent from production builds.
    if (import.meta.env.DEV && !binding && env.CONNECTORS) {
      const preview = env.CONNECTORS;
      const expiresAt = Date.now() + 60_000;
      binding = {
        async getContext() {
          if (Date.now() >= expiresAt) return { status: "request_context_expired" };
          return preview.getContext?.() ?? { status: "binding_unavailable" };
        },
        async invoke(connectorId, actionName, args) {
          if (Date.now() >= expiresAt) {
            return { status: "request_context_expired", message: "This request has expired. Please try again." };
          }
          return preview.invoke(connectorId, actionName, args);
        },
      };
    }
    return runWithConnectorBinding(binding, () => handler.fetch(request, env, ctx));
  },
};

export default worker;
