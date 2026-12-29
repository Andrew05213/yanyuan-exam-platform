import assert from 'node:assert/strict';

export async function checkWritingWorkspace({js, until, send, screenshot}, width) {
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
}
