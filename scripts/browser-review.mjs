import assert from 'node:assert/strict';

export async function checkReview({js, until, state, fakeResearch, db}, width) {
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
  const beforeContext=state.researchCalls;
  await until("!!document.querySelector('#ca-preview button') && document.querySelector('#ca-preview').innerText.includes('qa-browser')");
  assert.equal(state.researchCalls,beforeContext);
  fakeResearch({findings:[{statement:'助手研究草稿',evidence:[{source:'S1',quote:'物哀'}]}],limitations:['仅依据片段'],questions:['如何比较语境？']});
  await js("document.querySelector('#ca-preview button').click()");
  await until("document.querySelector('#ca-results')?.innerText.includes('助手研究草稿')");
  assert.equal(state.researchCalls,beforeContext+1);
  assert.equal(await js("!!document.querySelector('#ca-preview button')"),false);
  await js("document.querySelector('#ca-source-mode').value='excerpt';document.querySelector('#ca-source-mode').dispatchEvent(new Event('change'));document.querySelector('#ca-excerpt').value='fixture 物哀 excerpt';document.querySelector('#ca-prepare').click()");
  await until("document.querySelector('#ca-preview pre')?.textContent==='fixture 物哀 excerpt'");
  assert.equal(state.researchCalls,beforeContext+1);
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
}
