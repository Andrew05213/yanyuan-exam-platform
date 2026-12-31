import {verifyEconomy} from './browser-economy.mjs'
import {checkGuestStudy} from './browser-guest-study.mjs'
import {checkSchoolStudio} from './browser-school-studio.mjs'
import {checkWritingWorkspace} from './browser-writing-workspace.mjs'
import {checkMistakeLibrary} from './browser-mistake-library.mjs'
import {checkOralWorkspace} from './browser-oral-workspace.mjs'
import {checkSessionBoundary} from './browser-session-boundary.mjs'
import {checkLegacyReading} from './browser-legacy-reading.mjs'
import {checkShell} from './browser-shell.mjs'
import {checkPlanning} from './browser-planning.mjs'
import {checkResults} from './browser-results.mjs'
import {checkExamImport} from './browser-exam-import.mjs'
import {checkWritten} from './browser-written.mjs'
import {checkReview} from './browser-review.mjs'
import {checkResearchTraining} from './browser-research-training.mjs'
import {checkLiteratureTrails} from './browser-literature-trails.mjs'
import {checkQuestionRecovery} from './browser-question-recovery.mjs'
import {verifyRelease} from './browser-release.mjs'
import {verifyAdminSession} from './browser-admin-session.mjs'
import {verifyResearchHome} from './browser-research-home.mjs'
import {verifyAtlasEvidence} from './browser-atlas-evidence.mjs'
import {verifyNoteEvidence} from './browser-note-evidence.mjs'
import {verifyIntake} from './browser-intake.mjs'
import {verifyProjectDirectory} from './browser-projects.mjs'
import {verifyParallelDesk} from './browser-parallel.mjs'
import {verifyEditionDesk} from './browser-editions.mjs'
import {verifyAdmissionRecovery} from './browser-admissions.mjs'
// Run with Chromium installed, against the compiled worker and an empty private D1.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {randomBytes} from 'node:crypto';
import {createServer} from 'node:http';
import {createRequire} from 'node:module';
import {readdirSync,readFileSync,mkdtempSync} from 'node:fs';
import {rm,mkdir,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
const require=createRequire(import.meta.url);
const wr=createRequire(require.resolve('wrangler')),{Miniflare}=require(wr.resolve('miniflare')),{MockAgent}=require(wr.resolve('undici'));
const mock=new MockAgent();mock.disableNetConnect();
const state={researchCalls:0,guestMode:false,switchedResearch:false,questionCalls:0,questionPostAttempts:0,interruptedQuestionResponses:0,dropNextQuestionResponse:false}
const researchRequests=[],guestApiRequests=[]
function fakeQuestion(result){
 mock.get('https://api.deepseek.com').intercept({path:'/chat/completions',method:'POST'}).reply(()=>{
  state.questionCalls++;
  return {statusCode:200,data:JSON.stringify({choices:[{finish_reason:'stop',message:{content:JSON.stringify(result)}}],usage:{prompt_tokens:55,completion_tokens:20}})};
 });
}
function fakeResearch(result){mock.get('https://api.deepseek.com').intercept({path:'/chat/completions',method:'POST'}).reply(()=>{state.researchCalls++;return {statusCode:200,data:JSON.stringify({choices:[{finish_reason:'stop',message:{content:JSON.stringify(result)}}],usage:{prompt_tokens:100,prompt_cache_hit_tokens:40,completion_tokens:20}})};});}
const server=path.resolve('dist/server');
const modules=['index.js',...readdirSync(server,{recursive:true}).filter(f=>/\.m?js$/.test(f)&&f!=='index.js')];
const mf=new Miniflare({cf:false,modules:modules.map(f=>({type:'ESModule',path:path.join(server,f)})),modulesRoot:server,compatibilityDate:'2026-05-15',compatibilityFlags:['nodejs_compat'],d1Databases:['DB'],r2Buckets:['BUCKET'],bindings:{ADMIN_USER_IDS:'qa-browser-admin',AI_CREDENTIALS_ENCRYPTION_KEY:randomBytes(32).toString('base64')},fetchMock:mock});
const userdir=mkdtempSync(path.join(tmpdir(),'admissions-chrome-'));
let chrome,socket,browserWs;
const ownProcessGroup=process.platform!=='win32';
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const running=()=>chrome?.pid&&chrome.exitCode===null&&chrome.signalCode===null;
async function waitForExit(ms){
 const end=Date.now()+ms;while(running()&&Date.now()<end)await sleep(100);return !running();
}
function signalBrowser(signal){
 if(!chrome?.pid)return;
 try{if(ownProcessGroup)process.kill(-chrome.pid,signal);else if(running())chrome.kill(signal);}catch(e){if(e.code!=='ESRCH')throw e;}
}
async function closeBrowser(){
 // Request a clean shutdown of the browser, not merely the page target.
 if(running()&&browserWs){
  const control=new WebSocket(browserWs);
  control.addEventListener('open',()=>control.send(JSON.stringify({id:1,method:'Browser.close'})),{once:true});
  control.addEventListener('error',()=>{}, {once:true});
  try{await waitForExit(5000);}finally{control.close();}
 }
 // Chromium renderers and helpers can outlive the parent. Signal only the
 // isolated group we created, never unrelated browser processes.
 signalBrowser('SIGTERM');await waitForExit(3000);await sleep(300);
 signalBrowser('SIGKILL');if(!await waitForExit(3000))throw Error('Chromium did not exit after shutdown');
}

const loadedAssets=[],moduleRequests=[],failOnce=new Set();
const app=createServer(async(req,res)=>{
 try{
  const url=new URL(req.url,'http://'+req.headers.host);
  if(["/admissions.js","/library-center.js","/project-workbench.js","/research-projects.js","/knowledge-graph.js","/references.js","/deep-research.js","/research-results.js","/exam-import-parser.js","/exam-pdf.js","/exam-imports.js"].includes(url.pathname)){
   moduleRequests.push(url.pathname);
   if(failOnce.delete(url.pathname)){res.writeHead(503);res.end();return;}
  }
  if(['/bank.json','/schools.json','/workflows.json','/difficulty.json','/exam-standards.json'].includes(url.pathname)){
   loadedAssets.push(url.pathname);
   if(failOnce.delete(url.pathname)){res.writeHead(503);res.end();return;}
  }
  if(url.pathname.startsWith('/api/')){
   const chunks=[];for await(const chunk of req)chunks.push(chunk);
   const identity=state.guestMode?{}:state.switchedResearch?{'oai-authenticated-user-id':'browser-another'}:{'oai-authenticated-user-id':'browser-fixture','oai-authenticated-user-email':'browser-fixture@qa.invalid'};
   if(state.guestMode)guestApiRequests.push([req.method,url.pathname]);
   const r=await mf.dispatchFetch(url.href,{method:req.method,headers:{...req.headers,...identity},body:chunks.length?Buffer.concat(chunks):undefined});
   if(['/api/literature/entries','/api/humanities','/api/global-search'].includes(url.pathname))researchRequests.push({path:url.pathname,expected:req.headers['x-hezhi-session'],status:r.status})
   if(state.pendingArchive && req.method==='GET' && url.pathname==='/api/humanities' && url.searchParams.get('archive')==='1'){
    await state.pendingArchive
   }
   if(url.pathname==='/api/ai-questions'&&req.method==='POST'){
    state.questionPostAttempts++;
    if(state.dropNextQuestionResponse){
     assert.equal(r.status,200,'the worker must first store the real result');
     await r.arrayBuffer();
     state.dropNextQuestionResponse=false;
     state.interruptedQuestionResponses++;
     res.writeHead(504,{'Content-Type':'text/plain'});
     res.end('Isolated test: the upstream response was lost at the gateway.');
     return;
    }
   }
   res.writeHead(r.status,Object.fromEntries(r.headers));res.end(Buffer.from(await r.arrayBuffer()));return;
  }
  const file=path.resolve('dist/client','.'+(['/literature','/humanities','/reading-notes'].includes(url.pathname)?'/literature-app/index.html':url.pathname==='/'?'/index.html':url.pathname));
  if(!file.startsWith(path.resolve('dist/client')+path.sep))throw Error();
  const bytes=readFileSync(file);
  res.setHeader('Content-Type',({'.js':'text/javascript','.css':'text/css','.json':'application/json','.html':'text/html','.svg':'image/svg+xml'})[path.extname(file)]??'application/octet-stream');
  res.end(bytes);
 }catch{res.writeHead(404);res.end();}
});
try{
 const db=await mf.getD1Database('DB');
 for(const f of readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort())
  for(const sql of readFileSync('drizzle/'+f,'utf8').split('--> statement-breakpoint').map(s=>s.trim()).filter(Boolean))await db.prepare(sql).run();
 await db.prepare("INSERT INTO entries(user_id,id,title,content,status,updated_at) VALUES(?,?,?,?,?,?)").bind('browser-fixture','research-fixture','Research fixture','fixture 物哀 evidence','在读',new Date().toISOString()).run();
 async function admin(body){const r=await mf.dispatchFetch('https://study.test/api/admin/providers',{method:'POST',headers:{'oai-authenticated-user-id':'qa-browser-admin','oai-authenticated-user-email':'qa-browser-admin@qa.invalid','Content-Type':'application/json','Origin':'https://study.test'},body:JSON.stringify(body)});const d=await r.json();assert.equal(r.status,200,JSON.stringify(d));return d;}
 const provider=(await admin({name:'Browser mock',protocol:'openai-compatible',baseUrl:'https://api.deepseek.com',model:'qa-browser',currency:'USD',enabled:true,apiKey:'qa-browser-secret',inputPrice:'2',cachedInputPrice:'0.5',outputPrice:'8'})).provider;
 await admin({action:'select-default',id:provider.id,expectedRevision:provider.revision});
 app.listen(0,'127.0.0.1');await once(app,'listening');
 const base='http://127.0.0.1:'+app.address().port;
 chrome=spawn(process.env.CHROME_BIN||'chromium',['--headless','--no-sandbox','--disable-dev-shm-usage','--disable-breakpad','--disable-crash-reporter','--no-first-run','--disable-background-networking','--remote-debugging-port=0','--user-data-dir='+userdir,'about:blank'],{stdio:['ignore','ignore','pipe'],detached:ownProcessGroup});
 const ws=await new Promise((resolve,reject)=>{
  let log='';chrome.on('error',reject);chrome.on('exit',()=>reject(Error('Chromium exited: '+log.slice(-4000))));
  chrome.stderr.on('data',buf=>{log+=buf;const match=log.match(/DevTools listening on (ws:\/\/[^\s]+)/);if(match)resolve(match[1]);});
 });
 browserWs=ws;
 const [page]=await (await fetch('http://'+new URL(ws).host+'/json/list')).json();
 socket=new WebSocket(page.webSocketDebuggerUrl);await once(socket,'open');
 let serial=0;const pending=new Map();
 const failPending=message=>{
  for(const task of pending.values())task.reject(Error(message+' during '+task.method))
 }
 socket.onclose=()=>failPending('Chromium debugging socket closed')
 socket.onmessage=({data})=>{
  const r=JSON.parse(data)
  if(r.method==='Inspector.targetCrashed')failPending('Chromium renderer crashed')
  if(r.id)pending.get(r.id)?.resolve(r)
 }
 async function send(method,params={}){
  if(socket.readyState!==WebSocket.OPEN)throw Error('Chromium connection unavailable for '+method)
  const id=++serial
  let timer
  try{
   const r=await new Promise((resolve,reject)=>{
    pending.set(id,{method,resolve,reject})
    timer=setTimeout(()=>reject(Error('Chromium command timed out: '+method)),60000)
    socket.send(JSON.stringify({id,method,params}))
   })
   if(r.error)throw Error(r.error.message)
   return r.result
  }finally{
   clearTimeout(timer)
   pending.delete(id)
  }
 }
 async function js(expression,userGesture=false){const r=await send('Runtime.evaluate',{expression,returnByValue:true,userGesture});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description);return r.result.value;}
 async function until(expr,attempts=120){for(let i=0;i<attempts;i++){try{if(await js(expr))return;}catch(e){if(!/Inspected target navigated or closed|Execution context was destroyed|Cannot find context with specified id/.test(String(e.message)))throw e;}await new Promise(r=>setTimeout(r,100));}throw Error('Timed out: '+expr+' '+await js('document.body.innerText.slice(-900)'));}
 // This uses a real anonymous session served by the worker, not a fake login flag.
 // Optional local screenshots from this isolated fixture only. Nothing is uploaded.
 async function screenshot(name){
  const folder=process.env.STUDY_SCREENSHOTS
  if(!folder)return
  if(!/^[a-z0-9-]+$/.test(name))throw Error('Invalid test screenshot name')
  const target=path.resolve(folder)
  await mkdir(target,{recursive:true})
  await send('Runtime.evaluate',{expression:'document.fonts.ready.then(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true)))))',awaitPromise:true})
  const {data}=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false})
  await writeFile(path.join(target,name+'.png'),Buffer.from(data,'base64'))
 }
 const only=group=>process.argv.includes('--'+group+'-only')
 if(only('reading')) await checkLegacyReading({state,send,mf,base,until,js})
 else if(!['research','maps','compat','release','economy'].some(only)){
 if(process.argv.includes('--admissions-only')){
  for(const width of [1280,390]){
   await send('Emulation.setDeviceMetricsOverride',{width,height:850,deviceScaleFactor:1,mobile:width===390})
   await verifyAdmissionRecovery({base,send,js,until,screenshot,db,mf},width)
  }
 }else{
  const fill=(selector,value)=>js(`(()=>{const el=document.querySelector(${JSON.stringify(selector)});el.value=${JSON.stringify(value)};el.dispatchEvent(new Event('input',{bubbles:true}));})()`);
  const lab={state, loadedAssets, js, send, base, until, failOnce, screenshot, guestApiRequests, mf, moduleRequests, db, researchRequests, socket, fakeResearch, readFileSync, fill, fakeQuestion}
  await checkGuestStudy(lab)
 async function verifyStudyLinks(){
  for(const width of [390,1280]){
  await checkSchoolStudio(lab, width)
  await checkWritingWorkspace(lab, width)
  await checkMistakeLibrary(lab, width)
  await checkOralWorkspace(lab, width)
  }
 }
 await verifyStudyLinks();
  await checkSessionBoundary(lab)

 if(!process.argv.includes('--guest-only')){
  await checkLegacyReading(lab)
  await checkShell(lab)
 for(const width of [1280,390]){
  await checkPlanning(lab, width)
  await checkResults(lab)
  await checkExamImport(lab, width)
  await checkWritten(lab, width)
  await checkReview(lab, width)
  await checkResearchTraining(lab, width)
  await checkLiteratureTrails(lab, width)
 }
  await checkQuestionRecovery(lab)
 mock.assertNoPendingInterceptors();assert.equal(state.researchCalls,10);
 console.log('PASS: Chromium deep research preview, mock analysis, citation, review, expansion and reload.');
 console.log('PASS: Chromium desktop/mobile private report preview, DOCX bytes, real print-to-PDF and return navigation.');
 console.log('PASS: Chromium desktop/mobile exam text upload, parse, provenance, reviewed catalog, reload and deletion.');
 console.log('PASS: Chromium desktop/mobile admissions and study planner save, reload, reflection, delete, long-term preferences, weekly preview/save, private graph and references create, search, link, export, edit, delete, reload and navigation.');
 }
 }
 }
 const priorResearch=state.researchCalls,priorQuestions=state.questionCalls
 // Real controls grant user activation. Without it Chromium can skip
 // script-created history entries when returning to a document after reload.
 const researchContext={base,send,js:expression=>js(expression,true),until,screenshot,db}
 // With no filter CI runs all workflows, including the original study suite above.
 const group=['maps','compat','release','reading','economy'].find(only)
 if(!group||group==='compat') await verifyProjectDirectory(researchContext)
 if(!group){
  await verifyIntake(researchContext)
  await verifyEditionDesk(researchContext)
  await verifyParallelDesk({...researchContext,mf})
  await verifyNoteEvidence(researchContext)
 }
 if(!group||group==='maps'){
  await verifyAtlasEvidence(researchContext)
  await verifyResearchHome({...researchContext,setGuest:value=>{state.guestMode=value}})
 }
 if(!group||group==='compat') await verifyAdminSession(researchContext)
 if(!group||group==='release') await verifyRelease(researchContext)
 if(!group||group==='economy') await verifyEconomy(researchContext)
 assert.deepEqual([state.researchCalls,state.questionCalls],[priorResearch,priorQuestions])
}finally{
 try{socket?.close();await closeBrowser();}finally{
  app.closeAllConnections();app.close();
  try{await mf.dispose();await mock.close();}finally{
   // Asynchronous bounded cleanup allows pending OS filesystem activity to drain.
   // Do not suppress a final cleanup failure or any functional assertion.
   await rm(userdir,{recursive:true,force:true,maxRetries:20,retryDelay:250});
  }
 }
 console.log('PASS: Chromium shutdown and isolated profile cleanup.');
}
