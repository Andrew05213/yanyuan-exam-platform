import assert from 'node:assert/strict';

export async function checkWritten({db, js, until, send, socket, screenshot}, width) {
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
}
