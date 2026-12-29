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
let researchCalls=0;
let guestMode=false, switchedResearch=false;
const researchRequests=[]
const guestApiRequests=[];
let questionCalls=0,questionPostAttempts=0,interruptedQuestionResponses=0,dropNextQuestionResponse=false;
function fakeQuestion(result){
 mock.get('https://api.deepseek.com').intercept({path:'/chat/completions',method:'POST'}).reply(()=>{
  questionCalls++;
  return {statusCode:200,data:JSON.stringify({choices:[{finish_reason:'stop',message:{content:JSON.stringify(result)}}],usage:{prompt_tokens:55,completion_tokens:20}})};
 });
}
function fakeResearch(result){mock.get('https://api.deepseek.com').intercept({path:'/chat/completions',method:'POST'}).reply(()=>{researchCalls++;return {statusCode:200,data:JSON.stringify({choices:[{finish_reason:'stop',message:{content:JSON.stringify(result)}}],usage:{prompt_tokens:100,prompt_cache_hit_tokens:40,completion_tokens:20}})};});}
const server=path.resolve('dist/server');
const modules=['index.js',...readdirSync(server,{recursive:true}).filter(f=>/\.m?js$/.test(f)&&f!=='index.js')];
const mf=new Miniflare({modules:modules.map(f=>({type:'ESModule',path:path.join(server,f)})),modulesRoot:server,compatibilityDate:'2026-05-15',compatibilityFlags:['nodejs_compat'],d1Databases:['DB'],r2Buckets:['BUCKET'],bindings:{ADMIN_USER_IDS:'qa-browser-admin',AI_CREDENTIALS_ENCRYPTION_KEY:randomBytes(32).toString('base64')},fetchMock:mock});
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
   const identity=guestMode?{}:switchedResearch?{'oai-authenticated-user-id':'browser-another'}:{'oai-authenticated-user-id':'browser-fixture','oai-authenticated-user-email':'browser-fixture@qa.invalid'};
   if(guestMode)guestApiRequests.push([req.method,url.pathname]);
   const r=await mf.dispatchFetch(url.href,{method:req.method,headers:{...req.headers,...identity},body:chunks.length?Buffer.concat(chunks):undefined});
   if(['/api/literature/entries','/api/humanities','/api/global-search'].includes(url.pathname))researchRequests.push({path:url.pathname,expected:req.headers['x-hezhi-session'],status:r.status})
   if(url.pathname==='/api/ai-questions'&&req.method==='POST'){
    questionPostAttempts++;
    if(dropNextQuestionResponse){
     assert.equal(r.status,200,'the worker must first store the real result');
     await r.arrayBuffer();
     dropNextQuestionResponse=false;
     interruptedQuestionResponses++;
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
 socket.onmessage=({data})=>{const r=JSON.parse(data);if(r.id)pending.get(r.id)?.(r);};
 async function send(method,params={}){
  const id=++serial;const response=new Promise(resolve=>pending.set(id,resolve));socket.send(JSON.stringify({id,method,params}));
  try{const r=await response;if(r.error)throw Error(r.error.message);return r.result;}finally{pending.delete(id);}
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
 if(!['research','maps','compat','release'].some(only)){
 if(process.argv.includes('--admissions-only')){
  for(const width of [1280,390]){
   await send('Emulation.setDeviceMetricsOverride',{width,height:850,deviceScaleFactor:1,mobile:width===390})
   await verifyAdmissionRecovery({base,send,js,until,screenshot,db,mf},width)
  }
 }else{
 async function verifyResourceIsolation(){
  guestMode=true;
  try{
   loadedAssets.length=0;
   await js('window.__priorRoute=true');
   await send('Page.navigate',{url:base+'/index.html?isolated=1#today'});
   await until("!window.__priorRoute && !!document.querySelector('.shell-home-actions') && !document.querySelector('.topbar').inert");
   assert.deepEqual(loadedAssets,[],'today has no hidden bank preload');
   failOnce.add('/difficulty.json');
   await js("location.hash='#studio'");
   await until("!!document.querySelector('.study-resource-error button')");
   assert.match(await js("document.querySelector('.study-resource-error').textContent"),/分档题库/);
   assert.equal(await js("document.activeElement===document.querySelector('.study-resource-error button')"),true);
   const initial=loadedAssets.slice();
   assert.equal(new Set(initial).size,initial.length);
   assert.ok(initial.includes('/difficulty.json'));
   await js("document.querySelector('.study-resource-error a').click()");
   await until("!!document.querySelector('.shell-home-actions')");
   await js("location.hash='#oral'");
   await until("!!document.querySelector('#hub-oral-school')");
   await js("location.hash='#studio'");
   await until("!!document.querySelector('.study-resource-error button')");
   await js("document.querySelector('.study-resource-error button').click()");
   await until("!!document.querySelector('#tier-form')");
   assert.deepEqual(loadedAssets,[...initial,'/difficulty.json']);
   console.log('PASS: zero exam JSON files on today, other pages survive a broken bank, successful keyboard-focused single-file retry.');
  }finally{guestMode=false;failOnce.clear();}
 }
 await verifyResourceIsolation();
 async function verifyGuestPractice(){
  guestMode=true;
  try{
   const callsBefore=questionCalls,postsBefore=questionPostAttempts;
   for(const width of [390,1440]){
    const nav=hash=>'location.hash='+JSON.stringify(hash);
    await send('Emulation.setDeviceMetricsOverride',{width,height:850,deviceScaleFactor:1,mobile:width===390});
    await js('window.__previousGuestPage=true');
    await send('Page.navigate',{url:base+'/?guestTest='+width+'#studio'});
    await until("!window.__previousGuestPage && document.querySelector('#tier-form') && document.querySelector('.guest-banner')");
    assert.equal(await js("PublicApp.session.authenticated"),false);
    assert.equal(await js("!document.querySelector('[data-ai-action=tab]') && document.querySelector('#tier-preset').disabled && document.querySelector('#tier-attempted').disabled"),true);
    assert.equal(await js(`!!document.querySelector('.guest-banner a[href="#library"]')`),true);
    await js("document.querySelector('#tier-preview-button').click()");
    await until("!!document.querySelector('[data-tier-action=generate]')");
    await js("document.querySelector('[data-tier-action=generate]').click()");
    await until("!!document.querySelector('.flow-mixed-paper input[type=radio]')");
    await js(`(()=>{
     window.confirm=()=>true;
     const questions=Hub.packet.blocks.flatMap(b=>b.questions).filter(q=>q.kind==='mc');
     const select=(q,value)=>document.querySelector('input[data-flow-answer="'+q.id+'"][value="'+value+'"]').click();
     select(questions[0],questions[0].answer);
     select(questions[1],questions[1].answer==='A'?'B':'A');
     document.querySelector('[data-flow=submit-mixed]').click();
    })()`);
    await until("document.querySelector('.flow-mixed-result')?.textContent.includes('客观分')");
    assert.equal(await js("StudyFlow.mixedResult.correct===1 && StudyFlow.mixedResult.details.some(q=>q.status==='待订正') && !Hub.writtenMeta"),true);
    await js(`document.querySelector('#screen a[href="#mistakes"]').click()`);
    await until("document.querySelector('#screen h1')?.textContent==='错题复习'");
    await until("document.querySelector('#screen').textContent.includes('道客观题答错或未答')");
    await js(`document.querySelector('#screen a[href^="#packet/"]').click()`);
    await until("!!document.querySelector('[data-flow=retry-question]')");
    await js("document.querySelector('[data-flow=retry-question]').click()");
    await until("!!document.querySelector('.exam-retry-dialog[open]')");
    await js("document.querySelector('.exam-retry-dialog [data-return]').click()");
    await js(nav('oral'));
    await until("!!document.querySelector('#hub-oral-results a')");
    await js("document.querySelector('#hub-oral-results a').click()");
    await until("!!document.querySelector('#hub-answer')");
    await js(`(()=>{
     const answer=document.querySelector('#hub-answer');answer.value='Guest public oral response';answer.dispatchEvent(new Event('input',{bubbles:true}));
     document.querySelector('#hub-task-timer-button').click();
     document.querySelector('.hub-response .hub-reference summary').click();
    })()`);
    assert.equal(await js("Hub.draft.answer==='Guest public oral response' && Hub.timer.running && document.querySelector('.hub-response .hub-reference').open && !document.querySelector('#hub-save-attempt,#hub-oral-audio,[data-ai-grade]') && !!document.querySelector('[data-hub=attempt-export]')"),true);
    await js(nav('writing'));
    await until("!!document.querySelector('#guest-writing-answer')");
    assert.equal(await js("document.querySelector('#guest-writing-topic').options.length===6 && !document.querySelector('#essay-original,[data-ai-grade]')"),true);
    await js(`(()=>{
      const answer=document.querySelector('#guest-writing-answer');answer.value='Guest public writing draft';answer.dispatchEvent(new Event('input',{bubbles:true}));
      document.querySelector('#screen .hub-reference summary').click();
    })()`);
    assert.equal(await js("!!document.querySelector('#screen .hub-reference[open] li') && !document.querySelector('#guest-writing-download').disabled"),true);
    await js("Hub.download=(name,body)=>window.__guestDownload={name,body};document.querySelector('#guest-writing-download').click()");
    assert.equal(await js("window.__guestDownload.body.includes('Guest public writing draft')"),true);
    await js(`(()=>{const kind=document.querySelector('#guest-writing-kind');kind.value='translation';kind.dispatchEvent(new Event('change',{bubbles:true}));document.querySelector('#screen .hub-reference summary').click();})()`);
    assert.equal(await js("document.querySelector('#guest-writing-topic').options.length===16 && document.querySelector('.guest-writing-prompt').textContent.includes('Translate the following passage') && document.querySelector('#screen .hub-reference[open]').textContent.includes('We hope this laboratory open day')"),true);
    await js(`(()=>{const kind=document.querySelector('#guest-writing-kind');kind.value='writing';kind.dispatchEvent(new Event('change',{bubbles:true}));})()`);
    assert.equal(await js("document.querySelector('#guest-writing-answer').value"),'Guest public writing draft');
    await js('window.__previousGuestPage=true');
    await send('Page.reload');
    await until("!window.__previousGuestPage && !!document.querySelector('#guest-writing-answer')");
    assert.equal(await js("document.querySelector('#guest-writing-answer').value"),'');
    const paperId=width===390?'math-a':'english-a'
    await js(nav('library'))
    await until(`!!document.querySelector('[data-open="${paperId}"]')`)
    await js(`document.querySelector('[data-open="${paperId}"]').click()`)
    await until("!!document.querySelector('#timer-button')")
    await js("document.querySelector('#timer-button').click();document.querySelector('input[data-question]').click()")
    assert.equal(await js("getState(currentPaper.id).startAt!=null && JSON.parse(localStorage.getItem(KEY)).papers[currentPaper.id].startAt===null"),true)
    await js("document.querySelector('#timer-button').click();document.querySelector('[data-fixed=flag]').click();document.querySelector('[data-fixed=next]').click()")
    assert.equal(await js("document.activeElement.classList.contains('question-stem')"),true)
    assert.equal(await js("document.querySelector('input[data-question]').dataset.question"),'2')
    await js("document.querySelector('[data-fixed=flagged]').click()")
    assert.equal(await js("document.querySelector('input[data-question]').dataset.question"),'1')
    await js("document.querySelector('[data-fixed=all]').click()")
    assert.equal(await js("document.querySelectorAll('.fixed-page .question').length===currentPaper.count"),true)
    await js("document.querySelector('[data-fixed=one]').click();document.querySelector('[data-action=submit]').focus();document.querySelector('[data-action=submit]').click()")
    await until("document.getElementById('fixed-confirm')?.open")
    await js("document.querySelector('#fixed-confirm [value=cancel]').click()")
    await until("!document.getElementById('fixed-confirm') && document.activeElement.dataset.action==='submit'")
    assert.equal(await js("practice.attempts.some(a=>a.paperId===currentPaper.id)"),false)
    await js("document.querySelector('[data-action=submit]').click();document.querySelector('#fixed-confirm [value=confirm]').click()")
    await until("!!document.querySelector('.score-box')")
    const previous=await js("practice.attempts.filter(a=>a.paperId===currentPaper.id)")
    assert.equal(previous.length,1)
    await js('window.__beforeFixedReload=true')
    await send('Page.reload')
    await until("!window.__beforeFixedReload && !!document.querySelector('.score-box')")
    await js("document.querySelector('[data-action=submit]').click();document.querySelector('[data-action=reset]').click()")
    await until("document.querySelector('#confirm-dialog').open")
    await js("document.querySelector('#confirm-dialog [value=confirm]').click()")
    await until("!document.querySelector('.score-box') && !document.querySelector('input[data-question]:checked')")
    await js("document.querySelector('input[data-question]').click();document.querySelector('[data-action=submit]').click()")
    await js("document.querySelector('#fixed-confirm [value=confirm]').click()")
    await until("!!document.querySelector('.score-box')")
    const after=await js("practice.attempts.filter(a=>a.paperId===currentPaper.id)")
    assert.equal(after.length,2)
    assert.deepEqual(after[0],previous[0])
    assert.deepEqual(after[0].answers,after[1].answers)
    assert.notEqual(after[0].attemptId,after[1].attemptId)
    assert.equal(await js("document.querySelector('#timer-button').disabled"),true)
    await js("document.querySelectorAll('input[data-question]')[1].click()")
    assert.equal(await js("getState(currentPaper.id).answers['1']"),'B')
    await js("location.hash='#records'")
    const firstLink=`document.querySelector('a[href="#fixed-review/${previous[0].attemptId}"]')`
    await until('!!'+firstLink)
    await js(firstLink+'.click()')
    await until("!!document.querySelector('.fixed-page input[data-question]:checked:disabled')")
    assert.equal(await js("document.querySelector('.fixed-page input[data-question]:checked').value"),'A')
    assert.equal(await js("getState(currentPaper.id).answers['1']"),'B')
    assert.equal(await js("!!document.querySelector('.fixed-page [data-action=submit]')"),false)
    await js("location.hash='#paper/chinese-a-literary/q/6'")
    await until("document.activeElement?.classList.contains('question-stem') && !!document.querySelector('#fixed-material .reading') && document.querySelector('.fixed-page input[data-question]')?.dataset.question==='6'")
    assert.equal(await js("document.documentElement.scrollWidth<=innerWidth+1"),true)
    assert.equal(await js("document.querySelector('#fixed-material').hidden"),width<=900)
    assert.ok(await js("document.querySelector('.question-stem').getBoundingClientRect().width")>=(width<=900?width*0.63:300))
    await js("document.querySelector('#toast').classList.remove('show');document.querySelector('.fixed-section').scrollIntoView({block:'start',behavior:'instant'})")
    await screenshot('fixed-'+width)
    if(width<=900){
      await js("document.querySelector('[data-fixed=material]').click()")
      assert.equal(await js("document.querySelector('#fixed-material').hidden"),false)
      assert.ok(await js("document.querySelector('#fixed-material').getBoundingClientRect().width")>=width*0.8)
      await screenshot('expanded-'+width)
    }
    await js("document.querySelector('[data-fixed=material]').click()")
    assert.equal(await js("document.querySelector('#fixed-material').hidden"),true)
    await js("document.querySelector('[data-fixed=next]').click()")
    assert.equal(await js('location.hash'),'#paper/chinese-a-literary/q/7')
    await js("location.hash='#paper/chinese-a-literary/q/998'")
    await until("document.getElementById('screen').textContent.includes('没有找到这份学习资料')")
    console.log('PASS: fixed-paper reload, same receipt, new identical redo, original preserved at width '+width)
    for(const hash of ['saved','essay/qa-private-record','attempt/qa-private-record','packet/qa-private-record']){
     await js(nav(hash));
     await until("document.querySelector('#screen .empty-state')?.textContent.includes('登录后保存和查看自己的学习记录')");
    }
    console.log('PASS: Chrome guest written practice, retry, oral timer and references, writing/translation, export and draft isolation at width '+width);
   }
   const protectedApis=['archive','study-state','exam-imports','question-bank','ai-questions','ai-grading','oral-audio','attachments'];
   assert.deepEqual(guestApiRequests.filter(([method,url])=>method!=='GET'||protectedApis.some(name=>url==='/api/'+name)),[]);
   for(const name of ['archive','exam-imports','question-bank','oral-audio','attachments']){
    const response=await mf.dispatchFetch('https://study.test/api/'+name);
    assert.equal(response.status,401,name+' stays private');
   }
   assert.deepEqual([questionCalls,questionPostAttempts],[callsBefore,postsBefore]);
  }finally{guestMode=false;}
  await js('window.__previousGuestPage=true');
  await send('Page.navigate',{url:base+'/?testMember=1#writing'});
  await until("!window.__previousGuestPage && !!document.querySelector('#essay-original') && !!document.querySelector('[data-ai-grade=writing]')");
  assert.equal(await js("PublicApp.session.authenticated && !document.querySelector('#guest-writing-answer')"),true);
  console.log('PASS: guest flows do not call private or billable APIs; member editor unchanged.');
 }
 await verifyGuestPractice();
 // Simulate a cookie change in another tab using only the local test gateway.
 // The old document must not accept the new session's data.
 guestMode=true;
 try{
  await js("void StudySession.request('/api/archive').catch(()=>{})");
  await until("document.body.textContent.includes('此标签页已停止读写')");
  assert.equal(await js("!!document.querySelector('#essay-original')"),false);
  assert.equal(await js("StudySession.current()"),false);
 }finally{guestMode=false;}
 await send('Page.navigate',{url:base+'/?afterSignOut=1#records'});
 await until("!!document.querySelector('[data-action=export]')");
 assert.equal(await js("StudySession.current() && PublicApp.session.authenticated"),true);
 console.log('PASS: account switch blocks old API requests, hides stale records and reopens a verified workspace.');
 assert.deepEqual(moduleRequests,[],'today, guest training and archive records do not request unrelated panels');
 failOnce.add('/admissions.js');
 await js("location.hash='#admissions'");
 await until("!!document.querySelector('.study-resource-error button')");
 assert.match(await js("document.querySelector('.study-resource-error').textContent"),/招生与择校/);
 await js("document.querySelector('.study-resource-error button').click()");
 await until("!!document.querySelector('.admissions-workspace form')");
 await js("location.hash='#records'");
 await until("!!document.querySelector('[data-action=export]')");
 await js("location.hash='#admissions'");
 await until("!!document.querySelector('.admissions-workspace form')");
 assert.deepEqual(moduleRequests,['/admissions.js','/admissions.js'],'a successful module is kept for return visits');
 console.log('PASS: public entry skips private feature scripts; admission module retry and reuse through real navigation.');
 async function verifyStudyLinks(){
  for(const width of [390,1280]){
   await send('Emulation.setDeviceMetricsOverride',{width,height:860,deviceScaleFactor:1,mobile:width===390});
   await js("location.hash='#today'");
   await until("!!document.querySelector('#study-planner-root [data-sp-add]') && !!document.querySelector('#learn-day [data-learn-jump]')");
   assert.equal(await js("!!document.querySelector('.learn-hero') && !!document.querySelector('.learn-research a[href=\"/reading-notes\"]') && document.querySelectorAll('.learn-routes > article').length===3"),true);
   assert.equal(await js("document.documentElement.scrollWidth<=innerWidth+1"),true);
   await js("window.scrollTo({top:0,behavior:'instant'})");
   await screenshot('today-'+width);
   assert.equal(await js("document.querySelector('#offline-connection').textContent"),'');
   assert.equal(await js("document.querySelector('#screen').getBoundingClientRect().top<175"),true,'home begins below compact controls');
   assert.equal(await js("Array.from(document.querySelectorAll('.topbar .wachi-utility button, .workspace-search')).every(el=>el.getBoundingClientRect().height>=44 && el.getBoundingClientRect().width>=44)"),true,'tap targets');


   await js("document.querySelector('.learn-head [data-learn-jump]').click()");
   assert.equal(await js("document.activeElement.id"),'learn-day');
   await js("document.querySelector('#learn-day [data-learn-jump]').click()");
   assert.equal(await js("document.activeElement.id"),'study-planner-root');
   await js("document.querySelector('.learn-routes a[href=\"#schools\"]').click()");
   await until("document.querySelectorAll('[data-school-result]').length===10");
   assert.equal(await js("document.documentElement.scrollWidth<=innerWidth+1"),true,'school list width');
   await screenshot('schools-'+width);
   if(width<900)assert.equal(await js("document.querySelector('#screen').getBoundingClientRect().top<212"),true,'school content in first screen');
   await js("document.getElementById('work-tab-pin').click()");
   assert.equal(await js("document.activeElement.getAttribute('href')"),'#schools');
   await js("document.activeElement.parentElement.querySelector('button').click()");
   assert.equal(await js("document.activeElement.matches('.work-tab a, #work-tab-pin')"),true);

   await js("(()=>{const el=document.querySelector('#sch-filter [name=query]');el.value='上交';el.dispatchEvent(new Event('input',{bubbles:true}))})()");
   await js("(()=>{const el=document.querySelector('#sch-filter [name=language]');el.value='de';el.dispatchEvent(new Event('change',{bubbles:true}))})()");
   assert.equal(await js("document.querySelectorAll('[data-school-result]').length"),1);
   await js("document.querySelector('[data-school-result=speit] a[href=\"#school/speit/de\"]').click()");
   await until("document.querySelector('[data-school-language=speit]')?.value==='de'");
   assert.match(await js("document.querySelector('#breadcrumb').innerText"),/德语/);
   await js("(()=>{const el=document.querySelector('[data-school-language=speit]');el.value='ja';el.dispatchEvent(new Event('change',{bubbles:true}))})()");
   await until("location.hash==='#school/speit/ja' && document.activeElement.matches('[data-school-language=speit]')");
   assert.match(await js("document.querySelector('#breadcrumb').innerText"),/日语/);
   await js("document.querySelector('.sch-space .hub-task-grid a').click()");
   await until("location.hash.endsWith('/ja') && Hub.draft?.targetLanguageId==='ja' && Hub.draft?.item.countryLanguageId==='ja'");
   await js("history.back()");
   await until("location.hash==='#school/speit/ja' && !!document.querySelector('[data-hub=school-oral]')");
   await js("document.querySelector('[data-hub=school-oral]').click()");
   await until("document.querySelector('#hub-oral-school')?.value==='speit'");
   assert.equal(await js('location.hash'),'#oral/speit/ja')
   await screenshot('oral-list-'+width)
   assert.equal(await js("document.querySelector('#hub-oral-results h2').getBoundingClientRect().bottom<innerHeight-60"),true)
   assert.equal(await js("document.documentElement.scrollWidth<=innerWidth+1"),true)
   await js(`(()=>{
     const search=document.getElementById('hub-oral-query')
     search.value='zzz-unavailable-task-zzz'
     search.dispatchEvent(new Event('input',{bubbles:true}))
   })()`)
   assert.equal(await js("document.querySelector('[data-hub=random-task]').disabled && !document.querySelector('#hub-oral-results a')"),true)
   await js(`(()=>{
    document.querySelector('[data-oral=reset]').click()
    const type=document.getElementById('hub-oral-type')
    type.value='zh-en'
    type.dispatchEvent(new Event('change',{bubbles:true}))
    document.querySelector('#hub-oral-results a').click()
   })()`)
   await until("location.hash.endsWith('/ja') && !!document.querySelector('#hub-hide-source')")
   assert.equal(await js("document.querySelector('#hub-task-timer-button').getBoundingClientRect().bottom<innerHeight"),true)
   await screenshot('oral-task-'+width)
   await js("document.querySelector('[data-hub=answer-phase]').click()")
   await until("!!document.querySelector('#hub-source-panel .hub-source-content[hidden]')")
   assert.equal(await js("document.querySelector('[data-hub=toggle-source]').getAttribute('aria-expanded')"),'false')
   await js("document.querySelector('[data-hub=toggle-source]').click()")
   assert.equal(await js("document.querySelector('#hub-source-panel .hub-source-content').hidden"),false)
   await js("document.querySelector('[data-oral-go=oral-reflection]').click()")
   assert.equal(await js("document.activeElement.id"),'oral-reflection')
   await js("history.back()")
   await until("location.hash==='#oral/speit/ja' && document.querySelector('#hub-oral-type')?.value==='zh-en'")
   await js("(()=>{const el=document.querySelector('#hub-oral-school');el.value='thu';el.dispatchEvent(new Event('change',{bubbles:true}))})()");
   assert.equal(await js("document.querySelector('[data-school-language=thu]').value"),'ja');
   assert.equal(await js("!!document.querySelector('[data-school-language=speit]')"),false);
   await js("location.hash='#schools'");
   await until("document.querySelectorAll('[data-school-result]').length===1");
   await js("(()=>{const el=document.querySelector('#sch-filter [name=subject]');el.value='语文';el.dispatchEvent(new Event('change',{bubbles:true}))})()");
   assert.equal(await js("!!document.querySelector('.sch-empty')"),true);
   await js("document.querySelector('.sch-reset').click()");
   assert.equal(await js("document.querySelectorAll('[data-school-result]').length"),10);
   assert.equal(await js("document.activeElement.name"),'query');
   await js("location.hash='#school/thu/de'");
   await until("document.getElementById('screen').textContent.includes('没有找到这份学习资料')");
   await js("location.hash='#school/thu'");
   await until("!!document.querySelector('[data-hub=school-studio]') && !!document.querySelector('.school-language-filter')");
   assert.equal(await js("document.querySelectorAll('#screen a[href=\"#exam-standard/thu\"]').length"),1);
   assert.equal(await js("document.documentElement.scrollWidth<=innerWidth+1"),true,'school detail width');
   await screenshot('school-'+width);
   console.log('PASS: directory, subject and language filters, task language, oral school switch, invalid track and keyboard focus at width '+width);
   await js("document.querySelector('[data-hub=school-studio]').click()");
   await until("!!document.querySelector('#tier-preset-name') && document.querySelector('#tier-school').value==='thu'");
   await screenshot('studio-'+width);
   assert.equal(await js("document.documentElement.scrollWidth<=innerWidth+1"),true,'paper builder width');
   assert.equal(await js("document.querySelector('.build-evidence').dataset.standard"),'reported');
   await js("document.querySelector('.build-inventory').open=true;document.querySelector('[data-tier-action=catalog]').click()")
   assert.equal(await js("document.querySelectorAll('.tier-catalog-item').length"),30)
   await js("document.querySelector('#tier-catalog button').click()")
   assert.equal(await js("document.querySelectorAll('.tier-catalog-item').length"),60)
   await js("document.querySelector('#tier-catalog input').value='unmatched-text-3F5FAA';document.querySelector('#tier-catalog input').dispatchEvent(new Event('input',{bubbles:true}))")
   assert.equal(await js("document.querySelectorAll('.tier-catalog-item').length"),0)
   await js("document.querySelector('[data-tier-action=catalog]').click();document.querySelector('.build-inventory').open=false")
   const beforeRows=await js('TierStudio.config.rows');
   await js("document.querySelector('[data-tier-action=add]').click()");
   assert.equal(await js("document.activeElement.dataset.tierField"),'section')
   assert.equal(await js("document.activeElement.closest('details').open"),true);
   await js(`(()=>{
     const row=document.activeElement.closest('[data-tier-row]')
     const count=row.querySelector('[data-tier-field=count]')
     count.value='100'
     count.dispatchEvent(new Event('input',{bubbles:true}))
     document.querySelector('#tier-preview-button').click()
   })()`)
   await until("!TierStudio.busy && !!document.querySelector('#tier-preview:not([hidden]) .tier-shortage')")
   assert.equal(await js("document.querySelector('#tier-preview [data-tier-action=generate]')"),null)
   await js("document.querySelector('#tier-preview [data-tier-action=focus]').click()")
   assert.equal(await js("document.activeElement.dataset.tierField"),'count')
   assert.equal(await js("document.activeElement.value"),'100')
   await js("document.activeElement.closest('[data-tier-row]').querySelector('[data-tier-action=remove]').click()")
   assert.deepEqual(await js("TierStudio.config.rows"),beforeRows)
   await js("document.querySelector('[data-tier-action=undo-row]').click()")
   assert.equal(await js("document.activeElement.value"),'100')
   await js("document.querySelector('[data-tier-action=reset]').click()")
   assert.deepEqual(await js("TierStudio.config.rows"),beforeRows)
   console.log('PASS: paper builder inventory shortage, focus, undo and reset at width '+width)
   // Editing the form invalidates even an older preview that arrives later.
   await js(`(()=>{
     const request=window.fetch
     window.fetch=(url,opts)=>{
       if(String(url)==='/api/study-state'){
         window.fetch=request
         return new Promise(resolve=>{window.__releasePreview=()=>resolve(Response.json({}))})
       }
       return request(url,opts)
     }
     document.querySelector('#tier-attempted').checked=true
     document.querySelector('#tier-preview-button').click()
   })()`)
   await until("!!window.__releasePreview")
   await js("(()=>{const input=document.querySelector('#tier-minutes');input.value='46';input.dispatchEvent(new Event('input',{bubbles:true}));window.__releasePreview();delete window.__releasePreview})()")
   await until("!TierStudio.busy && !TierStudio.reviewed && document.querySelector('#tier-preview').hidden")
   await js(`(()=>{
     const node=document.querySelector('#tier-preset-name').closest('details')
     if(node)node.open=true
     const request=window.fetch
     window.fetch=async (url,opts)=>{
       const response=await request(url,opts)
       if(String(url)==='/api/archive'&&opts?.method==='POST'&&response.status===201&&JSON.parse(opts.body).kind==='preset'){
        window.fetch=request
        window.__savedPreset=(await response.json()).record.id
        return Response.json({error:'模拟预设回执丢失'},{status:504})
       }
       return response
     }
   })()`)
   const name='Preset '+width;
   await js("document.querySelector('#tier-preset-name').value="+JSON.stringify(name)+";document.querySelector('#tier-minutes').value='47';document.querySelector('[data-tier-action=save-preset]').click()");
   await until("!TierStudio.busy && !!window.__savedPreset && document.querySelector('#tier-status').textContent.includes('模拟预设回执丢失')");
   await js("document.querySelector('[data-tier-action=save-preset]').click()");
   await until("!TierStudio.busy && !!TierStudio.activePresetId && document.querySelector('#tier-preset')?.selectedOptions[0]?.textContent==="+JSON.stringify(name));
   assert.match(await js("document.querySelector('#tier-preset option').textContent"),/专项训练/);
   const bookmark=await js("TierStudio.activePresetId");
   assert.equal(bookmark,await js('window.__savedPreset'));
   await js('delete window.__savedPreset')
   console.log('PASS: stale preview suppressed after edit, retry of original preset keeps one ID at width '+width)
   const sections=await js("TierStudio.config.rows");
   await js("document.querySelector('#tier-minutes').value='38';document.querySelector('#tier-minutes').dispatchEvent(new Event('input',{bubbles:true}));location.hash='#saved'");
   const link="document.querySelector('#flow-archive-results a[href=\"#preset/"+bookmark+"\"]')";
   await until('!!'+link);
   await js(link+'.click()');
   await until("location.hash==='#studio' && document.querySelector('#tier-minutes')?.value==='47' && document.querySelector('#tier-preset')?.value==="+JSON.stringify(bookmark));
   assert.deepEqual(await js("TierStudio.config.rows"),sections);
   await js("history.back()");
   await until("location.hash==='#saved' && !!document.querySelector('#flow-archive-results')");
   if(width===1280){
     const priorBackups=await db.prepare("SELECT id,revision FROM archive_records WHERE kind='legacy-backup' AND owner_id=? ORDER BY updated_at DESC,id DESC").bind('browser-fixture').all()
     await js("location.hash='#paper/math-a'")
     await until("!!document.querySelector('input[data-question]')")
     await js("document.querySelector('input[data-question]').click();location.hash='#saved'")
     await until("!!document.querySelector('[data-hub=backup-legacy]')")
     await js(`(()=>{
       const request=window.fetch
       window.fetch=async (url,opts)=>{
         const response=await request(url,opts)
         if(String(url)==='/api/archive'&&opts?.method==='POST'&&response.status===201&&JSON.parse(opts.body).kind==='legacy-backup'){
          window.fetch=request
          window.__receipt=(await response.json()).record.id
          return Response.json({error:'演练回执丢失'},{status:504})
         }
         return response
       }
       document.querySelector('[data-hub=backup-legacy]').click()
     })()`)
     await until("!!window.__receipt && !document.querySelector('[data-hub=backup-legacy]').disabled")
     const backupId=await js('window.__receipt')
     assert.equal(await js("Object.keys(sessionStorage).filter(k=>k.startsWith('hz-archive-request-v1:')).some(k=>sessionStorage.getItem(k).includes('answers'))"),false)
     await send('Page.reload')
     await until("!window.__receipt && !!document.querySelector('[data-hub=backup-legacy]')")
     await js("document.querySelector('[data-hub=backup-legacy]').click()")
     await until("!Object.keys(sessionStorage).some(k=>k.startsWith('hz-archive-request-v1:')) && !!document.querySelector('#flow-archive-results')")
     await js("void Hub.api('?kind=legacy-backup').then(x=>window.__backupRows=x.records)")
     await until("!!window.__backupRows && !!document.querySelector('#flow-archive-results a[href*=legacy-backup]')")
     const backups=await js("window.__backupRows")
     assert.deepEqual(backups.map(r=>[r.id,r.revision]),[[backupId,1],...priorBackups.results.map(r=>[r.id,r.revision])])
     await js(`document.querySelector('#flow-archive-results a[href="#attempt/${backupId}"]').click()`)
     await until("!!document.querySelector('[data-hub=download-legacy]')")
     assert.equal(await js("Hub.loadedLegacy.payload.papers['math-a'].answers['1']"),'A')
     await js(`(()=>{
       const original=URL.createObjectURL, click=HTMLAnchorElement.prototype.click
       try{
         URL.createObjectURL=blob=>{blob.text().then(text=>window.__legacyJSON=text);return original.call(URL,blob)}
         HTMLAnchorElement.prototype.click=function(){window.__legacyFile=this.download}
         document.querySelector('[data-hub=download-legacy]').click()
       }finally{URL.createObjectURL=original;HTMLAnchorElement.prototype.click=click}
     })()`)
     await until("!!window.__legacyJSON && !!window.__legacyFile")
     assert.equal(await js("window.__legacyFile.endsWith('.json')&&PracticeStorage.decode(window.__legacyJSON,cleanBackup).papers['math-a'].answers['1']==='A'"),true)
     console.log('PASS: lost cloud backup receipt, page reload, exact replay and original version download.')
   }
   await js("location.hash='#writing'")
   await until("!!document.querySelector('#essay-original') && !!document.querySelector('#essay-save-button')")
   const essayFixture='Browser draft '+width+'.'
   await js(`(()=>{
     const answer=document.getElementById('essay-original'),send=window.fetch
     answer.value=${JSON.stringify(essayFixture)}
     answer.dispatchEvent(new Event('input',{bubbles:true}))
     document.getElementById('essay-confirm').click()
     window.fetch=async(url,opts)=>{
       const response=await send(url,opts)
       if(String(url)==='/api/archive'&&opts?.method==='POST'&&response.status===201&&JSON.parse(opts.body).kind==='essay'){
         window.fetch=send
         window.__essayReceipt=(await response.json()).record
         return Response.json({error:'模拟写作回执丢失'},{status:504})
       }
       return response
     }
     document.getElementById('essay-save-button').click()
   })()`)
   await until("!!window.__essayReceipt&&!Hub.busy&&!!EssayDraft.state(WritingUI)?.pending")
   const essayID=await js("window.__essayReceipt.id")
   await js(`(()=>{
     const el=document.getElementById('essay-original')
     el.value+=' Edit.'
     el.dispatchEvent(new Event('input',{bubbles:true}))
   })()`)
   await send('Page.reload')
   await until("!window.__essayReceipt && document.getElementById('essay-original')?.value.endsWith(' Edit.')")
   assert.equal(await js("document.getElementById('essay-confirm').checked"),false)
   assert.equal(await js("EssayDraft.state(WritingUI).pending.id"),essayID)
   await js("document.getElementById('essay-save-button').click()")
   await until("!Hub.busy&&WritingUI.record?.revision===1&&WritingUI.dirty&&location.hash.startsWith('#essay/')")
   assert.equal(await js("WritingUI.record.id"),essayID)
   assert.equal(await js("WritingUI.record.payload.originalText"),essayFixture)
   assert.equal(await js("document.getElementById('essay-original').value"),essayFixture+' Edit.')
   await js("document.getElementById('essay-confirm').click();document.getElementById('essay-save-button').click()")
   await until("!Hub.busy&&WritingUI.record?.revision===2&&!WritingUI.dirty")
   await js("window.__beforeEssayReload=true")
   await send('Page.reload')
   await until("!window.__beforeEssayReload&&document.getElementById('essay-original')?.value.endsWith(' Edit.')&&!!WritingUI.record?.sourceHash")
   assert.equal(await js("WritingUI.record.id"),essayID)
   assert.equal(await js("document.getElementById('essay-confirm').checked"),true)
   assert.equal(await js("document.documentElement.scrollWidth<=innerWidth+1"),true)
   await screenshot('essay-'+width)
   console.log('PASS: offline essay snapshot, edit, reload, exact retry, revised text and confirmation at width '+width)
   await js("document.querySelector('#essay-pictures summary').click()")
   // Render a synthetic printed page in the browser. The on-device worker
   // must not overwrite edits made while it is running.
   await js(`(()=>{
     const canvas=document.createElement('canvas')
     canvas.width=1050;canvas.height=innerWidth<500?324:240
     const ctx=canvas.getContext('2d')
     ctx.fillStyle='white';ctx.fillRect(0,0,1050,canvas.height)
     ctx.fillStyle='black';ctx.font='54px sans-serif'
     ctx.fillText('Daily writing practice.',38,96)
     ctx.fillText('Check the original text.',38,173)
     if(innerWidth<500){
       ctx.fillText('核对原稿',38,250)
       document.getElementById('essay-language').value='both'
     }
     const post=window.fetch
     window.__photoPosts=[]
     window.fetch=async(url,opts)=>{
       if(String(url)!=='/api/attachments'||opts?.method!=='POST')return post(url,opts)
       window.__photoPosts.push(new Headers(opts.headers).get('X-Hezhi-Upload-Id'))
       const response=await post(url,opts)
       if(response.status===201&&window.__photoPosts.length===1){
          window.__photoCreated=await response.json()
          return Response.json({error:'模拟图片回执丢失'},{status:504})
       }
       window.fetch=post
       return response
     }
     canvas.toBlob(file=>{
       const input=document.getElementById('essay-photo-files'),data=new DataTransfer()
       data.items.add(new File([file],'writing.png',{type:'image/png'}))
       input.files=data.files
       input.dispatchEvent(new Event('change',{bubbles:true}))
     },'image/png')
   })()`)
   await until("!!document.querySelector('#essay-local-photos img')?.naturalWidth")
   assert.deepEqual(await js('window.__photoPosts'),[])
   await js("document.querySelector('[data-flow=essay-send]').click()")
   await until("!!window.__photoCreated&&!WritingUI.uploading&&!!document.querySelector('[data-flow=essay-send]')")
   assert.equal(await js('WritingUI.draft.images.length'),0)
   await js("document.querySelector('[data-flow=essay-send]').click()")
   await until("WritingUI.draft.images.length===1&&!WritingUI.uploading&&!!document.getElementById('essay-page-image')?.naturalWidth")
   assert.equal(await js("window.__photoPosts[0]===window.__photoPosts[1]&&window.__photoPosts[1]===WritingUI.draft.images[0].id&&window.__photoPosts.length===2"),true)
   assert.equal(await js('WritingUI.draft.textConfirmed'),false)
   await js(`(()=>{
     document.getElementById('essay-ocr-button').click()
     const answer=document.getElementById('essay-original')
     answer.value+=' Manual.'
     answer.dispatchEvent(new Event('input',{bubbles:true}))
   })()`)
   await until("!WritingUI.ocrRunning && !document.getElementById('essay-ocr-preview').hidden",600)
   assert.equal(await js("document.getElementById('essay-original').value.endsWith(' Manual.')"),true)
   assert.match(await js("document.getElementById('essay-ocr-output').value"),/practice|original/i)
   await js('document.getElementById("essay-ocr-preview").scrollIntoView({block:"center",behavior:"instant"})')
   await screenshot('essay-ocr-'+width)
   await js("window.confirm=()=>true;document.querySelector('[data-flow=essay-ocr-use]').click()")
   await until("WritingUI.draft.images[0].ocrLines?.length>0 && !document.getElementById('essay-original').value.endsWith(' Manual.')")
   await js("document.querySelector('[data-flow=restore-transcription]').click()")
   assert.equal(await js("WritingUI.draft.originalText.endsWith(' Manual.')&&!WritingUI.draft.textConfirmed"),true)
   await js("document.getElementById('essay-confirm').click();document.getElementById('essay-save-button').click()")
   await until("!Hub.busy&&WritingUI.record?.revision===3&&!WritingUI.dirty")
   await js("window.__essayPhotoReload=true")
   await send('Page.reload')
   await until("!window.__essayPhotoReload&&!!document.getElementById('essay-page-image')?.naturalWidth&&WritingUI.draft.originalText.endsWith(' Manual.')")
   assert.equal(await js("!!WritingUI.draft.images[0].ocrLines?.length&&document.documentElement.scrollWidth<=innerWidth+1"),true)
   console.log('PASS: staged photo, lost attachment receipt, isolated local OCR, manual edit preserved, reversion and reload at width '+width)
   // A synthetic, manually imported critique exercises the existing archive
   // route. No model is called. Lose its response once and replay it.
   await js(`(()=>{
     const r=WritingUI.record,review=WritingUI.template(),text=r.payload.originalText
     review.summary='Synthetic rubric fixture'
     review.sentences=[{original:text,languageIssue:'fixture',logicIssue:'fixture',minimalEdit:text,matureExpression:text}]
     review.dimensions.forEach(d=>{d.score=d.max;d.reason='fixture'})
     review.total=100;review.provisional=false
     document.querySelectorAll('.essay-review-import,.essay-review-import details').forEach(box=>{box.open=true})
     document.getElementById('essay-review-json').value=JSON.stringify({essayId:r.id,sourceHash:r.sourceHash,expectedRevision:r.revision,review})
     const post=window.fetch
     window.__reviewsSent=[]
     window.fetch=async(url,opts)=>{
       if(String(url)!=='/api/essays/review'||opts?.method!=='POST')return post(url,opts)
       window.__reviewsSent.push(JSON.parse(opts.body).requestId)
       const res=await post(url,opts)
       if(res.ok&&window.__reviewsSent.length===1)return Response.json({error:'模拟批改确认丢失'},{status:504})
       window.fetch=post
       return res
     }
     document.querySelector('[data-flow=import-essay-review]').click()
   })()`)
   await until("document.getElementById('essay-review-status')?.textContent.includes('模拟批改确认丢失')")
   await js("document.querySelector('[data-flow=import-essay-review]').click()")
   await until("WritingUI.record?.revision===4&&!!document.querySelector('#essay-original[readonly]')")
   assert.equal(await js("WritingUI.record.payload.reviews.length===1&&window.__reviewsSent.length===2&&window.__reviewsSent[0]===window.__reviewsSent[1]"),true)
   await js("document.querySelector('[data-flow=new-essay]').click()")
   await until("!!document.querySelector('#essay-topic')&&location.hash==='#writing'")
   assert.equal(await js("document.getElementById('essay-topic').options.length"),23)
   assert.equal(await js("document.getElementById('essay-original').getBoundingClientRect().top<innerHeight-68"),true)
   await js("document.getElementById('essay-topic').value='written-en-zh-lab';document.querySelector('[data-flow=essay-topic-open]').click()")
   await until("location.hash==='#writing/written-en-zh-lab'&&!!document.querySelector('.writing-material')")
   assert.equal(await js("document.getElementById('essay-kind').value"),'translation')
   await js(`(()=>{
     const answer=document.getElementById('essay-original')
     answer.value='测试译文'
     answer.dispatchEvent(new Event('input',{bubbles:true}))
     document.querySelector('.writing-self summary').click()
     const note=document.getElementById('essay-self-note')
     note.value='核对限定词'
     note.dispatchEvent(new Event('input',{bubbles:true}))
   })()`)
   assert.ok(await js("document.querySelector('#essay-wordcount').textContent.includes('4 个汉字')"))
   await js("window.__previousTopic=true")
   await send('Page.reload')
   await until("!window.__previousTopic&&document.getElementById('essay-original')?.value==='测试译文'")
   assert.equal(await js("document.getElementById('essay-self-note').value"),'核对限定词')
   assert.equal(await js("document.documentElement.scrollWidth<=innerWidth+1"),true)
   await screenshot('translation-'+width)
   await js("document.getElementById('essay-save-button').click()")
   await until("!Hub.busy&&WritingUI.record?.payload.selfReview?.notes==='核对限定词'&&!WritingUI.dirty")
   assert.equal(await js("!WritingUI.record.payload.firstReview&&!WritingUI.record.payload.latestReview"),true)
   console.log('PASS: versioned manual critique exact replay, locked text, 22 prompts, saved translation with independent reflection at width '+width)
   await js(`(()=>{
     const q1={id:1,kind:'multiple',stem:'选择两项',answer:'AC',options:['甲','乙','丙','丁'],tag:'练习',analysis:'甲和丙。',points:10}
     const q2={id:7,kind:'fill',stem:'变量名称',accepted:['x'],tag:'练习',analysis:'小写。',points:10}
     const q3={id:8,kind:'order',stem:'依次排列',accepted:['BCA'],paragraphs:{A:'三',B:'一',C:'二'},tag:'练习',analysis:'排序。',points:10}
     const entries=[q1,q2,q3].map((question,i)=>({qid:question.id,question,selected:['B','X','ABC'][i],correct:question.answer||question.accepted[0]}))
     const payload={schema:1,entries,reported:3,unreported:0,packet:{schoolId:'pku',title:'错题复习',subject:'数学',count:3},reflection:''}
     void Hub.store('error-set','pku','训练记录',payload).then(meta=>{window.__parent=meta.id;location.hash='mistake/'+meta.id+'/redo'})
   })()`)
   await until("!!window.__parent&&!!document.querySelector('[data-redo-answer]')")
   const parentID=await js('window.__parent')
   assert.equal(await js("!!document.querySelector('.flow-error-choice')"),false)
   await js(`(()=>{
     const set=(el,val)=>{el.value=val;el.dispatchEvent(new Event('input',{bubbles:true}))}
     for(const ch of ['C','A'])document.querySelector('[data-redo-answer][value='+ch+']').click()
     set(document.querySelector('input[data-redo-answer="7"]'),'X')
     set(document.getElementById('mistake-reflection'),'核对大小写')
   })()`)
   assert.equal(await js("document.getElementById('review-progress').textContent"),'2 / 3 题已答')
   await send('Page.reload')
   await until("!window.__parent&&document.getElementById('mistake-reflection')?.value==='核对大小写'")
   assert.equal(await js('MistakeUI.redoAnswers[1]'), 'AC')
   assert.equal(await js('MistakeUI.redoAnswers[7]'), 'X')
   await js("void Hub.api('?id='+MistakeUI.record.id).then(row=>Hub.store(row.kind,row.schoolId,row.title,{...row.payload,reflection:'另一设备的复盘'},row)).then(meta=>window.__other=meta)")
   await until("window.__other?.revision===2")
   await js("document.querySelector('[data-flow=save-error-reflection]').click()")
   await until("document.querySelector('#review-compare:not([hidden]) blockquote')?.textContent==='另一设备的复盘'")
   assert.equal(await js("document.getElementById('mistake-reflection').value"),'核对大小写')
   await js("document.querySelector('[data-flow=review-compare]').click()")
   await until("document.getElementById('review-compare').hidden")
   await js("document.querySelector('[data-flow=save-error-reflection]').click()")
   await until("MistakeUI.record.revision===3&&document.getElementById('mistake-reflection-status').textContent.includes('已保存')")
   await js(`(()=>{
     const post=window.fetch
     window.fetch=async(url,opts)=>{
       const res=await post(url,opts)
       if(String(url)==='/api/archive'&&opts?.method==='POST'&&res.status===201&&JSON.parse(opts.body).kind==='review-attempt'){
          window.__round=(await res.json()).record.id
          window.fetch=post
          return Response.json({error:'复习回执丢失'},{status:504})
       }
       return res
     }
     document.querySelector('[data-flow=submit-redo]').click()
   })()`)
   await until("!!window.__round&&!Hub.busy&&document.querySelector('[data-flow=submit-redo]').textContent.includes('重试')")
   const firstRound=await js('window.__round')
   await send('Page.reload')
   await until("!window.__round&&document.querySelector('[data-flow=submit-redo]')?.textContent.includes('重试')")
   await js("document.querySelector('[data-flow=submit-redo]').click()")
   await until("!!document.querySelector('.review-summary')")
   assert.equal(await js("location.hash"),'#attempt/'+firstRound)
   assert.equal(await js("document.querySelector('.review-summary').textContent"),'答对 1 · 答错 1 · 未答 1')
   assert.equal(await js("!!document.querySelector('[data-redo-answer]')"),false)
   assert.equal(await js("document.documentElement.scrollWidth<=innerWidth+1"),true)
   await screenshot('review-'+width)
   await js("document.querySelector('.review-sheet a.primary').click()")
   await until("!!document.querySelector('[data-redo-answer]')")
   assert.equal(await js("document.getElementById('review-progress').textContent"),'0 / 3 题已答')
   assert.equal(await js("document.getElementById('mistake-reflection').value"),'核对大小写')
   await js(`(()=>{
     const el=document.querySelector('[data-redo-answer="8"]')
     el.value='BCA'
     el.dispatchEvent(new Event('input',{bubbles:true}))
     document.querySelector('[data-flow=submit-redo]').click()
   })()`)
   await until("!!document.querySelector('.review-summary')")
   assert.notEqual(await js("location.hash"),'#attempt/'+firstRound)
   assert.equal(await js("document.querySelector('.review-summary').textContent"),'答对 1 · 答错 0 · 未答 2')
   await js(`void Promise.all(['${parentID}','${firstRound}',location.hash.split('/')[1]].map(id=>Hub.api('?id='+id))).then(rows=>window.__rounds=rows)`)
   await until("window.__rounds?.length===3")
   assert.deepEqual(await js("window.__rounds.map(r=>r.revision)"),[3,1,1])
   assert.deepEqual(await js("window.__rounds.map(r=>r.payload.answers||r.payload.entries.map(x=>x.selected))"),[['B','X','ABC'],{1:'AC',7:'X'},{8:'BCA'}])
   await js("document.querySelector('.review-sheet a.secondary').click()")
   await until("!!document.querySelector('.flow-error-choice')")
   assert.equal(await js("location.hash"),'#mistake/'+parentID)
   console.log('PASS: isolated mistake set, reflection, reload, replay, immutable rounds and original responses at width '+width)
   await js("location.hash='#mistakes'")
   await until("!!document.querySelector('#mistake-records .review-row')&&!!MistakeUI.packet")
   await js(`(()=>{
     if(innerWidth<900){
       document.querySelector('[data-jump-review=mistake-input]').click()
       if(document.activeElement.id!=='mistake-input')throw Error('entry focus')
     }
     const question=MistakeUI.packet.blocks[0].questions[0]
     const input=document.getElementById('mistake-input')
     input.value=question.id+(question.answer==='B'?'A':'B')
     input.dispatchEvent(new Event('input',{bubbles:true}))
     document.getElementById('mistake-analyse').click()
   })()`)
   await until("location.hash.startsWith('#mistake/error-v2-')&&!!document.querySelector('.flow-error-choice')")
   const manualGroup=await js("location.hash.split('/')[1]")
   await js("document.querySelector('.back-link[href=\"#mistakes\"]').click()")
   await until("!!document.getElementById('mistake-query')&&!!document.querySelector('#mistake-records .review-row')")
   await js(`(()=>{
      if(innerWidth<900){
        document.querySelector('[data-jump-review=mistake-query]').click()
        if(document.activeElement.id!=='mistake-query')throw Error('search focus')
        if(!document.querySelector('[data-dock=practice][aria-current=page]'))throw Error('active section')
      }
      const field=document.getElementById('mistake-query')
      field.value='错题 1'
      field.dispatchEvent(new Event('input',{bubbles:true}))
      document.getElementById('mistake-filter').requestSubmit()
   })()`)
   await until(`!!document.querySelector('#mistake-records a[href="#mistake/${manualGroup}/redo"]')`)
   assert.equal(await js("document.documentElement.scrollWidth<=innerWidth+1"),true)
   await screenshot('mistakes-'+width)
   await js(`document.querySelector('#mistake-records a[href="#mistake/${manualGroup}/redo"]').click()`)
   await until("!!document.querySelector('[data-redo-answer]')")
   assert.equal(await js("!!document.querySelector('.flow-error-choice')"),false)
   await js("document.querySelector('[data-flow=toggle-redo]').click()")
   await until("!!document.querySelector('.flow-error-choice')")
   assert.equal(await js("location.hash"),'#mistake/'+manualGroup)
   console.log('PASS: manual entry from a real fixed paper, linked archive, search, blind redo and original at width '+width)
   await js("document.querySelector('a[href*=reviewError]').click()")
   await until("!!document.querySelector('[data-review-target]')&&!!document.querySelector('[data-review-target] [data-review-reschedule]')")
   assert.equal(await js("StudyPlanner.reviewSource"),manualGroup)
   await js("document.querySelector('.queue-head a[href^=\\\"#reviews\\\"]').click()")
   await until("location.hash.startsWith('#reviews/')&&!!document.querySelector('.schedule-page [data-review-target]')")
   assert.equal(await js("document.querySelector('[data-review-target] a').getAttribute('href')"),'#mistake/'+manualGroup)
   await js(`(()=>{
     const form=document.querySelector('[data-review-target] form')
     const post=window.fetch
     window.__reschedule=[]
     window.fetch=async(url,opts)=>{
       if(String(url)!=='/api/study-plans'||opts?.method!=='POST'||JSON.parse(opts.body).action!=='reschedule')return post(url,opts)
       window.__reschedule.push(JSON.parse(opts.body).requestId)
       const res=await post(url,opts)
       if(res.ok&&window.__reschedule.length===1)return Response.json({error:'模拟改期回执丢失'},{status:504})
       window.fetch=post
       return res
     }
     form.elements.due.value=ReviewSchedule.dayAfter(StudyPlanner.data.today,3)
     form.requestSubmit()
   })()`)
   await until("document.querySelector('[data-sp-message]')?.innerText.includes('模拟改期回执丢失')")
   await js("document.querySelector('[data-review-target] form').requestSubmit()")
   await until("document.querySelector('[data-sp-message]')?.innerText.includes('复习日期已保存')&&!!document.querySelector('[data-review-target]')")
   assert.equal(await js("window.__reschedule.length===2&&window.__reschedule[0]===window.__reschedule[1]"),true)
   await send('Page.reload')
   await until("!window.__reschedule&&!!document.querySelector('.schedule-page [data-review-target]')")
   assert.equal(await js("document.querySelector('[data-review-target] input').value===ReviewSchedule.dayAfter(StudyPlanner.data.today,3)"),true)
   await js("document.querySelector('[data-queue-due]').value='due';document.querySelector('[data-queue-due]').dispatchEvent(new Event('input'))")
   assert.equal(await js("!!document.querySelector('[data-review-target]')"),false)
   await js("document.querySelector('[data-queue-due]').value='future';document.querySelector('[data-queue-due]').dispatchEvent(new Event('input'))")
   assert.equal(await js("!!document.querySelector('[data-review-target]')"),true)
   assert.equal(await js("document.documentElement.scrollWidth<=innerWidth+1"),true)
   await js("document.querySelector('[data-review-target]').scrollIntoView({block:'center',behavior:'instant'})")
   assert.equal(await js("!!document.querySelector('.schedule-page .sp-week')"),false)
   await screenshot('reviews-'+width)
   await js("document.querySelector('[data-review-target] a[href$=redo]').click()")
   await until("!!document.querySelector('[data-redo-answer]')")
   assert.equal(await js('location.hash'),'#mistake/'+manualGroup+'/redo')
   console.log('PASS: review deep link, real scheduling, replay after lost response, future filter and blind retest at width '+width)
   const oldBody='{"unparsed":"qa-'+width
   await db.prepare("INSERT INTO archive_records(id,owner_id,kind,school_id,title,payload,revision,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?)")
      .bind('saved-bad-'+width,'browser-fixture','legacy-backup','legacy','Old 100% '+width,oldBody,8,'2025-01-01T00:00:00.000Z','2025-01-01T00:00:00.000Z').run()
   await js("location.hash='#saved/legacy-backup/legacy'")
   await until("!!document.querySelector('#flow-archive-results .archive-warning')")
   assert.equal(await js("document.querySelector('#flow-archive-kind').value"),'legacy-backup')
   assert.equal(await js("document.querySelector('#flow-archive-school').value"),'legacy')
   await js(`(()=>{
      const field=document.getElementById('flow-archive-query')
      field.value='100% ${width}'
      field.dispatchEvent(new Event('input',{bubbles:true}))
      document.getElementById('archive-filters').requestSubmit()
   })()`)
   await until("document.querySelectorAll('.archive-row').length===1&&!!document.querySelector('[data-export-saved]')")
   assert.equal(await js("!!document.querySelector('.archive-row a[href^=\\\"#attempt\\\"]')"),false)
   await js(`(()=>{
      const download=Hub.download
      Hub.download=(file,text,type)=>{window.__savedOriginal={file,text,type};Hub.download=download}
      document.querySelector('[data-export-saved]').click()
   })()`)
   await until("!!window.__savedOriginal")
   assert.equal(await js("window.__savedOriginal.text"),oldBody)
   assert.equal(await js("window.__savedOriginal.file.endsWith('_v8.txt')"),true)
   const retained=await db.prepare("SELECT payload FROM archive_records WHERE id=? AND owner_id=?").bind('saved-bad-'+width,'browser-fixture').first()
   assert.equal(retained.payload,oldBody)
   await js("document.getElementById('archive-reset').click()")
   await until("!!document.querySelector('.archive-row a[href^=\\\"#attempt/\\\"]')")
   await js("document.getElementById('flow-archive-kind').value='error-set';document.getElementById('flow-archive-kind').dispatchEvent(new Event('change',{bubbles:true}))")
   await until(`!!document.querySelector('.archive-row a[href="#mistake/${manualGroup}/redo"]')`)
   assert.equal(await js("document.querySelector('#archive-scope-link').getAttribute('href')"),'#saved/error-set')
   assert.equal(await js("document.documentElement.scrollWidth<=innerWidth+1"),true)
   await screenshot('saved-'+width)
   await js("document.querySelector('#archive-summary').scrollIntoView({block:'center',behavior:'instant'})")
   await screenshot('saved-list-'+width)
   await js(`document.querySelector('.archive-row a[href="#mistake/${manualGroup}/redo"]').click()`)
   await until("!!document.querySelector('[data-redo-answer]')")
   console.log('PASS: archive type, school, literal search, damaged raw download, reset and linked retest at width '+width)
   await js("location.hash='#report'")
   await until("!!document.querySelector('.report-metrics')&&!!document.querySelector('#report-performance')")
   assert.equal(await js("document.querySelectorAll('.report-metrics strong').length===3&&!!document.querySelector('.report-coverage')&&QualityUI.lastReport.reviewedSets>=1"),true)
   assert.equal(await js("document.documentElement.scrollWidth<=innerWidth+1"),true)
   await screenshot('report-'+width)
   await js("document.querySelector('#report-breakdown details').open=true;document.querySelector('#report-breakdown details a').click()")
   await until("location.hash.startsWith('#attempt/')&&!!document.querySelector('.review-summary')")
   console.log('PASS: report opens separate grading windows, oral and essay history and the latest review receipt at width '+width)
   const oralPath='#task/'+(width===390?'pku':'thu')+'/jp-mono/ja'
   await js("location.hash="+JSON.stringify(oralPath))
   await until("!!document.querySelector('#hub-answer') && !!document.querySelector('#hub-save-attempt')")
   await js(`(()=>{
     const answer=document.getElementById('hub-answer')
     answer.value='Oral browser fixture'
     answer.dispatchEvent(new Event('input',{bubbles:true}))
     document.querySelector('[data-hub=answer-phase]').click()
     document.querySelector('#hub-task-timer-button').click()
     const send=window.fetch
     window.fetch=async(url,opts)=>{
       const response=await send(url,opts)
       if(String(url)==='/api/archive'&&opts?.method==='POST'&&response.status===201&&JSON.parse(opts.body).kind==='oral-attempt'){
         window.fetch=send
         window.__oralReceipt=(await response.json()).record
         return Response.json({error:'模拟口试回执丢失'},{status:504})
       }
       return response
     }
     document.querySelector('#hub-save-attempt').click()
   })()`)
   await until("!!window.__oralReceipt && !Hub.busy && document.getElementById('hub-save-status').textContent.includes('模拟口试回执丢失')")
   const oralId=await js("window.__oralReceipt.id")
   await js("document.getElementById('hub-answer').value+=' edited'; document.getElementById('hub-answer').dispatchEvent(new Event('input',{bubbles:true}))")
   await send('Page.reload')
   await until("!window.__oralReceipt && document.querySelector('#hub-answer')?.value==='Oral browser fixture edited'")
   assert.equal(await js("Hub.timer.phase==='answer'&&!Hub.timer.running"),true)
   assert.equal(await js("!!OralAttempt.state(Hub.draft).pending"),true)
   await js("document.getElementById('hub-save-attempt').click()")
   await until("!Hub.busy && Hub.draft.meta?.revision===1 && Hub.draft.dirty && !OralAttempt.state(Hub.draft).pending")
   assert.equal(await js("Hub.draft.meta.id"),oralId)
   assert.equal(await js("document.getElementById('hub-answer').value"),'Oral browser fixture edited')
   await js("document.getElementById('hub-save-attempt').click()")
   await until("!Hub.busy && Hub.draft.meta?.revision===2 && !Hub.draft.dirty")
   assert.equal(await js("Hub.draft.meta.id"),oralId)
   await js("document.getElementById('oral-saved-link').click()")
   await until("location.hash.startsWith('#attempt/') && document.querySelector('[data-workspace-kind=attempt]') && document.getElementById('hub-answer')?.value==='Oral browser fixture edited'")
   assert.equal(await js("Hub.draft.targetLanguageId"),'ja')
   await screenshot('oral-'+width)
   await js(`(()=>{
     const send=window.fetch
     window.__audioPosts=[]
     window.fetch=async(url,opts)=>{
        if(!String(url).startsWith('/api/oral-audio')||opts?.method!=='POST')return send(url,opts)
        window.__audioPosts.push(new Headers(opts.headers).get('X-Hezhi-Upload-Id'))
        const response=await send(url,opts)
        if(response.status===201&&window.__audioPosts.length===1){
           window.__audioCreated=await response.json()
           return Response.json({error:'演练上传回执丢失'},{status:504})
        }
        window.fetch=send
        return response
     }
     const wav=new Uint8Array(32044),v=new DataView(wav.buffer)
     const label=(at,s)=>wav.set(new TextEncoder().encode(s),at)
     label(0,'RIFF');label(8,'WAVEfmt ');label(36,'data')
     for(const [offset,n] of [[4,32036],[16,16],[24,16000],[28,32000],[40,32000]])v.setUint32(offset,n,true)
     for(const [offset,n] of [[20,1],[22,1],[32,2],[34,16]])v.setUint16(offset,n,true)
     const input=document.getElementById('hub-oral-audio'),data=new DataTransfer()
     data.items.add(new File([wav],'silent.wav',{type:'audio/wav'}))
     input.files=data.files
     input.dispatchEvent(new Event('change',{bubbles:true}))
   })()`)
   assert.equal(await js("document.querySelector('#oral-local-clip:not([hidden]) audio')?.src.startsWith('blob:')"),true)
   assert.deepEqual(await js("window.__audioPosts"),[])
   await js("document.querySelector('[data-hub=send-oral]').click()")
   await until("!!window.__audioCreated && !Hub.oralUploading && !document.querySelector('#oral-local-clip').hidden")
   assert.equal(await js('Hub.draft.audioId'),null)
   await js("document.querySelector('[data-hub=send-oral]').click()")
   await until("Hub.draft.audioId===window.__audioCreated.id && !Hub.oralUploading && document.getElementById('oral-local-clip').hidden")
   assert.equal(await js("window.__audioPosts.length===2 && window.__audioPosts.every(id=>id===window.__audioCreated.id)"),true)
   assert.equal(await js("document.querySelector('#hub-oral-player').src.endsWith(Hub.draft.audioId)"),true)
   await js("document.getElementById('hub-save-attempt').click()")
   await until("Hub.draft.meta?.revision===3&&!Hub.draft.dirty")
   await js('window.__beforeAudioReload=true')
   await send('Page.reload')
   await until("!window.__beforeAudioReload && !!document.querySelector('#hub-oral-player')")
   assert.equal(await js("!!Hub.draft.audioId && Hub.draft.answer==='Oral browser fixture edited'"),true)
   console.log('PASS: private local playback, explicit upload, lost response retry and reopening the saved file at width '+width)
   console.log('PASS: oral timer, lost receipt, edit while unconfirmed, reload, retry and revision at width '+width)
   await js("location.hash='#task/missing/no-such-item'");
   await until("document.getElementById('screen').textContent.includes('没有找到这份学习资料')");
   if(width===1280){
   await js("window.dispatchEvent(new Event('offline'))");
   assert.match(await js("document.querySelector('#offline-connection').innerText"),/网络离线/);
   await js("window.dispatchEvent(new Event('online'))");
   assert.match(await js("document.querySelector('#offline-connection').innerText"),/核对待同步记录/);

   }
   console.log('PASS: school → specialist studio → preset → archive → restored configuration → browser Back and missing task at width '+width);
  }
 }
 await verifyStudyLinks();
 // The React entry and shared activity/search scripts must use the same
 // expected principal as the study entry, even when a cookie changes without
 // a storage event. Inspect only the synthetic accounts at the test gateway.
 async function verifyResearchIdentity(){
   for(const entry of ['/literature#reader','/reading-notes','/humanities']){
     await js('window.__oldDocument=true')
     const start=researchRequests.length
     await send('Page.navigate',{url:base+entry})
     await until("!window.__oldDocument&&typeof StudySession!=='undefined'&&StudySession.current()&&!!document.querySelector('[data-global-search-open]:not(:disabled)')")
     const selector=entry==='/humanities'?'/api/humanities':'/api/literature/entries'
     await until("!!document.querySelector('[data-wachi-asset=search]') && !document.querySelector('[aria-busy=true]')")
     await until("performance.getEntriesByType('resource').some(r=>new URL(r.name).pathname==="+JSON.stringify(selector)+")")
     const rows=researchRequests.slice(start).filter(r=>r.path===selector)
     assert.ok(rows.length&&rows.every(r=>r.expected==='user:browser-fixture'),entry+' sends pinned account')
     await until("!!document.querySelector('#global-search-dialog')||!!performance.getEntriesByType('resource').find(r=>new URL(r.name).pathname==='/global-search.js')")
     try{
       switchedResearch=true
       await js("document.querySelector('[data-global-search-open]').click()")
       await until("document.querySelector('#global-search-dialog')?.open===true")
       await js("document.querySelector('#gs-form input[name=q]').value='Shakespeare';document.querySelector('#gs-form').requestSubmit()")
       await until("document.body.textContent.includes('此标签页已停止读写')")
       assert.equal(await js("StudySession.current()||!!document.querySelector('.wachi-section')"),false)
       assert.ok(researchRequests.slice(start).some(r=>r.path==='/api/global-search'&&r.expected==='user:browser-fixture'&&r.status===409))
     }finally{switchedResearch=false}
   }
   console.log('PASS: literature, notes, digital humanities and shared search bind the page identity and hide stale UI on an account switch.')
 }
 await verifyResearchIdentity()

 if(!process.argv.includes('--guest-only')){
 // Local lab observations, not production Core Web Vitals.
 await send('Page.addScriptToEvaluateOnNewDocument',{source:`window.__qaVitals={lcp:null,cls:null};for(const type of ['largest-contentful-paint','layout-shift']){try{if(!PerformanceObserver.supportedEntryTypes.includes(type))continue;if(type==='layout-shift')window.__qaVitals.cls=0;new PerformanceObserver(list=>{for(const e of list.getEntries()){if(type==='largest-contentful-paint')window.__qaVitals.lcp=e.startTime;else if(!e.hadRecentInput)window.__qaVitals.cls+=e.value;}}).observe({type,buffered:true});}catch{}}`});
 for(const width of [390,1440]){
  const title='月光与海 '+width;
  const fixture={id:'dh-'+width,revision:0,action:'save',metadata:{title,author:'QA',source:'测试原文',tags:'',language:'zh',format:'paste'},body:'月光洒落。\n月光明亮。'};
  const saved=await mf.dispatchFetch('https://study.test/api/humanities',{method:'POST',headers:{'oai-authenticated-user-id':'browser-fixture'},body:JSON.stringify(fixture)});
  assert.equal(saved.status,200);
  const translationFixtures=[
    ['dh-en-a-'+width,'English translation A','Moonlight falls softly.\nThe traveler has not returned.'],
    ['dh-en-b-'+width,'English translation B','The moonlight gently falls.\nThe traveler did not return.']
  ];
  for(const [id,title,body] of translationFixtures){
    const response=await mf.dispatchFetch('https://study.test/api/humanities',{
      method:'POST',headers:{'oai-authenticated-user-id':'browser-fixture','Content-Type':'application/json','Origin':'https://study.test'},
      body:JSON.stringify({id,revision:0,action:'save',metadata:{title,author:'QA',source:'translation fixture',tags:'',language:'en',format:'paste'},body})
    });
    assert.equal(response.status,200,await response.text());
  }
  await send('Emulation.setDeviceMetricsOverride',{width,height:850,deviceScaleFactor:1,mobile:width<500});
  await send('Page.navigate',{url:base+'/humanities'});
  await until('Array.from(document.querySelectorAll("button")).some(b=>b.textContent.includes('+JSON.stringify(title)+'))');
  await js('Array.from(document.querySelectorAll("button")).find(b=>b.textContent.includes('+JSON.stringify(title)+')).click()');
  await until('document.querySelector("#dh-original-text")?.value.includes("月光")');
  await js('Array.from(document.querySelectorAll("button")).find(b=>b.textContent==="计算并保存").click()');
  await until('document.querySelector(".dh-work ol li button")?.textContent==="月光"');
  await js('document.querySelector(".dh-work ol li button").click()');
  await until('document.querySelectorAll("mark").length===2');
  assert.equal(await js('document.documentElement.scrollWidth<=innerWidth+2'),true);
  for(const [name,bytes,reason] of [['empty.txt',[],'文件为空'],['bad.txt',[255,255],'编码无效'],['bad.docx',[80,75,0],'DOCX'],['long.txt',256001,'超过 256,000']]){
    await js(`(()=>{const input=document.querySelector('input[type=file]'),dt=new DataTransfer();dt.items.add(new File([new Uint8Array(${JSON.stringify(bytes)})${typeof bytes==='number'?'.fill(65)':''}],${JSON.stringify(name)}));input.files=dt.files;input.dispatchEvent(new Event('change',{bubbles:true}));})()`);
    await until('document.querySelector("[role=status]").textContent.includes('+JSON.stringify(reason)+')');
    assert.equal(await js('document.querySelector("#dh-original-text").value'),'月光洒落。\n月光明亮。');
  }
  await js('Array.from(document.querySelectorAll("button")).find(b=>b.textContent==="添加主题").click()');
  await until('!!document.querySelector(".dh-work article")');
  await js(`(()=>{const article=document.querySelector(".dh-work article");for(const [selector,value] of [["input","月色"],["textarea","反复描写月光。"],["label:nth-of-type(1) input","月色"]]){const n=article.querySelector(selector);Object.getOwnPropertyDescriptor(Object.getPrototypeOf(n),"value").set.call(n,value);n.dispatchEvent(new Event("input",{bubbles:true}));}const n=article.querySelectorAll("textarea")[1];Object.getOwnPropertyDescriptor(Object.getPrototypeOf(n),"value").set.call(n,"月光洒落");n.dispatchEvent(new Event("input",{bubbles:true}));})()`);
  await js('Array.from(document.querySelectorAll("button")).find(b=>b.textContent==="保存个人分析版本").click()');
  await until('document.body.innerText.includes("个人修订版")');
  await js('Array.from(document.querySelectorAll("button")).find(b=>b.textContent==="核对原文").click()');
  await until('document.querySelector("#dh-evidence mark")?.textContent==="月光洒落"');
  await js('(()=>{const root=document.querySelector(".dh-compare"),select=root.querySelector("select"),set=Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,"value").set;set.call(select,"translation-versions");select.dispatchEvent(new Event("change",{bubbles:true}));})()');
  await until('document.querySelectorAll(".dh-compare select").length===3');
  await js('(()=>{const s=document.querySelectorAll(".dh-compare select"),set=Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,"value").set;set.call(s[1],'+JSON.stringify('dh-en-a-'+width)+');s[1].dispatchEvent(new Event("change",{bubbles:true}));set.call(s[2],'+JSON.stringify('dh-en-b-'+width)+');s[2].dispatchEvent(new Event("change",{bubbles:true}));})()');
  await js('Array.from(document.querySelectorAll(".dh-compare button")).find(b=>b.textContent==="读取文本并生成段落对应").click()');
  await until('document.querySelectorAll(".dh-compare-row").length>=2');
  await js('Array.from(document.querySelectorAll(".dh-compare button")).find(b=>b.textContent==="保存并生成报告").click()');
  await until('document.querySelector(".dh-compare")?.innerText.includes("比较报告")');
  assert.equal(await js('document.querySelectorAll(".dh-compare mark.dh-added,.dh-compare mark.dh-removed").length>0'),true);
  assert.equal(await js('!!Array.from(document.querySelectorAll(".dh-compare button")).find(b=>b.textContent==="导出 Markdown 报告")'),true);
  assert.equal(await js('document.documentElement.scrollWidth<=innerWidth+2'),true);
  const graphHref=await js('document.querySelector(".dh-compare a[href*=kgFocus]")?.href');
  assert.ok(graphHref,'saved comparison should link to the private knowledge graph');
  await send('Page.navigate',{url:graphHref});
  await until('document.querySelector("[data-kg-detail] h2")?.innerText.includes('+JSON.stringify('月光与海 ')+')');
  assert.equal(await js('document.querySelector("[data-kg-detail]").innerText.includes("分析来源")'),true);
  const reportHref=await js('Array.from(document.querySelectorAll("[data-kg-detail] a")).find(a=>a.getAttribute("href")?.startsWith("/humanities?run="))?.href');
  assert.ok(reportHref,'graph analysis node should link back to its saved report');
  await send('Page.navigate',{url:reportHref});
  await until('!!Array.from(document.querySelectorAll(".dh-compare a")).some(a=>a.href.includes("passage=p2"))');
  await js('Array.from(document.querySelectorAll(".dh-compare a")).find(a=>a.href.includes("passage=p2")).click()');
  await until('!!document.querySelector("#dh-source-p2")');
  assert.equal(await js('document.documentElement.scrollWidth<=innerWidth+2'),true);
  // A long, valid file stays intact until the owner expressly saves the volumes.
  await js(`(()=>{const input=document.querySelector('input[type=file]'),dt=new DataTransfer();dt.items.add(new File(['A'.repeat(32000)+'Z'],'boundary.txt'));input.files=dt.files;input.dispatchEvent(new Event('change',{bubbles:true}));})()`);
  await until("document.querySelector('#dh-original-text')?.value==='A'.repeat(32000)+'Z'&&!!document.querySelector('[data-preview-volumes]')");
  assert.equal(await js("!!document.querySelector('[data-save-original]')"),false);
  console.log('PASS translation comparison, private graph, report and exact source passage navigation at width '+width);
 }
 // Shell viewport, navigation and preferences regression. Existing workflow tests still run below.
 for(const width of [320,375,390,430,768,1024,1440]){
  await send('Emulation.setDeviceMetricsOverride',{width,height:850,deviceScaleFactor:1,mobile:width<=430});
  await send('Page.navigate',{url:base+'/index.html#today'});
  await until("!!document.querySelector('.shell-home-actions') && !document.querySelector('.topbar').inert");
  assert.equal(await js("document.documentElement.scrollWidth<=innerWidth+2"),true,'home page width '+width);
  const metrics=await js("(()=>{const n=performance.getEntriesByType('navigation')[0];return {readyMs:Math.round(performance.now()),domContentLoadedMs:n?.domContentLoadedEventEnd||null,fcpMs:performance.getEntriesByName('first-contentful-paint')[0]?.startTime??null,lcpSoFarMs:window.__qaVitals?.lcp??null,layoutShiftSum:window.__qaVitals?.cls??null};})()");
  assert.ok(Number.isFinite(metrics.readyMs)&&metrics.readyMs>=0);for(const v of Object.values(metrics))assert.ok(v===null||Number.isFinite(v)&&v>=0);console.log('LAB_METRICS '+JSON.stringify({width,...metrics}));
  assert.equal(await js("document.querySelector('#today-continue').getAttribute('href')"),'#saved');
  assert.equal(await js("document.querySelectorAll('[data-global-search-open]').length"),1,'one global search, shared with the rest of the site');
  assert.equal(await js("!!document.querySelector('.learn-hero') && !!document.querySelector('.learn-research a[href=\"#knowledge-graph\"]') && document.querySelectorAll('.learn-routes > article').length===3"),true);
  await until("!!document.querySelector('#learn-day [data-learn-jump]')");
  assert.equal(await js("document.documentElement.scrollWidth<=innerWidth+2"),true,'populated home width '+width);
  if(width===390||width===1440){
   await js("document.querySelector('[data-global-search-open]').click()");
   await until("document.querySelector('#global-search-dialog')?.open && document.activeElement.name==='q'");
   await js("document.activeElement.value='语法';document.activeElement.dispatchEvent(new Event('input',{bubbles:true}))");
   await until("!!document.querySelector('.gs-quick-hit')");
   assert.equal(await js("document.documentElement.scrollWidth<=innerWidth+1"),true);
   await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
   await send('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
   await until("!document.querySelector('#global-search-dialog').open && document.activeElement.matches('[data-global-search-open]')");
  }
  if(width<=900){
   assert.equal(await js("document.querySelector('[data-dock=today]').getAttribute('aria-current')"),'page');
   await js("document.querySelector('#dock-menu').click()");
   await until("document.querySelector('#primary-nav').classList.contains('is-open') && document.querySelector('.workspace').inert");
   await js("document.querySelector('#nav-close').click()");
   assert.equal(await js("document.querySelector('.workspace').inert"),false);
   assert.equal(await js("document.querySelector('.topbar').getBoundingClientRect().height<80 && Array.from(document.querySelectorAll('.topbar .wachi-utility button')).every(el=>el.getBoundingClientRect().right<=innerWidth)"),true,'mobile action bar fits '+width);
   await js("document.querySelector('[data-dock=practice]').click()");
   await until("!!document.querySelector('#tier-form')");
   assert.equal(await js("document.querySelector('[data-dock=practice]').getAttribute('aria-current')"),'page');
   assert.equal(await js("document.querySelector('#workspace-section [aria-current=page]').dataset.sectionView"),'studio');
   await js("window.__workspaceHeader=document.querySelector('#workspace-section'); document.querySelector('[data-section-view=exam-imports]').click()");
   await until("document.querySelector('#workspace-section [aria-current=page]')?.dataset.sectionView==='exam-imports' && document.querySelector('#screen').textContent.includes('试卷导入')");
   assert.equal(await js("window.__workspaceHeader===document.querySelector('#workspace-section') && window.__workspaceHeader.dataset.art==='ejiri'"),true);
   await send('Page.navigate',{url:base+'/#studio'});
   await until("!!document.querySelector('#tier-form')");

  }else{
   assert.equal(await js("document.querySelector('.sidebar').scrollWidth<=document.querySelector('.sidebar').clientWidth+1"),true);
   await js("if(!document.body.classList.contains('shell-nav-collapsed'))document.querySelector('#desktop-nav-toggle').click()");
   assert.equal(await js("document.querySelector('#primary-nav').inert"),true);
   await js("document.querySelector('#desktop-nav-toggle').click()");
   assert.equal(await js("document.querySelector('#primary-nav').inert"),false);
   await js("document.querySelector('#context-toggle').click()");
   assert.equal(await js("document.querySelector('#context-panel').hidden"),false);
   assert.equal(await js("document.querySelector('#context-links a').getAttribute('href')"),'#studio');
   await js("document.querySelector('#context-close').click()");
   assert.equal(await js("document.querySelector('#context-panel').hidden"),true);
  }
 }
 for(const width of [1280,390]){
  await send('Emulation.setDeviceMetricsOverride',{width,height:850,deviceScaleFactor:1,mobile:width===390});
  await verifyAdmissionRecovery({base,send,js,until,screenshot,db,mf},width)
  await until("document.querySelector('#hub-oral-content-title')?.textContent==='内容质量' && document.querySelector('#hub-oral-sound-title')?.textContent==='声音表现'");
  assert.equal(await js("document.querySelector('[data-ai-grade=oral]').textContent"),'按文字批改');
  assert.equal(await js("document.querySelector('[data-audio-analyze]')?.textContent"),'分析录音与转写');
  assert.ok(await js("document.documentElement.scrollWidth <= innerWidth + 1"),'oral mode layout overflows at '+width);

  const chiefRecord='chief-fixture-'+width,stamp=new Date().toISOString();
  const chiefWork={packet:{subject:'英语',blocks:[{questions:[
   {id:1,stem:'Study Chief example 1',sourceId:'chief-q1',tag:'测试语法',answer:'B'},
   {id:2,stem:'Study Chief example 2',sourceId:'chief-q2',tag:'测试语法',answer:'B'},
  ]}]},answers:{1:'A',2:'A'}};
  await db.prepare("INSERT INTO archive_records(id,owner_id,kind,school_id,title,payload,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?)")
   .bind(chiefRecord,'browser-fixture','written-attempt','pku','Study Chief fixture',JSON.stringify(chiefWork),stamp,stamp).run();
  await send('Page.navigate',{url:base+'/index.html#today'});
  await until("!!document.querySelector('[data-sp-add]')");
  assert.equal(await js("!!document.querySelector('#study-chief-root h2')"),false,'defer unopened study summary');
  await js("document.querySelector('[data-learn-jump=\"study-chief-root\"]').click()");
  await until("document.querySelector('#study-chief-root h2')?.textContent==='学习统筹'");
  assert.ok(await js("document.querySelector('#study-chief-root').getBoundingClientRect().right <= innerWidth + 1"));
  const beforeChief=await db.prepare("SELECT payload FROM study_day_plans WHERE user_id='browser-fixture' ORDER BY day DESC LIMIT 1").first();
  await js("Array.from(document.querySelectorAll('[data-chief-suggestion]')).find(button=>button.closest('article').textContent.includes('测试语法')).click()");
  assert.equal(await js("document.querySelector('[data-sp-quick] [name=title]').value"),'英语 · 复习 测试语法');
  assert.deepEqual(await db.prepare("SELECT payload FROM study_day_plans WHERE user_id='browser-fixture' ORDER BY day DESC LIMIT 1").first(),beforeChief);
  await js("const panel=document.querySelector('[data-chief-workbench]');panel.open=true;panel.querySelector('[name=mode]').value='weekly';panel.querySelector('[name=errors]').value='8';panel.querySelector('form').requestSubmit()");
  await until("document.querySelector('[data-chief-status]')?.textContent.includes('尚未写入') && !!document.querySelector('[data-chief-use]')");
  const locator="Array.from(document.querySelectorAll('[data-chief-use]')).find(button=>button.closest('li').textContent.includes('测试语法'))";
  await js(locator+".closest('li').querySelector('[data-chief-lock]').click()");
  await until(locator+"?.closest('li').querySelector('[data-chief-lock]').textContent==='解锁'");
  await js(locator+".closest('li').querySelector('[data-chief-reject]').click()");
  await until("!!document.querySelector('[data-chief-reset]')");
  assert.equal(await js("!!("+locator+")"),false);
  await js("document.querySelector('[data-chief-reset]').click()");
  await until("!!("+locator+")");
  await js(locator+".click()");
  await until("document.querySelector('[data-sp-quick] [name=title]')?.value==='英语 · 复习 测试语法'");
  assert.deepEqual(await db.prepare("SELECT payload FROM study_day_plans WHERE user_id='browser-fixture' ORDER BY day DESC LIMIT 1").first(),beforeChief);
  await db.prepare("DELETE FROM archive_records WHERE owner_id='browser-fixture' AND id=?").bind(chiefRecord).run();
  await js("document.querySelector('[data-sp-today]').click()");
  await until("!!document.querySelector('[data-sp-budget]')");
  await js("document.querySelector('[data-chief-tools]').open=true");
  await until("!!document.querySelector('[data-chief-tools] [name=statement]')");
  await js("const form=document.querySelector('[data-chief-tools] form');form.elements.statement.value='我在戏剧社负责全体演员的排练，并调整了最后一场演出。';form.requestSubmit()");
  await until("!document.querySelector('[data-chief-tools]').open");
  await js("document.querySelector('[data-chief-tools]').open=true");
  await until("!!document.querySelector('[data-chief-tools] a[href*=chiefInterview]')");
  await js("document.querySelector('[data-chief-tools] a[href*=chiefInterview]').click()");
  await until("document.querySelector('.hub-task-prompt')?.textContent.includes('综述节选') && document.querySelector('#screen h1')?.textContent==='个人综述追问'");
  await send('Page.navigate',{url:base+'/index.html#today'});
  await until("!!document.querySelector('[data-sp-budget]')");
  console.log('PASS: Study Chief evidence, weight setup, lock, reject and unsubmitted task handoff at width '+width);
  assert.ok(await js("document.querySelector('#study-planner-root').getBoundingClientRect().right <= innerWidth + 1"));

  await js("document.querySelector('[data-sp-budget]').value='65';document.querySelector('[data-sp-budget-form]').requestSubmit()");
  await until("document.querySelector('[data-sp-message]')?.innerText.includes('已保存当天预算')");
  await js("document.querySelector('[data-sp-add]').closest('details').open=true;document.querySelector('[data-sp-preview]').closest('details').open=true;document.querySelector('[data-sp-add]').click();document.querySelector('[data-sp-manual] [name=title]').value='Browser study';document.querySelector('[data-sp-preview]').click()");
  await until("document.querySelector('[data-sp-save]')?.disabled===false");
  await js("document.querySelector('[data-sp-save]').click()");
  await until("!!document.querySelector('[data-sp-task]') && document.querySelector('[data-sp-message]')?.innerText.includes('已保存')");
  await js("window.__previousPage=true");await send('Page.reload');await until("!window.__previousPage");await until("document.querySelector('[data-sp-tasks]')?.innerText.includes('Browser study')");
  await js("document.querySelector('[data-sp-done]').click()");
  await until("document.querySelector('[data-sp-done]')?.checked && document.querySelector('[data-sp-message]')?.innerText.includes('已保存')");
  await js("(()=>{const form=document.querySelector('[data-sp-quick]');form.elements.title.value='Quick reading';form.elements.minutes.value='5';form.elements.minutes.dispatchEvent(new Event('change'));form.requestSubmit();})()");
  await until("document.querySelector('[data-sp-tasks]')?.innerText.includes('Quick reading') && document.querySelector('[data-sp-message]')?.innerText.includes('已添加任务')");
  assert.equal(await js("document.querySelector('[data-sp-done]')?.checked"),true);
  await js("document.querySelector('[data-sp-budget]').value='0';document.querySelector('[data-sp-budget-form]').requestSubmit()");
  await until("document.querySelector('[data-sp-quick] [name=expandBudget]')?.required");
  await js("(()=>{const form=document.querySelector('[data-sp-quick]');form.elements.title.value='Extra reading';form.elements.expandBudget.checked=true;form.requestSubmit();})()");
  await until("document.querySelector('[data-sp-tasks]')?.innerText.includes('Extra reading') && document.querySelector('[data-sp-message]')?.innerText.includes('已添加任务')");
  await js("document.querySelector('[data-sp-budget]').value='5';document.querySelector('[data-sp-budget-form]').requestSubmit()");
  await until("document.querySelector('[data-sp-budget-form]')?.innerText.includes('超出预算') && document.querySelector('[data-sp-message]')?.innerText.includes('已保存当天预算')");
  assert.equal(await js("document.querySelector('[data-sp-done]')?.checked"),true);
  assert.equal(await js("document.querySelector('[data-sp-tasks]').innerText.includes('Extra reading')"),true);
  await js("document.querySelector('[data-sp-tab=week]').click()");
  await until("document.querySelector('[data-sp-body]')?.innerText.includes('备考主线投入')");

  await js("document.querySelector('[data-sp-tab=reflection]').click();document.querySelector('[data-sp-reflection] [name=challenge]').value='Browser reflection';document.querySelector('[data-sp-reflection] button').click()");
  await until("document.querySelector('[data-sp-message]')?.innerText.includes('已保存')");
  await js("document.querySelector('[data-sp-tab=tasks]').click()");
  await until("!!document.querySelector('[data-sp-delete]')");
  await send('Page.enable');let dialog;socket.addEventListener('message',function handler({data}){const msg=JSON.parse(data);if(msg.method==='Page.javascriptDialogOpening'){socket.removeEventListener('message',handler);void send('Page.handleJavaScriptDialog',{accept:true});}});
  await js("document.querySelector('[data-sp-delete]').click()");
  await until("!document.querySelector('[data-sp-task]') && document.querySelector('[data-sp-message]')?.innerText.includes('已保存')");
  await js("document.querySelector('[data-sp-tab=settings]').click()");
  await until("!!document.querySelector('[data-long-form]')");
  await js("document.querySelector('[data-long-budget=\"0\"]').value='45';document.querySelector('[data-long-form] button.btn.primary').click()");
  await until("document.querySelector('[data-sp-message]')?.innerText.includes('长期设置已保存')");
  await js("document.querySelector('[data-long-preview]').click()");
  await until("!document.querySelector('[data-long-save]')?.disabled && !!document.querySelector('[data-long-result]')");
  await js("document.querySelector('[data-long-save]').click()");
  await until("document.querySelector('[data-sp-message]')?.innerText.includes('整周计划已创建')");
  await js("window.__weekReload=true");await send('Page.reload');await until("!window.__weekReload");await until("!!document.querySelector('[data-sp-tab=settings]')");
  await js("document.querySelector('[data-sp-tab=settings]').click()");
  await until("document.querySelector('[data-long-budget=\"0\"]')?.value==='45'");
  await send('Page.navigate',{url:base+'/index.html#knowledge-graph'});
  await until("!!document.querySelector('[data-kg-concept]')");
  await js("document.querySelector('[data-kg-concept] [name=title]').value='Browser concept A';document.querySelector('[data-kg-concept] button').click()");
  await until("document.querySelector('[data-kg-message]')?.innerText.includes('已保存')");
  await js("document.querySelector('[data-kg-concept] [name=title]').value='Browser concept B';document.querySelector('[data-kg-concept] button').click()");
  await until("document.querySelector('[data-kg-message]')?.innerText.includes('已保存')");
  await js("document.querySelector('[data-kg-search] [name=kind]').value='concept';document.querySelector('[data-kg-search] button.btn.primary').click()");
  await until("document.querySelectorAll('[data-kg-node]').length===2");
  await js("document.querySelector('[data-kg-node]').click()");
  await until("!!document.querySelector('[data-kg-link]')");
  await js("document.querySelector('[data-kg-link] [name=note]').value='Browser relation';document.querySelector('[data-kg-link] button').click()");
  await until("document.querySelector('[data-kg-message]')?.innerText.includes('已保存') && !!document.querySelector('[data-kg-edit-link]')");
  await js("window.__kgReload=true");await send('Page.reload');await until("!window.__kgReload");await until("!!document.querySelector('[data-kg-search]')");
  await js("document.querySelector('[data-kg-search] [name=kind]').value='concept';document.querySelector('[data-kg-search] button.btn.primary').click()");
  await until("document.querySelectorAll('[data-kg-node]').length===2");
  await js("document.querySelector('[data-kg-node]').click()");
  await until("!!document.querySelector('[data-kg-edit-link]')");
  assert.equal(await js("document.querySelector('[data-kg-detail]').innerText.includes('Browser relation')"),true);
  assert.equal(await js("document.querySelector('.kg-workspace').scrollWidth<=document.querySelector('.kg-workspace').clientWidth+2"),true);
  await js("document.querySelector('[data-kg-zoom-in]').click();document.querySelector('[data-kg-zoom-reset]').click();document.querySelector('[data-kg-list-toggle]').click()");
  assert.equal(await js("document.querySelector('[data-kg-svg]').hidden"),true);
  await js("document.querySelector('[data-kg-list-toggle]').click()");
  await js("document.querySelector('[data-kg-edit-link] [name=note]').value='Updated relation';document.querySelector('[data-kg-edit-link] button').click()");
  await until("document.querySelector('[data-kg-message]')?.innerText.includes('已保存') && document.querySelector('[data-kg-detail]')?.innerText.includes('Updated relation')");
  socket.addEventListener('message',function handler({data}){const msg=JSON.parse(data);if(msg.method==='Page.javascriptDialogOpening'){socket.removeEventListener('message',handler);void send('Page.handleJavaScriptDialog',{accept:true});}});
  await js("document.querySelector('[data-kg-delete-link]').click()");
  await until("document.querySelector('[data-kg-message]')?.innerText.includes('已保存') && !document.querySelector('[data-kg-edit-link]')");
  socket.addEventListener('message',function handler({data}){const msg=JSON.parse(data);if(msg.method==='Page.javascriptDialogOpening'){socket.removeEventListener('message',handler);void send('Page.handleJavaScriptDialog',{accept:true});}});
  await js("document.querySelector('[data-kg-delete-concept]').click()");
  await until("document.querySelector('[data-kg-message]')?.innerText.includes('已保存') && document.querySelectorAll('[data-kg-node]').length===1");

  await send('Page.navigate',{url:base+'/index.html#references'});
  await until("!!document.querySelector('[data-ref-editor]')");
  await js("document.querySelector('[data-ref-editor] [name=title]').value='Browser paper';document.querySelector('[data-ref-editor] [name=authors]').value='Author';document.querySelector('[data-ref-editor] [name=year]').value='2024';document.querySelector('[data-ref-editor] [name=doi]').value='10.1234/browser';document.querySelector('[data-ref-editor] [name=status]').value='reading';document.querySelector('[data-ref-editor] button.btn.primary').click()");
  await until("document.querySelector('[data-ref-message]')?.innerText.includes('已保存') && !!document.querySelector('[data-ref-select]')");
  await js("document.querySelector('[data-ref-select]').click()");
  await until("document.querySelector('[data-ref-editor] [name=title]')?.value==='Browser paper' && document.querySelector('[data-ref-editor] [name=status]')?.value==='reading'");
  await js("document.querySelector('[data-ref-export] [name=format]').value='bibtex';document.querySelector('[data-ref-export] button').click()");
  await until("document.querySelector('[data-ref-output]')?.value.includes('10.1234/browser')");
  await js("window.__refReload=true");await send('Page.reload');await until("!window.__refReload");await until("!!document.querySelector('[data-ref-select]')");
  await js("document.querySelector('[data-ref-select]').click()");
  await until("document.querySelector('[data-ref-editor] [name=title]')?.value==='Browser paper' && document.querySelector('[data-ref-editor] [name=status]')?.value==='reading'");
  await js("document.querySelector('[data-ref-editor] [name=title]').value='Edited browser paper';document.querySelector('[data-ref-editor] [name=status]').value='read';document.querySelector('[data-ref-editor] button.btn.primary').click()");
  await until("document.querySelector('[data-ref-message]')?.innerText.includes('已保存') && document.querySelector('[data-ref-editor] [name=title]')?.value==='Edited browser paper' && document.querySelector('[data-ref-editor] [name=status]')?.value==='read'");
  assert.equal(await js("document.querySelector('.ref-workspace').scrollWidth<=document.querySelector('.ref-workspace').clientWidth+2"),true);
  socket.addEventListener('message',function handler({data}){const msg=JSON.parse(data);if(msg.method==='Page.javascriptDialogOpening'){socket.removeEventListener('message',handler);void send('Page.handleJavaScriptDialog',{accept:true});}});
  await js("document.querySelector('[data-ref-delete]').click()");
  await until("document.querySelector('[data-ref-message]')?.innerText.includes('已保存') && !document.querySelector('[data-ref-select]')");
  const fill=(selector,value)=>js(`(()=>{const el=document.querySelector(${JSON.stringify(selector)});el.value=${JSON.stringify(value)};el.dispatchEvent(new Event('input',{bubbles:true}));})()`);
  await send('Page.navigate',{url:base+'/index.html#deep-research'});
  await until("!!document.querySelector('[data-dr-editor]')");
  await js("document.querySelector('[data-dr-editor] [name=title]').value='Browser research';document.querySelector('[data-dr-editor] [name=question]').value='Compare evidence';document.querySelector('[data-dr-editor] button.btn.primary').click()");
  await until("document.querySelector('[data-dr-message]')?.innerText.includes('已保存') && !!document.querySelector('[data-dr-search]')");
  await js("window.__drReload=true");await send('Page.reload');await until("!window.__drReload");await until("!!document.querySelector('[data-dr-task]')");
  await js("document.querySelector('[data-dr-task]').click()");
  await until("document.querySelector('[data-dr-editor] [name=title]')?.value==='Browser research'");
  await js("document.querySelector('[data-dr-search] [name=terms]').value='fixture';document.querySelector('[data-dr-search] button').click()");
  await until("document.querySelector('[data-dr-message]')?.innerText.includes('检索到') && !!document.querySelector('[data-dr-hit]')");
  await js("document.querySelector('[data-dr-hit]').click();document.querySelector('[data-dr-select]').click()");
  await until("document.querySelector('[data-dr-message]')?.innerText.includes('已保存') && document.querySelector('[data-dr-selected]')?.innerText.includes('1 / 4')");
  await js("document.querySelector('[data-dr-preview]').click()");
  await until("!!document.querySelector('[data-dr-confirm]') && document.querySelector('[data-dr-preview-area]')?.innerText.includes('物哀')");
  const beforeResearch=researchCalls;
  fakeResearch({findings:[{statement:'研究草稿',evidence:[{source:'S1',quote:'物哀'}]}],limitations:['仅依据片段'],questions:['如何比较语境？']});
  await js("document.querySelector('[data-dr-confirm]').click()");
  await until("!!document.querySelector('[data-dr-review]') && document.querySelector('[data-dr-results]')?.innerText.includes('研究草稿')");
  assert.equal(researchCalls,beforeResearch+1);
  await js("document.querySelector('[data-dr-finding] [name=status]').value='accepted';document.querySelector('[data-dr-finding] [name=note]').value='Browser checked';document.querySelector('[data-dr-review] button').click()");
  await until("document.querySelector('[data-dr-message]')?.innerText.includes('已保存') && document.querySelector('[data-dr-finding] [name=status]')?.value==='accepted'");
  await js("window.__drResultReload=true");await send('Page.reload');await until("!window.__drResultReload");await until("!!document.querySelector('[data-dr-task]')");
  await js("document.querySelector('[data-dr-task]').click()");
  await until("document.querySelector('[data-dr-finding] [name=note]')?.value==='Browser checked'");
  await js("document.querySelector('[data-dr-expand] [name=query]').value='物哀';document.querySelector('[data-dr-expand]').closest('details').open=true;document.querySelector('[data-dr-expand] button').click()");
  await until("!!document.querySelector('[data-dr-expand-confirm]')");
  fakeResearch({terms:['もののあはれ','mono no aware']});
  await js("document.querySelector('[data-dr-expand-confirm]').click()");
  await until("document.querySelector('[data-dr-search] [name=terms]')?.value.includes('mono no aware')");
  assert.equal(researchCalls,beforeResearch+2);
  assert.equal(await js("document.querySelector('.dr-workspace').scrollWidth<=document.querySelector('.dr-workspace').clientWidth+2"),true);
  await send('Page.navigate',{url:base+'/index.html#research-results'});
  await until("!!document.querySelector('[data-rr-form]')");
  await js("document.querySelector('[data-rr-form] button').click()");
  await until("!!document.querySelector('[data-rr-docx]') && document.querySelector('.rr-paper')?.innerText.includes('Browser checked')");
  assert.equal(await js("document.querySelector('.rr-workspace').scrollWidth<=document.querySelector('.rr-workspace').clientWidth+2"),true);
  await js("window.__rrWord=null;fetch(document.querySelector('[data-rr-docx]').href).then(r=>r.arrayBuffer()).then(b=>window.__rrWord=new DataView(b).getUint32(0,true))");
  await until("window.__rrWord===0x04034b50");
  const printUrl=await js("document.querySelector('[data-rr-print]').href");
  await send('Page.navigate',{url:printUrl});
  await until("!!document.querySelector('main.paper') && document.body.innerText.includes('Browser checked')");
  const pdf=await send('Page.printToPDF',{printBackground:true,preferCSSPageSize:true});
  assert.equal(Buffer.from(pdf.data,'base64').subarray(0,5).toString(),'%PDF-');
  await send('Page.navigate',{url:base+'/index.html#deep-research'});
  await until("!!document.querySelector('[data-dr-task]')");
  await js("document.querySelector('[data-dr-task]').click()");
  await until("document.querySelector('[data-dr-finding] [name=note]')?.value==='Browser checked'");
  socket.addEventListener('message',function handler({data}){const msg=JSON.parse(data);if(msg.method==='Page.javascriptDialogOpening'){socket.removeEventListener('message',handler);void send('Page.handleJavaScriptDialog',{accept:true});}});
  await js("document.querySelector('[data-dr-delete]').click()");
  await until("document.querySelector('[data-dr-message]')?.innerText.includes('已保存') && !document.querySelector('[data-dr-task]')");
  await send('Page.navigate',{url:base+'/index.html#exam-imports'});
  await until("!!document.querySelector('[data-ei-upload]')");
  await js("(()=>{const f=document.querySelector('[data-ei-upload]');const dt=new DataTransfer();dt.items.add(new File(['1. Synthetic question?\\nA. One B. Two C. Three D. Four\\n答案：B'],'browser.txt',{type:'text/plain'}));f.querySelector('[name=file]').files=dt.files;f.querySelector('[name=source]').value='Synthetic source 2026';f.querySelector('[name=confirm]').checked=true;f.querySelector('button').click()})()");
  await until("document.querySelector('[data-ei-text]')?.value.includes('Synthetic question')");
  await js("document.querySelector('[data-ei-meta] [name=confirm]').click();document.querySelector('[data-ei-add]').click()")
  assert.equal(await js("document.querySelector('[data-ei-meta] [name=confirm]').checked"),false)
  await js("document.querySelector('[data-ei-meta] [name=confirm]').click()")
  await js("(()=>{const select=document.querySelector('[data-ei-group]');select.value='0';select.dispatchEvent(new Event('change'))})()")
  assert.match(await js("document.querySelector('[data-ei-text]').value"),/Synthetic question/)
  await js("(()=>{const previous=window.confirm;window.confirm=()=>true;document.querySelector('[data-ei-group]').value='1';document.querySelector('[data-ei-group]').dispatchEvent(new Event('change'));document.querySelector('[data-ei-remove]').click();window.confirm=previous})()")
  await js("document.querySelector('[data-ei-parse]').click()")
  await js("(()=>{const field=document.querySelector('[data-ei-json]');field.value='[]';field.dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('[data-ei-save]').click()})()")
  await until("document.querySelector('[data-ei-msg]').textContent.includes('未应用')")
  assert.equal(await js("document.querySelector('[data-ei-addq]').disabled"),true)
  await js("document.querySelector('[data-ei-undo]').click()")
  assert.equal(await js("document.querySelector('[data-ei-addq]').disabled"),false)
  await js("document.querySelector('[data-ei-group-form] [name=locator]').value='page 1';document.querySelector('[data-ei-group-form] [name=locator]').dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('[data-ei-confirm]').checked=true;document.querySelector('[data-ei-approve]').click()");
  await until("document.querySelector('[data-ei-msg]')?.innerText.includes('已确认入私人题库')");
  assert.equal(await js("TierStudio.data.items.some(x=>x.importId&&x.source.includes('Synthetic source 2026')&&x.questions[0].answer==='B')"),true);
  // The importer does not need the school list. Enter the actual studio before assembling.
  await js("document.querySelector('.ei-workspace a[href=\"#studio\"]').click()");
  await until("!!document.querySelector('#tier-form') && !!Hub.data?.schools && TierStudio.data.items.some(x=>x.importId)");
  const trace=await js("(()=>{const u=TierStudio.data.items.find(x=>x.importId);const c={schema:'tiers-v1',schoolId:'pku',subject:'英语',minutes:20,name:'Import provenance fixture',topics:[],fullReadingSets:false,excludeAttempted:false,excludeGenerated:false,excludeMaterials:false,rows:[{section:'mc',tier:u.tier,count:1}]};const p=DifficultyEngine.makePacket({...TierStudio.data,items:[u]},c,Hub.data,{},()=>0.5);const b=p.blocks[0],h=StudyFlow.blockHTML(b,1,false),md=StudyFlow.packetMarkdown(p);return {q:b.questions[0].originalNumber,html:h.includes('Synthetic source 2026')&&h.includes('原题1')&&h.includes('data-import-source'),markdown:md.includes('Synthetic source 2026')&&md.includes('原题1')}})()");
  assert.deepEqual(trace,{q:1,html:true,markdown:true});
  assert.equal(await js("ExamImportParser.parse('1. Question?\\nA. One B. Two C. Three D. Four\\n答案：B\\n参考答案：1.C').questions[0].answer"),'');
  await js("document.querySelector('#screen .page-heading a[href=\"#exam-imports\"]').click()");
  await until("location.hash==='#exam-imports' && !!document.querySelector('[data-ei-file]')");
  await js("window.__eiReload=true");await send('Page.reload');await until("!window.__eiReload");await until("!!document.querySelector('[data-ei-file]')");
  await js("document.querySelector('[data-ei-file]').click()");
  await until("document.querySelector('[data-ei-meta] [name=source]')?.value==='Synthetic source 2026' && document.querySelector('[data-ei-group-form] [name=locator]')?.value==='page 1' && document.querySelector('[data-ei-questions] [data-q=answer]')?.value==='B'");
  socket.addEventListener('message',function handler({data}){const msg=JSON.parse(data);if(msg.method==='Page.javascriptDialogOpening'){socket.removeEventListener('message',handler);void send('Page.handleJavaScriptDialog',{accept:true});}});
  await js("document.querySelector('[data-ei-delete]').click()");
  await until("document.querySelector('[data-ei-msg]')?.innerText.includes('已删除') && !document.querySelector('[data-ei-file]')");
  // Exercise the bundled compatibility worker even when CI runs a current Chromium.
  if(width===390)await js("window.examPdfVariant=()=>'.legacy'")
  const fixture=readFileSync('scripts/fixtures/exam-mixed.pdf.b64','utf8').trim();
  await js(`(()=>{const f=document.querySelector('[data-ei-upload]'),dt=new DataTransfer();
   dt.items.add(new File([Uint8Array.from(atob('${fixture}'),c=>c.charCodeAt(0))],'mixed.pdf',{type:'application/pdf'}));
   f.elements.file.files=dt.files;f.elements.source.value='Synthetic PDF';f.elements.confirm.checked=true;f.requestSubmit();})()`);
  await until("document.querySelector('[data-ei-msg]')?.innerText.includes('已自动保存待审核')",1200);
  await until("!!document.querySelector('[data-ei-original-text]') && !!document.querySelector('[data-ei-revised-text]')");
  if(width===390)assert.ok(await js("performance.getEntriesByType('resource').some(x=>x.name.endsWith('/ocr/pdf/pdf.legacy.js'))"))
  await js("document.querySelector('[data-ei-preview]').click()");
  await until("document.querySelector('[data-ei-original-canvas]')?.hidden===false");
  assert.ok(await js("document.querySelector('[data-ei-original-canvas]').width>0"));
  await js("document.querySelector('[data-crop=left]').value='99';document.querySelector('[data-ei-crop-ocr]').click()");
  assert.match(await js("document.querySelector('[data-ei-review-status]').textContent"),/裁剪范围无效/);
  await js("document.querySelector('[data-crop=left]').value='0';document.querySelector('[data-ei-rotate]').click()");
  await until("document.querySelector('[data-ei-rotate]')?.disabled===false");
  await js("document.querySelector('[data-ei-use-page]').click()");
  assert.equal(await js("document.querySelector('[data-ei-text]').dataset.sourcePage"),'1');
  await js("document.querySelector('[data-ei-revised-text]').value+='\\nQA revised';document.querySelector('[data-ei-revised-text]').dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('[data-ei-save]').click()");
  await until("document.querySelector('[data-ei-msg]')?.innerText.includes('已保存待审核') && document.querySelector('[data-ei-revised-text]')?.value.includes('QA revised')");
  assert.equal(await js("document.querySelector('[data-ei-original-text]').value.includes('QA revised')"),false);
  await js("window.__pdfReload=true");await send('Page.reload');await until("!window.__pdfReload");
  await until("!!document.querySelector('[data-ei-file]')");
  await js("document.querySelector('[data-ei-file]').click()");
  await until("ExamImports.record?.groups?.[0]?.questions?.length===2");
  assert.deepEqual(await js("ExamImports.record.groups[0].questions.map(q=>[q.sourceNumber,q.sourcePage,q.answer])"),[[1,1,'A'],[2,3,'B']]);
  assert.deepEqual(await js("ExamImports.record.groups[0].questions[0].options"),['Blue','Red','Green','Yellow']);
  assert.match(await js("ExamImports.record.groups[0].pdfPages[1]"),/Practice English Examination/);
  assert.equal(await js("ExamImports.record.approved"),false);
  await js("document.querySelector('[data-ei-confirm]').checked=true;document.querySelector('[data-ei-approve]').click()");
  await until("document.querySelector('[data-ei-msg]')?.innerText.includes('已确认入私人题库')");
  assert.equal(await js("ExamImports.record.groups[0].questions[1].sourcePage"),3);
  const importId=JSON.stringify(await js("ExamImports.record.id"));
  const importedStock=`TierStudio.data.items.filter(item=>item.importId===${importId}).length`;
  assert.equal(await js(importedStock),2);
  await js("location.hash='#studio'");
  await until("!!document.querySelector('[data-tier-stock]')");
  await js("window.__pdfApprovedStock = [...document.querySelectorAll('[data-tier-stock]')].map(node=>Number(node.textContent))");
  await js("location.hash='#exam-imports'");
  await until("!!document.querySelector('[data-ei-file]')");
  await js("document.querySelector('[data-ei-file]').click()");
  await until("ExamImports.record?.approved===true && !!document.querySelector('[data-ei-extract]')");
  socket.addEventListener('message',function handler({data}){const msg=JSON.parse(data);if(msg.method==='Page.javascriptDialogOpening'){socket.removeEventListener('message',handler);void send('Page.handleJavaScriptDialog',{accept:true});}});
  await js("document.querySelector('[data-ei-extract]').click()");
  await until("document.querySelector('[data-ei-msg]')?.innerText.includes('已自动保存待审核')",1200);
  assert.equal(await js("ExamImports.record.approved"),false);
  assert.equal(await js(importedStock),0);
  await js("location.hash='#studio'");
  await until("!!document.querySelector('[data-tier-stock]')");
  assert.ok(await js("[...document.querySelectorAll('[data-tier-stock]')].some((node,i)=>Number(node.textContent)<window.__pdfApprovedStock[i])"),'draft questions must disappear from visible stock before preview');
  await js("location.hash='#exam-imports'");
  await until("!!document.querySelector('[data-ei-file]')");
  await js("document.querySelector('[data-ei-file]').click()");
  await until("!!document.querySelector('[data-ei-delete]')");
  socket.addEventListener('message',function handler({data}){const msg=JSON.parse(data);if(msg.method==='Page.javascriptDialogOpening'){socket.removeEventListener('message',handler);void send('Page.handleJavaScriptDialog',{accept:true});}});
  await js("document.querySelector('[data-ei-delete]').click()");
  await until("document.querySelector('[data-ei-msg]')?.innerText.includes('已删除') && !document.querySelector('[data-ei-file]')");
  await js("(()=>{const f=document.querySelector('[data-ei-upload]'),dt=new DataTransfer();dt.items.add(new File(['Queue fixture A'],'queue-a.txt'));dt.items.add(new File(['Queue fixture B'],'queue-b.txt'));dt.items.add(new File(['Queue fixture A'],'queue-duplicate.txt'));f.elements.file.files=dt.files;f.elements.source.value='Synthetic queue';f.elements.confirm.checked=true;f.requestSubmit();})()");
  await until("document.querySelector('[data-ei-msg]')?.textContent.includes('2/3 已保存原件')");
  assert.equal(await js("document.querySelectorAll('[data-ei-file]').length"),2);
  assert.equal(await js("!!document.querySelector('[data-ei-edit]')"),false);
  for(const item of (await db.prepare("SELECT id,object_key FROM private_exam_imports WHERE owner_id=?").bind('browser-fixture').all()).results){
   const response=await mf.dispatchFetch('https://study.test/api/exam-imports',{method:'POST',headers:{'oai-authenticated-user-id':'browser-fixture','oai-authenticated-user-email':'browser-fixture@qa.invalid','Content-Type':'application/json'},body:JSON.stringify({action:'delete',id:item.id,revision:1})});
   assert.equal(response.status,200,await response.text());
  }
  console.log('PASS: cross-page PDF text, real scan OCR, preview, crop validation and upload queue at width '+width);
  await db.prepare("DELETE FROM private_reference_libraries WHERE user_id=?").bind('browser-fixture').run();
  await db.prepare("DELETE FROM private_knowledge_graphs WHERE user_id=?").bind('browser-fixture').run();
  if (width === 390) {
    await js("location.hash='#studio'");
    await until("!!document.querySelector('#tier-form')");
    await js("(()=>{const c=DifficultyEngine.defaults('英语','pku',TierStudio.data,StudyFlow.data.profiles);c.rows=[{section:'gap-seven',tier:'any',count:1},{section:'cloze',tier:'any',count:1}];c.excludeAttempted=c.excludeGenerated=c.excludeMaterials=false;void Hub.createPacket(DifficultyEngine.makePacket(TierStudio.data,c,Hub.data,{},()=>0.5));})()");
    await until("!!document.querySelector('.exam-inline-blank') && !!document.querySelector('.exam-gap-choices select') && !Hub.busy");
    await js("const slot=document.querySelectorAll('.exam-gap-choices select')[2];slot.value='C';slot.dispatchEvent(new Event('change'));");
    assert.equal(await js("document.querySelector('.exam-gap-choices').closest('article').querySelector('[data-flow-answer]').value"), '--C');
    await js("document.querySelector('.exam-inline-blank').click()");
    assert.equal(await js("document.querySelector('.exam-active-question').dataset.examQid"), await js("document.querySelector('.exam-inline-blank').textContent.slice(1,-1)"));
    await js("document.querySelector('[data-exam-action=flag]').click()")
    assert.equal(await js("document.querySelector('[data-exam-action=flag]').getAttribute('aria-pressed')"),'true')
    const openingId=await js("WrittenAttempt.current().id")
    await js("Array.from(document.querySelectorAll('button')).find(b=>b.textContent==='保存跨设备草稿').click()");
    await until("document.querySelector('.exam-mode-tools').textContent.includes('已保存本次点击时的作答')");
    const savedIndex = await js("ExamWorkspace.index");
    await js("(()=>{const p=document.querySelector('.exam-mode-tools');const toggle=[...p.querySelectorAll('label')].find(l=>l.textContent.includes('待同步快照')).querySelector('input');toggle.click();window.__realFetch=window.fetch;window.fetch=(url,opts)=>String(url).includes('/api/exam-draft')&&opts?.method==='POST'?Promise.reject(new TypeError('synthetic network loss')):window.__realFetch(url,opts);[...p.querySelectorAll('button')].find(b=>b.textContent==='保存跨设备草稿').click();})()");
    await until("!!OfflineWorkspace.read(Hub.packet.id) && document.querySelector('.exam-mode-tools').textContent.includes('待同步快照仍保留')");
    await js("window.fetch=window.__realFetch;window.dispatchEvent(new Event('online'))");
    await until("!OfflineWorkspace.read(Hub.packet.id) && document.querySelector('.exam-mode-tools').textContent.includes('已保存本次点击时的作答')");
    await js("window.__previousConfirm=window.confirm;window.confirm=()=>true;Hub.answers={};ExamWorkspace.index=0;Hub.writtenTimer.elapsed=55;WrittenAttempt.current().flags.clear();StudyFlow.renderMixed()");
    await js("Array.from(document.querySelectorAll('button')).find(b=>b.textContent==='读取跨设备草稿').click()");
    await until("document.querySelectorAll('.exam-gap-choices select')[2]?.value==='C'");
    assert.equal(await js("ExamWorkspace.index"), savedIndex);
    assert.equal(await js("Hub.writtenTimer.elapsed"), 0);
    assert.equal(await js("WrittenAttempt.current().id"),openingId)
    assert.equal(await js("WrittenAttempt.current().flags.size"),1)
    await js("document.querySelector('[data-exam-action=next]').click();document.querySelector('[data-exam-action=find-flag]').click()")
    assert.equal(await js("ExamWorkspace.index"),savedIndex)
    await js("(()=>{const slot=document.querySelectorAll('.exam-gap-choices select')[2];slot.value='B';slot.dispatchEvent(new Event('change'));Array.from(document.querySelectorAll('button')).find(b=>b.textContent==='读取跨设备草稿').click()})()")
    await until("document.querySelector('.exam-cloud-compare')?.textContent.includes('1 道答案不同')")
    assert.equal(await js("document.querySelectorAll('.exam-gap-choices select')[2].value"),'B')
    assert.ok(await js("document.querySelector('.exam-cloud-compare').textContent.includes('--C')"))
    await js("Array.from(document.querySelectorAll('.exam-cloud-compare button')).find(b=>b.textContent==='使用云端版本').click()")
    await until("document.querySelectorAll('.exam-gap-choices select')[2]?.value==='C'")
    console.log('PASS: cross-device attempt ID, marked question, current position and explicit conflict comparison at width '+width)
    await js("location.hash='#studio'");
    await until("!!document.querySelector('#tier-form')");
    await js("window.confirm=window.__previousConfirm");
  }
  // Lose the paper receipt after the D1 write. The original paper must
  // remain open and resending it must not create a second revision.
  await js(`(()=>{
    const request=window.fetch
    window.fetch=async (path,init)=>{
      const response=await request(path,init)
      if(String(path)==='/api/archive'&&init?.method==='POST'&&response.status===201&&JSON.parse(init.body).kind==='packet'){
        window.fetch=request
        window.__paperReceipt=(await response.json()).record
        return Response.json({error:'模拟组卷回执丢失'},{status:504})
      }
      return response
    }
  })()`)
  // Exercise real generated written practice, original input retention, review and independent redo.
  await js("location.hash='#studio'");
  await until("!!document.querySelector('#tier-form')");
  await js(`(()=>{const change=(el,value)=>{el.value=value;el.dispatchEvent(new Event('change',{bubbles:true}));};change(document.querySelector('#tier-school'),'pku');change(document.querySelector('#tier-subject'),'英语');const rows=Array.from(document.querySelectorAll('[data-tier-row]'));for(const r of rows)r.querySelector('[data-tier-field=count]').value=0;change(rows[0].querySelector('[data-tier-field=section]'),'reading');change(rows[0].querySelector('[data-tier-field=tier]'),'any');change(rows[0].querySelector('[data-tier-field=count]'),'2');for(const id of ['tier-attempted','tier-generated','tier-materials','tier-full-reading'])document.getElementById(id).checked=false;document.querySelector('#tier-preview-button').click();})()`);
  await until("!!document.querySelector('[data-tier-action=generate]')");
  const checkedPaper=await js("JSON.parse(TierStudio.confirmation.content).map(b=>b.id)");
  await js("document.querySelector('[data-tier-action=generate]').click()");
  await until("!!document.querySelector('.exam-mode-tools') && !Hub.busy");
  assert.equal(await js("document.querySelectorAll('.flow-mixed-paper .hub-reference').length"),0);
  assert.equal(await js("document.querySelector('.flow-mixed-paper').dataset.examView"),width===390?'single':'split');
  await until("!!window.__paperReceipt && !!document.querySelector('[data-hub=retry-packet-save]')");
  assert.deepEqual(await js("Hub.packet.blocks.map(b=>b.id)"),checkedPaper);
  const createdPaper=await js("window.__paperReceipt.id");
  assert.equal(await js("Hub.packet.id"),createdPaper);
  assert.equal(await js("Hub.packetMeta.revision"),0);
  await js("(()=>{const button=document.querySelector('[data-hub=retry-packet-save]');button.click();button.click()})()");
  await until("Hub.packetMeta?.revision===1 && !document.querySelector('[data-hub=retry-packet-save]')");
  assert.equal(await js("Hub.packetMeta.id"),createdPaper);
  assert.equal(await js("Object.keys(sessionStorage).some(k=>k.endsWith(':'+Hub.packet.id))"),false);
  console.log('PASS: paper receipt dropped after commit and replayed without a duplicate at width '+width);
  // Review an unanswered objective item, retry it, then return to the same analysis.
  await js("StudyFlow.mixedResult=WorkflowEngine.grade(Hub.packet,Hub.answers);Hub.review=true;StudyFlow.renderMixed()");
  await js("document.querySelector('.exam-active-question [data-flow=retry-question]').click()");
  await until("!!document.querySelector('.exam-active-question dialog[open]')");
  await js("(()=>{const dialog=document.querySelector('dialog[open]'),q=Hub.packet.blocks[0].questions[0];dialog.querySelector('input[value='+q.answer+']').click();dialog.querySelector('form').requestSubmit()})()");
  assert.equal(await js("document.querySelector('dialog[open] [role=status]').textContent"),'本次作答正确。');
  assert.equal(await js("Object.keys(Hub.answers).length"),0);
  await js("document.querySelector('dialog[open] [data-return]').click()");
  await until("document.activeElement.matches('[data-flow=retry-question]')");
  await js("document.activeElement.click();const d=document.querySelector('dialog[open]');d.querySelector('input').click();d.querySelector('form').requestSubmit();d.querySelector('[data-next-review]').click()");
  await until("document.querySelector('.exam-active-question dialog[open]')?.getAttribute('aria-label')==='重做第 2 题'");
  await js("document.querySelector('dialog[open] [data-return]').click()");
  await until("!document.querySelector('dialog[open]')");
  await js("Hub.review=false;StudyFlow.mixedResult=null;StudyFlow.renderMixed();document.querySelector('[data-exam-action=prev]').click()");
  await js("document.querySelector('.exam-active-question input[type=radio]').click()");
  const firstAnswer=await js("Hub.answers[Hub.packet.blocks[0].questions[0].id]");
  const expectedQuestions=await js("Hub.packet.blocks.flatMap(block=>block.questions).length");
  assert.deepEqual(await js("(() => { const p=document.querySelector('#exam-answered');return [p.value,p.max] })()"),[1,expectedQuestions]);
  await js("document.querySelector('[data-exam-action=next]').click()");
  assert.equal(await js("document.querySelectorAll('.exam-active-question:not(.exam-filter-hidden)').length"),1);
  await js("document.querySelector('[data-exam-mode=all]').click()");
  assert.equal(await js("Hub.answers[Hub.packet.blocks[0].questions[0].id]"),firstAnswer);
  await js("document.querySelector('[data-exam-action=flag]').click();document.querySelector('[data-hub=written-timer]').click()")
  assert.ok(await js("Hub.writtenTimer.running"))
  await js("Hub.writtenTimer.lastStart-=4100;Hub.pauseTimer()")
  assert.ok(await js("JSON.parse(localStorage.getItem(StudyFlow.draftKey(Hub.packet.id))).elapsedSeconds>=4"))
  await js("window.__savedConfirm=window.confirm;window.confirm=()=>false;location.hash='#today'");
  await until("location.hash.startsWith('#packet/') && !!document.querySelector('.exam-mode-tools')");
  await js("window.confirm=window.__savedConfirm;window.__examReload=true");
  // The browser may suppress beforeunload without a trusted user gesture.
  // Scope the optional dialog handler to this reload only, never later confirm dialogs.
  let reloadDialog, reloadDialogError;
  const onReloadDialog=({data})=>{
   const msg=JSON.parse(data);
   if(msg.method!=='Page.javascriptDialogOpening'||msg.params?.type!=='beforeunload'||reloadDialog)return;
   reloadDialog=send('Page.handleJavaScriptDialog',{accept:true}).catch(error=>{reloadDialogError=error;});
  };
  socket.addEventListener('message',onReloadDialog);
  try{
   await send('Page.reload');await until("!window.__examReload");await until("!!document.querySelector('.exam-mode-tools')");
   if(reloadDialog)await reloadDialog;
   if(reloadDialogError)throw reloadDialogError;
  }finally{socket.removeEventListener('message',onReloadDialog);}
  assert.equal(await js("Hub.answers[Hub.packet.blocks[0].questions[0].id]"),firstAnswer);
  assert.equal(await js("ExamWorkspace.index"),1);
  assert.ok(await js("Hub.writtenTimer.elapsed>=4 && !Hub.writtenTimer.running"))
  assert.equal(await js("document.querySelector('[data-exam-action=flag]').getAttribute('aria-pressed')"),'true')
  assert.equal(await js("document.querySelectorAll('.exam-card-number.exam-flagged').length"),1)
  await js("window.__savedConfirm=window.confirm;window.confirm=()=>true;location.hash='#today'");
  await until("document.querySelector('#today-continue')?.innerText.includes('本机草稿')");
  await until("!!document.querySelector('#learn-day [data-learn-jump]')");
  assert.match(await js("document.querySelector('[data-resume-progress]').textContent"),/停在第 2 题/);
  assert.match(await js("document.querySelector('[data-resume-progress]').textContent"),/标记 1 题/);
  await screenshot('resume-'+width);
  await js("window.confirm=window.__savedConfirm;document.querySelector('#today-continue').click()");
  await until("!!document.querySelector('.exam-mode-tools') && ExamWorkspace.index===1");
  // Let the real Worker commit. Only the response to the browser goes missing.
  await js(`(()=>{
    const request=window.fetch;
    window.fetch=async (path,init)=>{
      const response=await request(path,init)
      if(String(path)==='/api/archive' && init?.method==='POST' && response.status===201 &&
         JSON.parse(init.body).kind==='written-attempt') {
        window.fetch=request
        window.__savedReceipt=(await response.json()).record
        return Response.json({error:'模拟回执丢失'},{status:504})
      }
      return response
    }
  })()`)
  await js("(()=>{for(const q of Hub.packet.blocks.flatMap(b=>b.questions)){const input=document.querySelector('[data-flow-answer=\\\"'+q.id+'\\\"][value=\\\"'+q.answer+'\\\"]');if(input&&!input.checked)input.click();}document.querySelector('[data-flow=submit-mixed]').click()})()");
  await until("!!window.__savedReceipt && !Hub.busy && StudyFlow.mixedSaveError.includes('模拟回执丢失')")
  const savedReceipt=await js("window.__savedReceipt")
  const submittedId=await js("Hub.packet.id")
  assert.equal(await js("JSON.parse(localStorage.getItem(StudyFlow.draftKey(Hub.packet.id))).pending.meta.id"),savedReceipt.id)
  reloadDialog=undefined;reloadDialogError=undefined
  socket.addEventListener('message',onReloadDialog)
  try{
    await js("window.__examReload=true")
    await send('Page.reload')
    await until("!window.__examReload && typeof StudyFlow!=='undefined' && StudyFlow.mixedSaveError.includes('上次交卷')")
    if(reloadDialog)await reloadDialog
    if(reloadDialogError)throw reloadDialogError
  }finally{socket.removeEventListener('message',onReloadDialog)}
  assert.equal(await js("Hub.writtenMeta"),null)
  await js("document.querySelector('[data-flow=submit-mixed]').click()")
  await until("!!Hub.writtenMeta && !Hub.busy && !!document.querySelector('.flow-mixed-result')");
  assert.ok(await js("document.querySelectorAll('.flow-mixed-paper .hub-reference').length>0"));
  await js("document.querySelector('[data-exam-action=wrong]').click()");
  assert.equal(await js("document.querySelector('#exam-empty').hidden"),false);
  assert.deepEqual(await js("Hub.writtenMeta"),savedReceipt)
  assert.equal(await js("localStorage.getItem(StudyFlow.draftKey(Hub.packet.id))"),null)
  await js("document.querySelector('[data-flow=submit-mixed]').click()")
  await until("!Hub.busy && !!Hub.writtenMeta")
  const submitted=await db.prepare("SELECT id,revision FROM archive_records WHERE owner_id=? AND kind='written-attempt' AND json_extract(payload,'$.packet.id')=?").bind('browser-fixture',submittedId).all()
  assert.deepEqual(submitted.results,[{id:savedReceipt.id,revision:1}])
  console.log('PASS: lost submission receipt, page reload, explicit retry and repeated click keep one revision at width '+width)
  const attemptId=await js("Hub.writtenMeta.id");
  await js("window.__savedConfirm=window.confirm;window.confirm=()=>true;document.querySelector('[data-exam-action=redo]').click();window.confirm=window.__savedConfirm");
  assert.equal(await js("Object.keys(Hub.answers).length"),0);
  assert.equal(await js("Hub.writtenMeta===null && !Hub.review && !document.querySelector('.flow-mixed-paper .hub-reference')"),true);
  await js('Hub.api(\'?id=\'+'+JSON.stringify(encodeURIComponent(attemptId))+').then(r=>window.__originalAttempt=r.id)');
  await until('window.__originalAttempt==='+JSON.stringify(attemptId));
  await js("location.hash='#studio'");
  await until("!!document.querySelector('#tier-form')");
  console.log('PASS: written views, review gate, draft reload, navigation cancellation and new practice at width '+width);
  if (width > 900) {
    await js("void Hub.createPacket(HubEngine.makeWritten({bank,hub:Hub.data,schoolId:'pku',subject:'英语',scope:'reading',count:5,minutes:30}))");
    await until("!!document.querySelector('[data-legacy-written] .exam-active-question') && !Hub.busy");
    await js("document.querySelector('.exam-active-question input').click(); document.querySelector('[data-exam-action=next]').click()");
    assert.equal(await js("Object.keys(Hub.answers).length"), 1);
    assert.equal(await js("document.querySelectorAll('.exam-active-question:not(.exam-filter-hidden)').length"), 1);
    await js("document.querySelector('[data-exam-action=focus]').click()");
    assert.equal(await js("getComputedStyle(document.querySelector('#screen')).position"), 'fixed');
    await js("document.querySelector('[data-exam-action=focus]').click()");
    assert.equal(await js("!!document.querySelector('.exam-focus')"), false);
    await js("document.querySelector('[data-hub=written-submit]').click()")
    await until("!Hub.busy && Hub.writtenMeta?.revision===1")
    const legacyReceipt=await js("Hub.writtenMeta")
    await js("document.querySelector('[data-hub=written-submit]').click()")
    await until("!Hub.busy")
    assert.deepEqual(await js("Hub.writtenMeta"),legacyReceipt)
    assert.equal(await js("localStorage.getItem(StudyFlow.draftKey(Hub.packet.id))"),null)

    await js("location.hash='#studio'");
    await until("!!document.querySelector('#tier-form')");
  }
  // Pinned routes restore configuration within the same tab; private assistant preview never calls the model.
  await js("location.hash='#studio'");
  await until("!!document.querySelector('#tier-form') && !!document.querySelector('#work-tab-pin')");
  await js("document.querySelector('#tier-minutes').value='37';document.querySelector('#tier-minutes').dispatchEvent(new Event('input',{bubbles:true}));if(!document.querySelector('#work-tab-pin').disabled)document.querySelector('#work-tab-pin').click();location.hash='#today'");
  await until("!!document.querySelector('.shell-home-actions')");
  await js("document.querySelector('#work-tabs a[href=\\\"#studio\\\"]').click()");
  await until("document.querySelector('#tier-minutes')?.value==='37'");
  await js("document.querySelector('#context-assistant-open').click();document.querySelector('#ca-terms').value='物哀';document.querySelector('#ca-search').requestSubmit()");
  await until("!!document.querySelector('#ca-hits input')");
  await js("document.querySelector('#ca-hits input').click();document.querySelector('#ca-question').value='材料如何解释物哀？';document.querySelector('#ca-prepare').click()");
  const beforeContext=researchCalls;
  await until("!!document.querySelector('#ca-preview button') && document.querySelector('#ca-preview').innerText.includes('qa-browser')");
  assert.equal(researchCalls,beforeContext);
  fakeResearch({findings:[{statement:'助手研究草稿',evidence:[{source:'S1',quote:'物哀'}]}],limitations:['仅依据片段'],questions:['如何比较语境？']});
  await js("document.querySelector('#ca-preview button').click()");
  await until("document.querySelector('#ca-results')?.innerText.includes('助手研究草稿')");
  assert.equal(researchCalls,beforeContext+1);
  assert.equal(await js("!!document.querySelector('#ca-preview button')"),false);
  await js("document.querySelector('#ca-source-mode').value='excerpt';document.querySelector('#ca-source-mode').dispatchEvent(new Event('change'));document.querySelector('#ca-excerpt').value='fixture 物哀 excerpt';document.querySelector('#ca-prepare').click()");
  await until("document.querySelector('#ca-preview pre')?.textContent==='fixture 物哀 excerpt'");
  assert.equal(researchCalls,beforeContext+1);
  await js("document.querySelector('#ca-excerpt').value='edited excerpt';document.querySelector('#ca-excerpt').dispatchEvent(new Event('input'))");
  assert.equal(await js("!!document.querySelector('#ca-preview button')"),false);
  await js("document.querySelector('#ca-close').click()");
  await until("!document.querySelector('#context-assistant').open && !document.querySelector('#ca-results').innerText");
  console.log('PASS: pinned study tabs, restored configuration, private source preview and confirmed assistant analysis at width '+width);
  // Submit a real graded answer, then keep that attempt ID through revision and practice.
  await js("location.hash='#studio'");
  await until("!!document.querySelector('#tier-form')");
  await js(`(()=>{const change=(el,value)=>{el.value=value;el.dispatchEvent(new Event('change',{bubbles:true}));};change(document.querySelector('#tier-school'),'pku');change(document.querySelector('#tier-subject'),'英语');const rows=Array.from(document.querySelectorAll('[data-tier-row]'));for(const r of rows)r.querySelector('[data-tier-field=count]').value=0;change(rows[0].querySelector('[data-tier-field=section]'),'mc');change(rows[0].querySelector('[data-tier-field=tier]'),'any');change(rows[0].querySelector('[data-tier-field=count]'),'1');for(const id of ['tier-attempted','tier-generated','tier-materials','tier-full-reading'])document.getElementById(id).checked=false;document.querySelector('#tier-preview-button').click();})()`);
  await until("!!document.querySelector('[data-tier-action=generate]')");
  await js("document.querySelector('[data-tier-action=generate]').click()");
  await until("!!document.querySelector('.exam-active-question') && !Hub.busy");
  const reportFixture=await js("(()=>{const q=Hub.packet.blocks[0].questions[0];return {tag:q.tag,wrong:q.answer==='A'?'B':'A'};})()");
  await js(`document.querySelector('.exam-active-question input[value=${reportFixture.wrong}]').click();document.querySelector('[data-flow=submit-mixed]').click()`);
  await until("!!Hub.writtenMeta && !Hub.busy && !!document.querySelector('.flow-mixed-result')");
  const reportRecord=await js("Hub.writtenMeta.id");
  await until("!!document.querySelector('[data-flow=archive-attempt-errors]')");
  await js("document.querySelector('[data-flow=archive-attempt-errors]').click()");
  await until("location.hash.startsWith('#mistake/') && !!document.querySelector('a[href*=reviewError]')");
  const archivedId=await js("location.hash.slice('#mistake/'.length)");
  const archived=await db.prepare("SELECT payload FROM archive_records WHERE owner_id=? AND id=? AND kind='error-set'").bind('browser-fixture',archivedId).first();
  assert.equal(JSON.parse(archived.payload).sourceAttemptId,reportRecord);
  assert.equal(await js("new URL(document.querySelector('a[href*=reviewError]').href).searchParams.get('reviewError')"),archivedId);
  await js("location.hash='#report'");
  await until("!!document.querySelector('#report-breakdown h2') && !!document.querySelector('[data-report-action=practice]')");
  assert.ok(await js("!!document.querySelector('#report-performance')"));
  const linkedQuestion='#attempt/'+reportRecord+'/q/1'
  assert.equal(await js(`!!document.querySelector('.report-topic-list a[href="${linkedQuestion}"]')`),true)
  await js(`document.querySelector('.report-topic-list a[href="${linkedQuestion}"]').click()`)
  await until(`location.hash==='${linkedQuestion}'&&!!document.querySelector('.flow-mixed-result')&&Hub.review&&ExamWorkspace.index===0`)
  await js("location.hash='#report'")
  await until("!!document.querySelector('#report-breakdown h2') && !!document.querySelector('[data-report-action=practice]')")
  const reportIndex=await js("QualityUI.lastReport.tags.findIndex(t=>t.subject==='英语'&&t.tag==="+JSON.stringify(reportFixture.tag)+")");
  assert.ok(reportIndex>=0,'real wrong-question tag appears');
  assert.equal(await js("QualityUI.lastReport.tags["+reportIndex+"].sources.some(s=>s.id==="+JSON.stringify(reportRecord)+")"),true);
  await js("document.querySelector('[data-report-action=practice][data-report-index=\\\""+reportIndex+"\\\"]').click()");
  await until("!!document.querySelector('[data-rp-school]')");
  await js(`(()=>{
    const form=document.querySelector('#report-practice-panel')
    const change=(s,value)=>{const f=form.querySelector(s);f.value=value;f.dispatchEvent(new Event('change',{bubbles:true}))}
    change('[data-rp-school]','pku')
    change('[data-rp-section]','mc')
    const refresh=PublicApp.refreshPrivateImports
    PublicApp.refreshPrivateImports=()=>new Promise(resolve=>{
       window.__resumeTopic=()=>{PublicApp.refreshPrivateImports=refresh;resolve()}
    })
    form.querySelector('[data-rp-repeat]').click()
    form.querySelector('[data-rp-preview]').click()
  })()`)
  await until("!!window.__resumeTopic")
  await js("document.querySelector('[data-rp-repeat]').click();window.__resumeTopic()")
  await until("!document.querySelector('[data-rp-preview]').disabled")
  assert.equal(await js("document.querySelector('[data-rp-result]').childElementCount"),0)
  await js("document.querySelector('[data-rp-school]').value='pku';document.querySelector('[data-rp-school]').dispatchEvent(new Event('change'));document.querySelector('[data-rp-section]').value='mc';document.querySelector('[data-rp-repeat]').click();document.querySelector('[data-rp-preview]').click()");
  await until("!!document.querySelector('[data-rp-result] button')");
  assert.equal(await js("location.hash"),'#report');
  await js("document.querySelector('[data-rp-result] button').click()");
  await until("location.hash.startsWith('#packet/') && !!document.querySelector('.exam-mode-tools') && !Hub.busy");
  assert.equal(await js("Hub.packet.blocks.every(b=>b.questions.some(q=>q.tag==="+JSON.stringify(reportFixture.tag)+"))"),true);
  await js(`(()=>{const q=Hub.packet.blocks[0].questions[0];document.querySelector('.exam-active-question input[value='+q.answer+']').click();const old=window.confirm;try{window.confirm=()=>true;document.querySelector('[data-flow=submit-mixed]').click();}finally{window.confirm=old;}})()`);
  await until("!!Hub.writtenMeta && !Hub.busy");
  assert.notEqual(await js("Hub.writtenMeta.id"),reportRecord);
  await js("location.hash='#report'");
  await until("!!document.querySelector('#report-breakdown h2')");
  await js("document.querySelector('[data-report-action=plan][data-report-index=\\\"'+QualityUI.lastReport.tags.findIndex(t=>t.subject==='英语'&&t.tag==="+JSON.stringify(reportFixture.tag)+")+'\\\"]').click()");
  await until("document.querySelector('[data-sp-quick] [name=title]')?.value.includes('复习')");
  assert.equal(await js("document.querySelector('[data-sp-quick] [name=title]').value"),'英语 · 复习 '+reportFixture.tag);
  assert.equal(await js("document.querySelector('[data-sp-quick] [name=minutes]').value"),'15');
  assert.equal(await js("document.querySelector('[data-sp-quick-budget]').textContent.includes('尚未保存')"),true);
  await js("document.querySelector('[data-sp-tab=week]').click()");
  await until("document.querySelector('[data-sp-body]')?.innerText.includes('月度进度')");
  console.log('PASS: learning report evidence, exact-tag confirmed practice, unsaved plan suggestion and monthly statistics at width '+width);
    // Reset the isolated fixture's week so the second viewport exercises creation rather than reuse.
  await db.prepare("DELETE FROM study_day_plans WHERE user_id=?").bind('browser-fixture').run();
  // Exercise the same compiled literature SPA served by the China gateway.
  await db.prepare("DELETE FROM literature_reading_desks WHERE user_id=?").bind('browser-fixture').run();
  await send('Page.navigate',{url:base+'/literature#reader'});
  await until("!!document.querySelector('select[aria-label=研习作品] option[value=world_en-hamlet]')");
  const setReact=(selector,value)=>"(()=>{const x=document.querySelector("+JSON.stringify(selector)+");const proto=x.tagName==='SELECT'?HTMLSelectElement.prototype:x.tagName==='TEXTAREA'?HTMLTextAreaElement.prototype:HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(proto,'value').set.call(x,"+JSON.stringify(value)+");x.dispatchEvent(new Event(x.tagName==='SELECT'?'change':'input',{bubbles:true}));})()";
  const readerButton=label=>"(()=>{const b=[...document.querySelectorAll('.reading-workbench button')].find(b=>b.textContent.trim()==="+JSON.stringify(label)+");if(!b||b.disabled)throw Error('Missing reader button '+ "+JSON.stringify(label)+");b.click();})()";
  await js(setReact('select[aria-label=研习作品]','world_en-hamlet'));
  await until("[...document.querySelectorAll('.reading-workbench button')].some(b=>b.textContent==='新增对照段落'&&!b.disabled)");
  await js(readerButton('新增对照段落'));
  await until("!!document.querySelector('.reader-edit textarea')");
  await js(setReact('[data-reader-field=originalSource]','QA edition p.1'));
  await js(setReact('[data-reader-field=translationSource]','QA translated p.2'));
  await js(setReact('[data-reader-field=original]','The last rose fell at dusk. She kept a petal to remember a friend.'));
  await js(setReact('[data-reader-field=translation]','合成译文'));
  await js(setReact('[data-reader-field=annotation]','QA note'));
  await js("document.querySelector('.reader-consent input').click()");
  await js(readerButton('保存研习记录与位置'));
  await until("document.querySelector('.reading-workbench')?.innerText.includes('已保存云端研习记录与阅读位置')");
  await js(readerButton('重新读取云端'));
  await until("document.querySelector('.reader-text')?.textContent==='The last rose fell at dusk. She kept a petal to remember a friend.' && document.querySelector('[data-reader-field=annotation]')?.value==='QA note'");
  await js(readerButton('编辑当前段落与版本'));
  await js(setReact('[data-reader-field=translation]','修改译文'));
  await until("document.querySelector('.reading-workbench [role=alert]')?.textContent.includes('旧选段')");
  await js("document.querySelector('.reader-consent input').click()");
  await js("([...document.querySelectorAll('.reading-workbench details')].find(d=>d.querySelector('summary')?.textContent==='AI 选段分析')).open=true");
  await js(setReact('[data-reader-field=question]','Compare meaning'));
  const callsBeforeReader=researchCalls;
  await js(readerButton('预览发送内容'));
  await until("document.querySelector('.reader-preview pre')?.textContent.includes('修改译文')");
  assert.equal(researchCalls,callsBeforeReader);
  assert.equal(await js("document.querySelector('.reader-preview pre').textContent.includes('QA note')"),false);
  await js(readerButton('确认批注对应当前版本'));
  await until("!document.querySelector('.reading-workbench [role=alert]') && !document.querySelector('.reader-preview')");
  await js(readerButton('保存研习记录与位置'));
  await until("document.querySelector('.reading-workbench')?.innerText.includes('无未保存修改')");
  assert.match(await js("document.querySelector('.reader-pagination span').textContent"),/1 \/ 1/);
  assert.equal(await js("Array.from(document.querySelectorAll('.reader-pagination button')).every(button=>button.disabled)"),true);
  await js(readerButton('新增对照段落'));
  await until("document.querySelector('.reader-pagination span')?.textContent.includes('2 / 2')");
  await js(readerButton('上一段'));
  await until("document.querySelector('.reader-pagination span')?.textContent.includes('1 / 2') && document.querySelector('.reader-text')?.textContent==='The last rose fell at dusk. She kept a petal to remember a friend.'");
  await js(readerButton('下一段'));
  await until("document.querySelector('.reader-pagination span')?.textContent.includes('2 / 2')");
  await js("(()=>{const confirm=window.confirm;try{window.confirm=()=>true;"+readerButton('重新读取云端')+";}finally{window.confirm=confirm;}})()");
  await until("document.querySelector('.reader-pagination span')?.textContent.includes('1 / 1')");
  assert.equal(await js("document.documentElement.scrollWidth<=innerWidth+1"),true);
  await until("!!document.querySelector('[data-workspace-kind=work] .wachi-context summary')");
  await js("document.querySelector('[data-workspace-kind=work] .wachi-context summary').click()");
  await until("document.querySelector('.wachi-context')?.textContent.includes('打开原文与译本')");
  await js("document.querySelector('.wachi-context button').click()");
  await until("document.querySelector('.wachi-context button')?.getAttribute('aria-pressed')==='true'");
  await js("document.querySelector('[data-workspace-open=history]').click()");
  await until("!!document.querySelector('.wachi-workspace-resume')");
  await js("Array.from(document.querySelectorAll('.wachi-activity-tabs button')).find(b=>b.textContent==='收藏').click()");
  await until("Array.from(document.querySelectorAll('.wachi-activity-list a')).some(a=>a.hash==='#reader')");
  await js("document.querySelector('.wachi-activity-list button').click()");
  await until("document.querySelector('.wachi-workspace-dialog')?.textContent.includes('暂未收藏资料')");
  await js("document.querySelector('.wachi-workspace-dialog header button').click()");
  assert.equal(await js("document.documentElement.scrollWidth<=innerWidth+1"),true);
  console.log('PASS: shared navigation, context, favorites and resume at width '+width);
  await js("document.querySelector('[data-global-search-open]').click()");
  await until("document.querySelector('#global-search-dialog')?.open===true");
  await js("document.querySelector('#gs-form input[name=q]').value='Shakespeare';document.querySelector('#gs-form select[name=category]').value='literature';document.querySelector('#gs-form').requestSubmit()");
  await until("Array.from(document.querySelectorAll('#gs-results a')).some(a=>new URL(a.href).searchParams.get('work')==='world_en-hamlet')");
  await js("Array.from(document.querySelectorAll('#gs-results a')).find(a=>new URL(a.href).searchParams.get('work')==='world_en-hamlet').click()");
  await until("!!document.querySelector('[role=dialog]')");
  await js("Array.from(document.querySelectorAll('[role=dialog] a')).find(a=>a.textContent.startsWith('打开专业研习')).click()");
  await until("document.querySelector('.reader-text')?.textContent==='The last rose fell at dusk. She kept a petal to remember a friend.'");
  await js(readerButton('将已保存原文选段记为笔记'));
  await until("Array.from(document.querySelectorAll('.reader-work a')).some(a=>a.textContent==='分析选段')");
  await js("Array.from(document.querySelectorAll('.reader-work a')).find(a=>a.textContent==='分析选段').click()");
  await until("document.querySelector('#dh-original-text')?.value==='The last rose fell at dusk. She kept a petal to remember a friend.'");
  await js("Array.from(document.querySelectorAll('.dh-work button')).find(b=>b.textContent==='保存到我的阅读资料').click()");
  await until("Array.from(document.querySelectorAll('.dh-work a')).some(a=>a.textContent==='将此原文版本用于训练')");
  await js(`(()=>{const labels=Array.from(document.querySelectorAll('.dh-work summary'));labels.find(s=>s.textContent==='把原文段落加入研究项目').click();const create=labels.find(s=>s.textContent==='用这份资料新建研究项目');create.click();create.parentElement.querySelector('textarea').value='如何理解这个选段？';create.parentElement.querySelector('button').click();})()`);
  await until("Array.from(document.querySelectorAll('.dh-work a')).some(a=>a.textContent==='打开新研究项目'&&a.href.includes('openProject='))");
  await js("Array.from(document.querySelectorAll('.dh-work button')).find(b=>b.textContent==='计算并保存').click()");
  await until("document.querySelector('.dh-work ol li button')?.textContent.length>0");
  const trainingUrl=await js("Array.from(document.querySelectorAll('.dh-work a')).find(a=>a.textContent==='将此原文版本用于训练').href");
  const projectUrl=await js("Array.from(document.querySelectorAll('.dh-work a')).find(a=>a.textContent==='打开新研究项目').href");
  const sourceId=new URL(trainingUrl).searchParams.get('trainId');
  await send('Page.navigate',{url:projectUrl});
  await until("!!document.querySelector('[data-bench=bench-plan]')");
  await fill('[data-bench=bench-plan] [name=theme]','文学选段细读');
  await js("document.querySelector('[data-bench=bench-plan] button').click()");
  await until("document.querySelector('[data-bench-status]')?.textContent==='已保存。'");
  await js("Array.from(document.querySelectorAll('[data-project-workbench] summary')).find(x=>x.textContent.startsWith('假设与证据')).click()");
  await fill('[data-bench=bench-hypothesis] [name=claim]','这条判断必须回到所选文字。');
  await js("document.querySelector('[data-bench=bench-hypothesis] button').click()");
  await until("!!document.querySelector('[data-bench=bench-evidence]')");
  const evidenceForm='[data-bench=bench-evidence]';
  await js(`(()=>{const f=document.querySelector('${evidenceForm}');f.closest('details').open=true;const kind=f.querySelector('[data-kind]');kind.value='text';kind.dispatchEvent(new Event('change'));f.querySelector('[data-search]').click();})()`);
  await until(`Array.from(document.querySelectorAll('${evidenceForm} [data-source-id] option')).some(o=>o.value===${JSON.stringify(sourceId)})`);
  await fill(evidenceForm+' [data-source-id]',sourceId);
  await fill(evidenceForm+' [data-passage]','p1');
  await js(`document.querySelector('${evidenceForm} [data-peek]').click()`);
  await until(`document.querySelector('${evidenceForm} [data-source-preview]')?.textContent.includes('The last rose fell at dusk. She kept a petal to remember a friend.')`);
  await fill(evidenceForm+' [name=quote]','The last rose fell at dusk. She kept a petal to remember a friend.');
  await fill(evidenceForm+' [name=reason]','引用同一选段。');
  await js(`document.querySelector('${evidenceForm}').requestSubmit()`);
  await until("document.querySelector('[data-remove-evidence]')!==null");
  await fill('[data-bench=bench-update-hypothesis] [name=judgment]','判断仅适用于此选段。');
  await js("document.querySelector('[data-bench=bench-update-hypothesis] [name=confirmed]').click();document.querySelector('[data-bench=bench-update-hypothesis]').requestSubmit()");
  await until("document.querySelector('[data-project-workbench]')?.textContent.includes('本人已确认')");
  await js("Array.from(document.querySelectorAll('[data-project-workbench] summary')).find(x=>x.textContent.startsWith('研究报告与归档')).click()");
  await fill('[data-bench=bench-draft] [name=method]','回到原文定位。');
  await fill('[data-bench=bench-draft] [name=conclusion]','结论限于保留的文字证据。');
  await js("document.querySelector('[data-bench=bench-draft]').requestSubmit()");
  await until("document.querySelector('[data-bench-status]')?.textContent==='已保存。' && document.querySelector('[data-bench=bench-draft] [name=conclusion]')?.value==='结论限于保留的文字证据。'");
  await js("document.querySelector('[data-archive]').click()");
  await until("!!document.querySelector('[data-report]')");
  await js("document.querySelector('[data-report]').click()");
  await until("document.querySelector('[data-report-body]')?.textContent.includes('The last rose fell at dusk. She kept a petal to remember a friend.')");
  assert.equal(await js("!!document.querySelector('[data-report-body] a[href*=passage]')"),true);
  assert.equal(await js("document.documentElement.scrollWidth<=innerWidth+1"),true);
  console.log('PASS: reading → note → saved text → project → exact evidence → archived report at width '+width);
  await send('Page.navigate',{url:trainingUrl});
  const grounded='[aria-label=资料驱动出题]';
  const groundedButton=label=>`Array.from(document.querySelectorAll('${grounded} button')).find(b=>b.textContent.startsWith(${JSON.stringify(label)}))`;
  await until(`document.querySelector('${grounded}')?.textContent.includes('已选用明确版本')`);
  await until(`Array.from(document.querySelectorAll('${grounded} select option')).some(o=>o.value==='cn-mc')`);
  const selectLabel=(label,val)=>js(`(()=>{const el=Array.from(document.querySelectorAll('${grounded} label')).find(x=>x.firstChild?.textContent===${JSON.stringify(label)}).querySelector('select');el.value=${JSON.stringify(val)};el.dispatchEvent(new Event('change',{bubbles:true}));})()`);
  await selectLabel('题型','cn-mc');
  await selectLabel('题量','3');
  await js(groundedButton('预览实际发送材料')+'.click()');
  await until(`document.querySelector('${grounded} .community-preview')?.textContent.includes('The last rose fell at dusk. She kept a petal to remember a friend.')`);
  assert.equal(await js(groundedButton('确认并生成')+'.disabled'),true);
  const questionTitles=['识别材料','核对措辞','区分原文和评论'];
  const stems=width===390
    ? ['根据「The last rose fell at dusk. She kept a petal to remember a friend.」，花在什么时候落下？','根据「She kept a petal to remember a friend.」，她留下什么？','根据「She kept a petal to remember a friend.」，留下花瓣的目的是什么？']
    : ['「The last rose fell at dusk. She kept a petal to remember a friend.」中，由花瓣引出的主要情感是什么？','对照「The last rose fell at dusk. She kept a petal to remember a friend.」，哪项准确复述了两个动作的先后？','根据「The last rose fell at dusk. She kept a petal to remember a friend.」，哪项解读有明确文字依据？'];
  const choices=width===390
    ? [['黄昏','拂晓','正午','深夜'],['一片花瓣','一封信','整株玫瑰','一张照片'],['纪念朋友','记录季节','观察花色','装饰房间']]
    : [['对朋友的怀念','对新旅程的期盼','对夜色的恐惧','对离开城市的欣慰'],['玫瑰落下后，她留下花瓣','她保存花瓣后，玫瑰才落下','朋友到达后，她摘下玫瑰','日出时，她把花瓣扔掉'],['留下花瓣是为了记住朋友','朋友曾托她保管花瓣','玫瑰由朋友赠送','她准备明天把玫瑰送给朋友']];
  const explanations=width===390
    ? ['at dusk 明确交代时间为黄昏。','a petal 指一片花瓣。','to remember a friend 明确交代动作的目的。']
    : ['to remember a friend 交代留花瓣是为了纪念朋友。','前一句写落花，后一句写留下花瓣。','原文只交代留花瓣的目的，没有交代送花者、嘱托或计划。'];
  const callsBefore=researchCalls;
  fakeResearch({items:stems.map((stem,i)=>({title:questionTitles[i]+' · 阶段七 '+width,text:'',questions:[{stem,options:choices[i],answer:'A',analysis:explanations[i],tag:'物哀',evidence:[{source:'S1',paragraph:1,quote:'The last rose fell at dusk. She kept a petal to remember a friend.'}]}]}))});
  fakeResearch({reviews:stems.map((_,i)=>({n:i+1,ok:true,answer:'A',reason:explanations[i]}))});
  await js(`document.querySelector('${grounded} .community-preview input[type=checkbox]').click();${groundedButton('确认并生成')}.click()`);
  await until(`!!(${groundedButton('保存到我的题库')})`);
  assert.equal(researchCalls,callsBefore+2);
  await js(groundedButton('保存到我的题库')+'.click()');
  await until(`document.querySelector('${grounded}')?.textContent.includes('已保存到个人题库')`);
  await js(`document.querySelector('${grounded} a[href="/#studio"]').click()`);
  await until("!!document.querySelector('[data-ai-action=tab]')");
  await js("document.querySelector('[data-ai-action=tab]').click()");
  await until("!!document.querySelector('[data-ai-action=compose-bank]')");
  await js("(()=>{const s=document.querySelector('#ai-subject');s.value='语文';s.dispatchEvent(new Event('change',{bubbles:true}));document.querySelector('[data-ai-action=compose-bank]').click();})()");
  await until("!!document.querySelector('.exam-mode-tools') && !Hub.busy");
  const sourcedQuestions=await js("Hub.packet.blocks.flatMap(b=>b.questions).filter(q=>q.evidence?.some(e=>e.id==="+JSON.stringify(sourceId)+")).length");
  assert.ok(sourcedQuestions>=3);
  await js("(()=>{document.querySelector('[data-exam-mode=all]').click();for(const q of Hub.packet.blocks.flatMap(b=>b.questions)){const el=document.querySelector('[data-flow-answer=\"'+q.id+'\"][value=\"B\"]');if(el&&!el.checked)el.click();}document.querySelector('[data-flow=submit-mixed]').click();})()");
  await until("!!Hub.writtenMeta && !Hub.busy && !!document.querySelector('.flow-mixed-result')");
  const crossAttempt=await js("Hub.writtenMeta.id");
  await js("location.hash='#report'");
  await until("Array.from(document.querySelectorAll('article')).some(a=>a.textContent.includes('物哀')&&a.querySelector('a[href*=genji]'))");
  assert.equal(await js("QualityUI.lastReport.tags.some(t=>t.tag==='物哀'&&t.uniqueWrong>=2&&t.sources.some(s=>s.id==="+JSON.stringify(crossAttempt)+"))"),true);
  await js("Array.from(document.querySelectorAll('article')).find(a=>a.textContent.includes('物哀')&&a.querySelector('a[href*=genji]')).querySelector('a[href*=genji]').click()");
  await until("document.querySelector('.reader-work h3')?.textContent.includes('源氏物语')");
  assert.equal(await js("document.documentElement.scrollWidth<=innerWidth+1"),true);
  await js("document.querySelector('[data-workspace-open=history]').click()");
  await until("!!document.querySelector('.wachi-activity-tabs')");
  await js("Array.from(document.querySelectorAll('.wachi-activity-tabs button')).find(b=>b.textContent==='AI 使用记录').click()");
  await until("Array.from(document.querySelectorAll('.wachi-activity-list li')).some(row=>row.textContent.includes('AI 出题'))");
  await js("Array.from(document.querySelectorAll('.wachi-activity-list li')).find(row=>row.textContent.includes('AI 出题')).querySelector('button').click()");
  await until("document.querySelector('.wachi-workspace-dialog pre')?.textContent.includes('物哀')");
  await js("Array.from(document.querySelectorAll('.wachi-workspace-dialog button')).find(b=>b.textContent==='确认采纳').click()");
  await until("document.querySelector('.wachi-workspace-dialog')?.textContent.includes('已确认')");
  await js("document.querySelector('.wachi-workspace-dialog header button').click()");
  console.log('PASS: versioned material → consent → AI generation and audit → private bank → scored attempt → knowledge recommendation at width '+width);
  console.log('PASS: real literature SPA aligned reading, cloud position, stale annotation and no-charge AI preview at width '+width);
  await send('Page.navigate',{url:base+'/literature#relations'});
  await until("document.querySelector('[data-domain] details a')?.href.includes('Gitanjali')");
  assert.equal(await js("document.documentElement.scrollWidth<=innerWidth+1"),true);
  await send('Page.navigate',{url:base+'/literature#transmission'});
  await until("document.querySelector('.domain-transmission ol')?.textContent.includes('长恨歌')");
  await until("document.querySelector('.domain-transmission [aria-label=跨文化对照]')?.textContent.includes('学术图录支持')");
  assert.equal(await js("document.documentElement.scrollWidth<=innerWidth+1"),true);
  await js("(()=>{const s=document.querySelector('.domain-transmission select');s.value='zen-literature';s.dispatchEvent(new Event('change',{bubbles:true}));})()");
  await until("document.querySelector('.domain-transmission ol')?.textContent.includes('暧昧的日本与我')");
  await js("Array.from(document.querySelectorAll('.domain-transmission ol a')).find(a=>a.textContent==='暧昧的日本与我').click()");
  await until("document.querySelector('[data-domain] h3')?.textContent==='暧昧的日本与我'");
  console.log('PASS sourced literary transmission, comparison and entity navigation at width '+width);
  await send('Page.navigate',{url:base+'/literature?work=research_12#reader'});
  await until("document.querySelector('.reader-work a')?.textContent.includes('查看作品')");
  await js("document.querySelector('.reader-work a').click()");
  await until("document.querySelector('[data-domain] h3')?.textContent==='我是猫'");
  await js("Array.from(document.querySelectorAll('[data-domain] a')).find(a=>a.textContent==='在私人图谱中查看和建立关联').click()");
  await until("Array.from(document.querySelectorAll('.kg-panel h2')).some(x=>x.textContent==='我是猫')");
  assert.equal(await js("document.documentElement.scrollWidth<=innerWidth+1"),true);
  console.log('PASS shared catalog to relation network and personal graph at width '+width);
  // Stage 4.1: real map markers, language filters, timeline events and evidence links.
  await send('Page.navigate',{url:base+'/literature#atlas'});
  await until("document.querySelector('.literary-atlas h2')?.textContent.includes('文学地图与作家时间轴')");
  await until("document.querySelectorAll('.atlas-map-marker').length>=20");
  assert.equal(await js("document.documentElement.scrollWidth<=innerWidth+1"),true);
  await js("document.querySelector('.atlas-map-marker[aria-label^=\"绍兴\"]').dispatchEvent(new MouseEvent('click',{bubbles:true}))");
  await until("document.querySelector('.atlas-detail-panel')?.innerText.includes('鲁迅')");
  await js("document.querySelector('.atlas-view-switch button:nth-child(2)').click()");
  await until("document.querySelector('.atlas-event')?.innerText.includes('出生于')");
  await js("(()=>{const x=document.querySelector('.atlas-filters select');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(x,'ja');x.dispatchEvent(new Event('change',{bubbles:true}));})()");
  await until("document.querySelector('.atlas-timeline')?.innerText.includes('夏目漱石')");
  assert.equal(await js("document.querySelector('.atlas-timeline a[href*=\"ndl.go.jp\"]')!==null"),true);
  await js("(()=>{const x=document.querySelector('.atlas-filters input[type=number]');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(x,'1900');x.dispatchEvent(new Event('input',{bubbles:true}));x.dispatchEvent(new Event('change',{bubbles:true}));})()");
  await until("document.querySelector('.atlas-timeline')?.innerText.includes('夏目漱石')");
  assert.equal(await js("document.documentElement.scrollWidth<=innerWidth+1"),true);
  console.log('PASS stage 4.1 literary map, source-backed place details, language/year filters and timeline at width '+width);
  await send('Page.navigate',{url:base+'/literature#atlas'});
  await until("!!document.querySelector('.atlas-map-tools select')");
  await js("(()=>{const x=document.querySelector('.atlas-map-tools select');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(x,'哥伦比亚');x.dispatchEvent(new Event('change',{bubbles:true}));})()");
  await until("document.querySelectorAll('.atlas-map-marker').length===1");
  await js("document.querySelector('.atlas-place-list button').click()");
  await until("document.querySelector('.atlas-detail-panel')?.innerText.includes('生卒 1927–2014')");
  await js("document.querySelector('.atlas-detail-panel .atlas-author-chip').click()");
  await until("Array.from(document.querySelectorAll('.atlas-reading-links a')).some(a=>a.textContent.includes('百年孤独'))");
  await js("Array.from(document.querySelectorAll('.atlas-reading-links a')).find(a=>a.textContent.includes('百年孤独')).click()");
  await until("!!document.querySelector('article[aria-label=百年孤独正文]')");
  await js("history.back()");
  await until("document.querySelector('.atlas-map-tools select')?.value==='哥伦比亚' && document.querySelector('.atlas-detail-panel h3')?.textContent==='加夫列尔·加西亚·马尔克斯'");
  assert.equal(await js("document.documentElement.scrollWidth<=innerWidth+1"),true);
  console.log('PASS literary map geographic filter, sourced life dates, star prose and restored selection at width '+width);

  // Stage 6: unified personal archive and private-source handoff to training.
  await send('Page.navigate',{url:base+'/literature#integration'});
  await until("document.querySelector('.cross-track-integration h2')?.textContent.includes('两条主线联动')");
  await until("document.querySelector('.cti-source[data-kind=private][data-id=research-fixture] .cti-source-action')!==null");
  assert.equal(await js("document.documentElement.scrollWidth<=innerWidth+1"),true);
  await js("document.querySelector('.cti-source[data-kind=private] .cti-source-action').click()");
  await until("document.querySelector('[aria-label=资料驱动出题]')?.textContent.includes('已选用明确版本')");
  assert.equal(await js("document.documentElement.scrollWidth<=innerWidth+1"),true);
  await send('Page.navigate',{url:base+'/literature#integration'});
  await until("document.querySelectorAll('.cti-archive-columns h4').length>=6");
  assert.equal(await js("['阅读历史','文本分析成果','学术文献收藏','学习计划'].every(title=>Array.from(document.querySelectorAll('.cti-archive-columns h4')).some(node=>node.textContent===title))"),true);
  assert.equal(await js("document.documentElement.scrollWidth<=innerWidth+1"),true);
  console.log('PASS stage 6 cross-track hub, personal archive categories, note handoff and mobile/desktop layout at width '+width);
  await until("window.__hezhiSearchReady===true");
  await js("document.querySelector('[data-global-search-open]').click()");
  await until("document.querySelector('#global-search-dialog')?.open===true");
  await js("document.querySelector('#gs-form input[name=q]').value='Hamlet';document.querySelector('#gs-form select[name=category]').value='literature';document.querySelector('#gs-form').requestSubmit()");
  await until("!!document.querySelector('#gs-results a[href*=world_en-hamlet]')");
  assert.equal(await js("document.documentElement.scrollWidth<=innerWidth+1"),true);
  await js("document.querySelector('#global-search-dialog').close()");
  await send('Page.navigate',{url:base+'/index.html#today'});
  await until("!!document.querySelector('[data-global-search-open]') && !document.querySelector('.topbar').inert");
  await js("document.dispatchEvent(new KeyboardEvent('keydown',{key:'k',ctrlKey:true,bubbles:true}))");
  await until("document.querySelector('#global-search-dialog')?.open===true");
  await js("document.querySelector('#gs-form input[name=q]').value='fixture 物哀';document.querySelector('#gs-form select[name=category]').value='notes';document.querySelector('#gs-form').requestSubmit()");
  await until("!!document.querySelector('#gs-results a[href*=research-fixture]')");
  await js("document.querySelector('#global-search-dialog').close()");
  await until("!document.querySelector('#gs-results').textContent");
  console.log('PASS: global search from real literature and learning workspace at width '+width);
  await send('Page.navigate',{url:base+'/#library-center'});
  await until("document.querySelector('#library-query')");
  await js("(()=>{const select=document.querySelector('#library-query select');select.value='notes';select.dispatchEvent(new Event('change',{bubbles:true}));})()");
  await until("Array.from(document.querySelectorAll('[data-library-center] li a')).some(a=>a.textContent==='Research fixture'&&a.getAttribute('href').endsWith('/reading-notes#note/research-fixture'))");
  await js("document.querySelector('#library-query input').value='nothing-matches-library'");
  await js("document.querySelector('#library-query button').click()");
  await until("document.querySelector('[data-library-center] [role=status]').textContent.includes('暂无符合')");
  assert.equal(await js("document.documentElement.scrollWidth<=innerWidth+1"),true);

  const docWidth=width===390?390:1440;
  await send('Page.navigate',{url:base+'/?taskDocument=dh-'+docWidth+'#task-center'});
  await until("document.querySelector('#task-target')?.value==='dh-"+docWidth+"'");
  const taskReady="!document.querySelector('#task-settings fieldset').disabled";
  await until(taskReady);
  const taskKind=width===390?'study':'review';
  await js("(()=>{const select=document.querySelector('#task-kind');select.value='"+taskKind+"';select.dispatchEvent(new Event('change',{bubbles:true}));})()");
  await until(taskReady+" && !document.querySelector('#task-target') && document.querySelector('[data-task-state]')?.textContent==='尚未启用'");
  await js("document.querySelector('[data-task-actions] button').click()");
  await until(taskReady+" && document.querySelector('[data-task-state]')?.textContent.includes('已启用')");
  await js("Array.from(document.querySelectorAll('[data-task-actions] button')).find(b=>b.textContent==='立即执行').click()");
  await until(taskReady+" && document.querySelector('[data-task-log]').textContent.includes('成功')");
  await js("Array.from(document.querySelectorAll('[data-task-actions] button')).find(b=>b.textContent==='暂停任务').click()");
  await until("document.querySelector('[data-task-state]')?.textContent==='已暂停'");
  assert.equal(await js("document.documentElement.scrollWidth<=innerWidth+1"),true);
  console.log('PASS private library search, source links and task setup, run, pause at width '+width);
  await js("document.querySelector('[data-view=today]').click()");

  await until("document.querySelector('#today-continue')?.getAttribute('href').startsWith('#packet/')");
  const latestPacketLink=await js("document.querySelector('#today-continue').getAttribute('href')");
  await js("document.querySelector('#today-continue').click()");
  await until("!!document.querySelector('.exam-mode-tools') && !Hub.busy");
  assert.equal(await js("location.hash"),latestPacketLink);



 }
 // Keep recovery fixtures out of the earlier shared workspace/usage checks.
 for(const width of [390,1440]){
  await send('Emulation.setDeviceMetricsOverride',{width,height:850,deviceScaleFactor:1,mobile:width===390});
  // Drop the submission response at the gateway, after the real worker has
  // stored the result. The browser must recover with GET and without retrying POST.
  const fromPosts=questionPostAttempts,fromCalls=questionCalls,fromDrops=interruptedQuestionResponses;
  const questionLabel='Verona stage fixture '+width;
  fakeQuestion({items:[{title:questionLabel,text:'',questions:[{
    stem:'Which Shakespeare play takes place in Verona and dramatizes a rivalry between two families?',
    options:['Hamlet','Romeo and Juliet','Macbeth','King Lear'],answer:'B',
    analysis:'The Montagues and Capulets are the rival families in the Verona setting of Romeo and Juliet.',tag:'Shakespeare',
  }]}]});
  fakeQuestion({reviews:[{n:1,ok:true,answer:'B',reason:'The Capulets and Montagues belong to Romeo and Juliet.'}]});
  dropNextQuestionResponse=true;
  await send('Page.navigate',{url:base+'/?aiStudio=1&testViewport='+width+'#studio'});
  await until("!!document.querySelector('#ai-generate') && !document.querySelector('#ai-generate').disabled && !document.querySelector('#ai-studio').hidden");
  await js(`(()=>{const type=document.querySelector('#ai-type');type.value='literary';type.dispatchEvent(new Event('change',{bubbles:true}));document.querySelector('#ai-count').value='1';document.querySelector('#ai-topic').value='Shakespeare network fixture ${width}';document.querySelector('#ai-form').requestSubmit();})()`);
  await until("document.querySelector('#ai-status')?.textContent.includes('已取回 1 题') && document.querySelector('#ai-preview')?.textContent.includes("+JSON.stringify(questionLabel)+")");
  assert.deepEqual([questionPostAttempts-fromPosts,questionCalls-fromCalls,interruptedQuestionResponses-fromDrops],[1,2,1]);
  await js('window.__previousQuestionPage=true');
  await send('Page.reload',{ignoreCache:true});
  await until("!window.__previousQuestionPage && !!document.querySelector('[data-ai-action=recover]') && !document.querySelector('#ai-recovery').hidden && !document.querySelector('#ai-studio').hidden");
  await js("document.querySelector('[data-ai-action=recover]').click()");
  await until("document.querySelector('[data-ai-recovery-status]')?.textContent.includes('已恢复完成') && document.querySelector('#ai-preview')?.textContent.includes("+JSON.stringify(questionLabel)+")");
  assert.deepEqual([questionPostAttempts-fromPosts,questionCalls-fromCalls],[1,2]);
  console.log('PASS: Chromium topic generation automatically recovers a 504, and reload restores the same batch without another model call at width '+width);
 }
 mock.assertNoPendingInterceptors();assert.equal(researchCalls,10);
 console.log('PASS: Chromium deep research preview, mock analysis, citation, review, expansion and reload.');
 console.log('PASS: Chromium desktop/mobile private report preview, DOCX bytes, real print-to-PDF and return navigation.');
 console.log('PASS: Chromium desktop/mobile exam text upload, parse, provenance, reviewed catalog, reload and deletion.');
 console.log('PASS: Chromium desktop/mobile admissions and study planner save, reload, reflection, delete, long-term preferences, weekly preview/save, private graph and references create, search, link, export, edit, delete, reload and navigation.');
 }
 }
 }
 const priorResearch=researchCalls,priorQuestions=questionCalls
 // Real controls grant user activation. Without it Chromium can skip
 // script-created history entries when returning to a document after reload.
 const researchContext={base,send,js:expression=>js(expression,true),until,screenshot,db}
 // With no filter CI runs all workflows, including the original study suite above.
 const group=['maps','compat','release'].find(only)
 if(!group||group==='compat') await verifyProjectDirectory(researchContext)
 if(!group){
  await verifyIntake(researchContext)
  await verifyEditionDesk(researchContext)
  await verifyParallelDesk({...researchContext,mf})
  await verifyNoteEvidence(researchContext)
 }
 if(!group||group==='maps'){
  await verifyAtlasEvidence(researchContext)
  await verifyResearchHome({...researchContext,setGuest:value=>{guestMode=value}})
 }
 if(!group||group==='compat') await verifyAdminSession(researchContext)
 if(!group||group==='release') await verifyRelease(researchContext)
 assert.deepEqual([researchCalls,questionCalls],[priorResearch,priorQuestions])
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
