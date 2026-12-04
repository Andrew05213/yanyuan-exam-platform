const configured=process.env.WACHI_PRODUCTION_URL||process.argv[2];
if(!configured){
 console.error("Set WACHI_PRODUCTION_URL to the deployed HTTPS origin, then run pnpm verify:production.");
 process.exit(2);
}
let endpoint;
try{
 const base=new URL(configured);
 if(base.protocol!=="https:"&&!["localhost","127.0.0.1"].includes(base.hostname))throw new Error("production URL must use HTTPS");
 endpoint=new URL("/api/health",base);
}catch(error){
 console.error("Invalid WACHI_PRODUCTION_URL: "+error.message);
 process.exit(2);
}
try{
 const response=await fetch(endpoint,{headers:{Accept:"application/json"},signal:AbortSignal.timeout(12000),cache:"no-store"});
 const payload=await response.json();
 console.log(JSON.stringify({endpoint:endpoint.origin, httpStatus:response.status, checks:payload.checks, scheduler:payload.scheduler},null,2));
 if(!response.ok||payload.ok!==true||payload.checks?.database!=="ok"||payload.checks?.schema!=="ok"||payload.checks?.scheduler!=="ok"){
  console.error("Production acceptance failed. Check the D1 migrations, DB binding and Worker Cron trigger.");
  process.exit(1);
 }
 console.log("PASS: production database, required schema and recent scheduled Worker execution are healthy.");
}catch(error){
 console.error("Production health request failed: "+error.message);
 process.exit(1);
}
