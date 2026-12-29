import assert from 'node:assert/strict';

export async function checkGuestStudy({state, loadedAssets, js, send, base, until, failOnce, screenshot, guestApiRequests, mf, moduleRequests}) {
 async function verifyResourceIsolation(){
  state.guestMode=true;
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
  }finally{state.guestMode=false;failOnce.clear();}
 }
 await verifyResourceIsolation();
 async function verifyGuestPractice(){
  state.guestMode=true;
  try{
   const callsBefore=state.questionCalls,postsBefore=state.questionPostAttempts;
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
   assert.deepEqual([state.questionCalls,state.questionPostAttempts],[callsBefore,postsBefore]);
  }finally{state.guestMode=false;}
  await js('window.__previousGuestPage=true');
  await send('Page.navigate',{url:base+'/?testMember=1#writing'});
  await until("!window.__previousGuestPage && !!document.querySelector('#essay-original') && !!document.querySelector('[data-ai-grade=writing]')");
  assert.equal(await js("PublicApp.session.authenticated && !document.querySelector('#guest-writing-answer')"),true);
  console.log('PASS: guest flows do not call private or billable APIs; member editor unchanged.');
 }
 await verifyGuestPractice();
 // Simulate a cookie change in another tab using only the local test gateway.
 // The old document must not accept the new session's data.
 state.guestMode=true;
 try{
  await js("void StudySession.request('/api/archive').catch(()=>{})");
  await until("document.body.textContent.includes('此标签页已停止读写')");
  assert.equal(await js("!!document.querySelector('#essay-original')"),false);
  assert.equal(await js("StudySession.current()"),false);
 }finally{state.guestMode=false;}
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
}
