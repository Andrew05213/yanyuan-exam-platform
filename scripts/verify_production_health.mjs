import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {readFileSync,readdirSync} from "node:fs";
import path from "node:path";
const require=createRequire(import.meta.url);
const {Miniflare}=require(createRequire(require.resolve("wrangler")).resolve("miniflare"));
const root=path.resolve(import.meta.dirname,".."),server=path.join(root,"dist/server");
const files=readdirSync(server,{recursive:true}).filter(f=>/\.(m?js)$/.test(f)&&f!=="index.js");
const mf=new Miniflare({modules:[{type:"ESModule",path:path.join(server,"index.js")},...files.map(f=>({type:"ESModule",path:path.join(server,f)}))],modulesRoot:server,compatibilityDate:"2026-05-15",compatibilityFlags:["nodejs_compat"],d1Databases:["DB"],r2Buckets:["BUCKET"]});
async function health(){
 const response=await mf.dispatchFetch("https://study.test/api/health",{headers:{"Cache-Control":"no-cache"}});
 return {status:response.status,cache:response.headers.get("cache-control"),body:await response.json()};
}
try{
 const db=await mf.getD1Database("DB");
 for(const file of readdirSync(path.join(root,"drizzle")).filter(f=>f.endsWith(".sql")).sort()){
  for(const sql of readFileSync(path.join(root,"drizzle",file),"utf8").split("--> statement-breakpoint").map(s=>s.trim()).filter(Boolean))await db.prepare(sql).run();
 }
 const unseen=await health();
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
 const past="2020-01-01T00:00:00.000Z";
 await db.prepare("UPDATE worker_runtime_heartbeat SET completed_at=?,updated_at=? WHERE id=1").bind(past,past).run();
 assert.equal((await health()).body.checks.scheduler,"stale");
 await db.prepare("UPDATE worker_runtime_heartbeat SET status='failed',error_code='task_scan_failed' WHERE id=1").run();
 assert.equal((await health()).body.checks.scheduler,"failed");
 await db.prepare("DROP TABLE worker_runtime_heartbeat").run();
 const missing=await health();
 assert.equal(missing.status,503);
 assert.equal(missing.body.checks.database,"ok");
 assert.equal(missing.body.checks.schema,"missing");
 assert.equal(missing.body.checks.scheduler,"migration_missing");
 console.log("PASS: health endpoint checks D1, required migrations, scheduled Worker success, stale/failed cron and minimal public output.");
}finally{await mf.dispose();}
