import assert from 'node:assert/strict';

export async function checkSessionBoundary({js, researchRequests, send, base, until, state}) {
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
       state.switchedResearch=true
       await js("document.querySelector('[data-global-search-open]').click()")
       await until("document.querySelector('#global-search-dialog')?.open===true")
       await js("document.querySelector('#gs-form input[name=q]').value='Shakespeare';document.querySelector('#gs-form').requestSubmit()")
       await until("document.body.textContent.includes('此标签页已停止读写')")
       assert.equal(await js("StudySession.current()||!!document.querySelector('.wachi-section')"),false)
       assert.ok(researchRequests.slice(start).some(r=>r.path==='/api/global-search'&&r.expected==='user:browser-fixture'&&r.status===409))
     }finally{state.switchedResearch=false}
   }
   console.log('PASS: literature, notes, digital humanities and shared search bind the page identity and hide stale UI on an account switch.')
 }
 await verifyResearchIdentity()
}
