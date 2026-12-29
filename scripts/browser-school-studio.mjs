import assert from 'node:assert/strict';

export async function checkSchoolStudio({send, js, until, screenshot, db}, width) {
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
}
