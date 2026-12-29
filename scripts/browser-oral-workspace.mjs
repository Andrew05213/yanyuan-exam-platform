import assert from 'node:assert/strict';

export async function checkOralWorkspace({js, until, send, screenshot}, width) {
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
