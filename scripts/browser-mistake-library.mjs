import assert from 'node:assert/strict';

export async function checkMistakeLibrary({js, until, send, screenshot, db}, width) {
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
}
