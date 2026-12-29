import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {readFileSync,readdirSync} from "node:fs";
import path from "node:path";
const require=createRequire(import.meta.url);
const {Miniflare}=require(createRequire(require.resolve("wrangler")).resolve("miniflare"));
const root=path.resolve(import.meta.dirname,".."),server=path.join(root,"dist/server");
const files=readdirSync(server,{recursive:true}).filter(f=>/\.(m?js)$/.test(f)&&f!=="index.js");
const mf=new Miniflare({cf:false,outboundService:()=>new Response(null,{status:403}),modules:[{type:"ESModule",path:path.join(server,"index.js")},...files.map(f=>({type:"ESModule",path:path.join(server,f)}))],modulesRoot:server,compatibilityDate:"2026-05-15",compatibilityFlags:["nodejs_compat"],d1Databases:["DB"],r2Buckets:["BUCKET"]});
async function health(diagnostic=false){
 const response=await mf.dispatchFetch("https://study.test/api/health"+(diagnostic?"?diagnostics=release":""),{headers:{"Cache-Control":"no-cache"}});
 return {status:response.status,cache:response.headers.get("cache-control"),body:await response.json()};
}
async function probe(status, basic, review, research, scheduler){
 const result=await health(true);
 assert.match(result.cache,/no-store/);
 assert.equal(result.status,status,JSON.stringify(result.body));
 assert.equal(result.body.ok,status===200);
 assert.deepEqual(result.body.release,{basic,review,research});
 assert.equal(result.body.checks.scheduler,scheduler);
 assert.deepEqual(Object.keys(result.body).sort(),["checks","ok","release","scheduler"]);
}
try{
 const db=await mf.getD1Database("DB");
 await probe(503,"missing","different","different","migration_missing");
 for(const file of readdirSync(path.join(root,"drizzle")).filter(f=>f.endsWith(".sql")).sort()){
  const parts=readFileSync(path.join(root,"drizzle",file),"utf8").split("--> statement-breakpoint").map(s=>s.trim()).filter(Boolean);
  for(const [index,sql] of parts.entries()){
   await db.prepare(sql).run();
   if(file.startsWith("0036")&&index===0)await probe(503,"ok","different","different","not_seen");
   if(file.startsWith("0038")&&index===parts.length-3)await probe(503,"ok","matched","different","not_seen");
  }
  if(file.startsWith("0035"))await probe(503,"ok","different","different","not_seen");
  if(file.startsWith("0036")||file.startsWith("0037"))await probe(503,"ok","matched","different","not_seen");
 }
 await probe(503,"ok","matched","matched","not_seen");
 const unseen=await health();
 assert.ok(!("release" in unseen.body));
 assert.equal(unseen.status,503);
 assert.equal(unseen.body.checks.database,"ok");
 assert.equal(unseen.body.checks.schema,"ok");
 assert.equal(unseen.body.checks.scheduler,"not_seen");
 assert.match(unseen.cache,/no-store/);
 const worker=await mf.getWorker();
 const run=await worker.scheduled({scheduledTime:Date.now(),cron:"*/15 * * * *"});
 assert.equal(run.outcome,"ok");
 const healthy=await health();
 assert.equal(healthy.status,200,JSON.stringify(healthy.body));
 assert.equal(healthy.body.ok,true);
 assert.deepEqual(healthy.body.checks,{database:"ok",schema:"ok",scheduler:"ok"});
 assert.equal(healthy.body.scheduler.cron,"*/15 * * * *");
 assert.ok(healthy.body.scheduler.lastCompletedAt);
 assert.equal("ownerId" in healthy.body,false);
 assert.equal("error" in healthy.body,false);
 await probe(200,"ok","matched","matched","ok");
 // A successful Cron must not hide a missing or incorrect index/trigger.
 await db.prepare("DROP INDEX study_review_reschedules_source_idx").run();
 assert.equal((await health()).status,200);
 await probe(503,"ok","different","matched","ok");
 await db.prepare("CREATE INDEX study_review_reschedules_source_idx ON study_review_reschedules(source_id,user_id)").run();
 await probe(503,"ok","different","matched","ok");
 await db.prepare("DROP INDEX study_review_reschedules_source_idx").run();
 const original=readFileSync(path.join(root,"drizzle","0036_study_review_sources.sql"),"utf8");
 await db.prepare(original.split("--> statement-breakpoint")[1].trim()).run();
 const trigger=await db.prepare("SELECT sql FROM sqlite_master WHERE type='trigger' AND name='research_delta_state'").first();
 await db.prepare("DROP TRIGGER research_delta_state").run();
 await db.prepare("CREATE TRIGGER research_delta_state AFTER UPDATE ON research_projects BEGIN SELECT 1; END").run();
 await probe(503,"ok","matched","different","ok");
 await db.prepare("DROP TRIGGER research_delta_state").run();
 await db.prepare(trigger.sql).run();
 await probe(200,"ok","matched","matched","ok");
 await db.prepare("UPDATE worker_runtime_heartbeat SET status='running' WHERE id=1").run();
 await probe(503,"ok","matched","matched","running");
 await db.prepare("UPDATE worker_runtime_heartbeat SET status='succeeded' WHERE id=1").run();
 const past="2020-01-01T00:00:00.000Z";
 await db.prepare("UPDATE worker_runtime_heartbeat SET completed_at=?,updated_at=? WHERE id=1").bind(past,past).run();
 assert.equal((await health()).body.checks.scheduler,"stale");
 await probe(503,"ok","matched","matched","stale");
 await db.prepare("UPDATE worker_runtime_heartbeat SET status='failed',error_code='task_scan_failed' WHERE id=1").run();
 assert.equal((await health()).body.checks.scheduler,"failed");
 await probe(503,"ok","matched","matched","failed");
 await db.prepare("DROP TABLE worker_runtime_heartbeat").run();
 await probe(503,"missing","matched","matched","migration_missing");
 const missing=await health();
 assert.equal(missing.status,503);
 assert.equal(missing.body.checks.database,"ok");
 assert.equal(missing.body.checks.schema,"missing");
 assert.equal(missing.body.checks.scheduler,"migration_missing");
 console.log("PASS: release diagnostics separate basic schema, 0036 and 0037/38 definitions from Cron without relaxing HTTP failures.");
 console.log("PASS: health endpoint checks D1, required migrations, scheduled Worker success, stale/failed cron and minimal public output.");
}finally{await mf.dispose();}
