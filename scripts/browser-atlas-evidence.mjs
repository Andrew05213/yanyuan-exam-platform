import assert from 'node:assert/strict'
export async function verifyAtlasEvidence({ base, send, js, until, screenshot, db }) {
  const open = async (path, condition) => {
    await js('window.__oldAtlas=true')
    await send('Page.navigate', { url: base + path })
    await until('!window.__oldAtlas&&(' + condition + ')')
  }
  const change = async (value) =>
    js(
      "(()=>{const s=document.querySelector('[data-relation-direction]');s.value=" +
        JSON.stringify(value) +
        ";s.dispatchEvent(new Event('change',{bubbles:true}))})()",
    )
  for (const width of [390, 1280]) {
    await send('Emulation.setDeviceMetricsOverride', {
      width,
      height: 860,
      deviceScaleFactor: 1,
      mobile: width === 390,
    })
    await open('/literature#stars', "!!document.querySelector('[data-star-exchange]')")
    await js("document.querySelector('[data-star-exchange]').click()")
    await until("!!document.querySelector('[data-exchange-total]')&&location.search.includes('starView=exchange')")
    await js(`(()=>{
      const input=document.querySelector('[data-exchange-query]')
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,'草枕 长恨歌')
      input.dispatchEvent(new Event('input',{bubbles:true}))
    })()`)
    await until("document.querySelector('[data-exchange-total]')?.textContent.includes(' 1 条')")
    await js(`(()=>{
      const type=document.querySelector('[data-exchange-type]')
      type.value='引用'
      type.dispatchEvent(new Event('change',{bubbles:true}))
    })()`)
    await until("new URLSearchParams(location.search).get('starType')==='引用'&&!!document.querySelector('[data-exchange-results] details')")
    const loc = "document.querySelector('[data-exchange-results] [data-relation-locator]')?.textContent"
    assert.match(await js(loc), /温泉水滑洗凝脂/)
    await js("document.querySelector('[data-exchange-results] summary').click()")
    await until("!!document.querySelector('[data-exchange-results] details[open]')")
    assert.equal(await js('document.documentElement.scrollWidth<=innerWidth+1'),true)
    await screenshot('exchange-evidence-'+width)
    await js("document.querySelector('[data-exchange-path]').click()")
    await until("!!document.querySelector('[data-relation-trace]')")
    await js('history.back()')
    await until(loc + "?.includes('温泉水滑洗凝脂')")
    assert.equal(await js("document.querySelector('[data-exchange-query]').value"),'草枕 长恨歌')
    await js("document.querySelector('[data-exchange-results] summary').click()")
    await js("document.querySelector('[data-exchange-results] [data-relation-record]').click()")
    await until("document.querySelector('[data-domain] [data-relation-locator]')?.textContent.includes('温泉水滑洗凝脂')")
    console.log('PASS: Chinese/Japanese source search, citation, star path, Back and exact evidence at '+width)

    await open(
      '/literature?star=work%3Alu-xun-home&starTo=translation%3Aaozora%3A59433#stars',
      "!!document.querySelector('[data-relation-trace] [data-walk=back]')",
    )
    assert.match(await js("document.querySelector('[data-relation-trace] li a').innerText"), /译自.*故乡/)
    await js("document.querySelector('[data-relation-trace] li a').click()")
    await until(
      "!!document.querySelector('[data-domain] [data-relation-locator]')&&location.search.includes('recordSource=aozora')",
    )
    assert.equal(await js("document.querySelectorAll('[data-relation-row]').length"), 1)
    assert.match(
      await js("document.querySelector('[data-domain] [data-relation-locator]').innerText"),
      /作品名/,
    )
    assert.equal(await js("document.querySelectorAll('[data-domain] [data-related-edition]').length"), 2)
    assert.equal(await js('document.documentElement.scrollWidth<=innerWidth+1'), true)
    const url = await js('location.href')
    await js('window.__traceReload=true')
    await send('Page.reload')
    await until("!window.__traceReload&&!!document.querySelector('[data-domain] [data-relation-locator]')")
    assert.equal(await js('location.href'), url)
    await js(
      "document.querySelector('[data-relation-row]').scrollIntoView({block:'center',behavior:'instant'})",
    )
    await screenshot('atlas-source-' + width)
    await js("document.querySelector('[data-domain] a[href*=guxiang-inoue]').click()")
    await until("!!document.querySelector('.ed-gap a[href*=card42939]')")
    await open(
      '/literature?entity=work%3Alu-xun-home&relatedTo=translation%3Aaozora%3A59433&relationType=译自#relations',
      "!!document.querySelector('[data-domain] [data-walk=back]')",
    )
    await change('out')
    await until(
      "location.search.includes('direction=out')&&document.querySelector('[data-domain]')?.innerText.includes('六步内没有')",
    )
    await js('history.back()')
    await until(
      "document.querySelector('[data-relation-direction]')?.value==='both'&&!!document.querySelector('[data-domain] [data-walk=back]')",
    )
    await open(
      '/literature?route=tang-heian#transmission',
      "!!document.querySelector('.domain-transmission [data-relation-trace]')",
    )
    assert.equal(
      await js("document.querySelectorAll('.domain-transmission [data-relation-trace] li').length"),
      2,
    )
    assert.equal(await js('document.documentElement.scrollWidth<=innerWidth+1'), true)
    await js(`(()=>{
     const original=window.fetch
     original('/api/research-projects',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'create',title:'图录来源核对 ${width}',question:'是哪一处记载？'})}).then(r=>r.json()).then(d=>{window.__traceProject=d.id})
     window.fetch=async (url,init)=>{
       const response=await original(url,init)
       if(url==='/api/research-projects'&&init?.method==='POST'&&JSON.parse(init.body).action==='link'&&response.ok){
         window.fetch=original
         return Response.json({error:'回执丢失'},{status:504})
       }
       return response
     }
     const panel=document.querySelector('[data-trace-note]')
     panel.open=true
   })()`)
    await until('!!window.__traceProject')
    await js("document.querySelector('[data-trace-note] button').click()")
    await until(
      "!!document.querySelector('[data-trace-note] select[name=project] option[value=\"'+window.__traceProject+'\"]')",
    )
    await js(`(()=>{
    const f=document.querySelector('[data-trace-note] form')
    f.elements.project.value=window.__traceProject
    f.elements.reason.value='核对图录引述 ${width}'
    f.elements.limits.value='需要另查原始引文'
    f.requestSubmit()
   })()`)
    await until(
      "document.querySelector('[data-trace-preview]')?.textContent.includes('recordSource=genji-met')",
    )
    await js("document.querySelector('[data-trace-note] form').requestSubmit()")
    await until(
      "document.querySelector('[data-trace-note] [role=status]')?.textContent.includes('关联未确认')",
    )
    await js("document.querySelector('[data-trace-note] form').requestSubmit()")
    await until("!!document.querySelector('[data-trace-project]')")
    const stored = await db
      .prepare(
        "SELECT id,content FROM entries WHERE user_id=? AND id LIKE 'note_trace_%' AND instr(content,?)>0",
      )
      .bind('browser-fixture', '核对图录引述 ' + width)
      .all()
    assert.equal(stored.results.length, 1)
    assert.match(stored.results[0].content, /需要另查原始引文/)
    await js("document.querySelector('[data-trace-project]').click()")
    await until(
      "!!document.querySelector('[data-project-workbench]')&&document.body.innerText.includes('关系核对')",
    )
    await open(
      '/literature?entity=work%3Agenji&recordSource=incomplete#relations',
      "document.querySelector('[data-domain]')?.innerText.includes('未能唯一定位')",
    )
    assert.equal(await js("document.querySelectorAll('[data-relation-row]').length"), 0)
    console.log(
      'PASS: reverse graph path, exact source reload, metadata-only edition, directional filters, project note retry and invalid record rejection at ' +
        width,
    )
  }
}
