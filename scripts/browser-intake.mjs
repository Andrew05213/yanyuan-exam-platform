import assert from 'node:assert/strict'
export async function verifyIntake({ base, send, js, until, screenshot, db }) {
  const click = async (selector) => {
    const name = JSON.stringify(selector)
    await until(
      '!!document.querySelector(' + name + ')&&!document.querySelector(' + name + ").matches(':disabled')",
    )
    await js('document.querySelector(' + name + ').click()')
  }
  const fill = (selector, value) =>
    js(`(()=>{
  const el=document.querySelector(${JSON.stringify(selector)})
  const proto=el instanceof HTMLSelectElement?HTMLSelectElement.prototype:el instanceof HTMLTextAreaElement?HTMLTextAreaElement.prototype:HTMLInputElement.prototype
  Object.getOwnPropertyDescriptor(proto,'value').set.call(el,${JSON.stringify(value)})
  el.dispatchEvent(new Event(proto===HTMLSelectElement.prototype?'change':'input',{bubbles:true}))
 })()`)
  const owner = 'browser-fixture'
  const count = async () =>
    (await db.prepare('SELECT count(*) n FROM dh_text_versions WHERE user_id=?').bind(owner).first()).n
  for (const width of [390, 1280]) {
    const before = await count()
    await send('Emulation.setDeviceMetricsOverride', {
      width,
      height: 860,
      deviceScaleFactor: 1,
      mobile: width === 390,
    })
    await js('window.__beforeIntake=true')
    await send('Page.navigate', { url: base + '/humanities?testIntake=' + width })
    await until("!window.__beforeIntake&&!!document.querySelector('[data-save-original]:not(:disabled)')")
    await fill('[data-meta-field=title]', '合成资料 ' + width)
    await fill('[data-meta-field=source]', '测试来源')
    await fill('[data-meta-lang]', 'zh')
    await fill('#dh-original-text', '春分。')
    await js(`(()=>{
   const native=window.fetch
   window.fetch=async(url,init)=>{
     const r=await native(url,init)
     if(String(url)==='/api/humanities'&&init?.method==='POST'&&JSON.parse(init.body).action==='save'&&r.ok){
      window.__textResponse=await r.json()
      window.fetch=native
      return Response.json({error:'回执中断测试'},{status:504})
     }
     return r
   }
  })()`)
    await click('[data-save-original]')
    await until(
      "!!window.__textResponse&&document.querySelector('[data-dh-pending]')?.innerText.includes('回执中断测试')",
    )
    const receipt = await js('window.__textResponse')
    assert.equal(receipt.revision, 1)
    assert.equal(await count(), before + 1)
    await send('Page.reload')
    await until("!window.__textResponse&&!!document.querySelector('[data-retry-original]')")
    await click('[data-retry-original]')
    await until(
      "!document.querySelector('[data-dh-pending]')&&document.querySelector('#dh-original-text')?.value==='春分。'",
    )
    assert.equal(await count(), before + 1)
    const text =
      '前言。\n' + '这一行是合成材料。'.repeat(2350) + '\n第二章\n' + '另卷正文。'.repeat(2500) + '\n结束。'
    await until("!!document.querySelector('#dh-original-text:not(:disabled)')")
    await fill('#dh-original-text', text)
    await click('[data-preview-volumes]')
    await until("!!document.querySelector('[data-volume-rights]')")
    assert.equal(await js("document.querySelectorAll('[data-volumes] details').length"), 2)
    assert.equal(
      await js(
        "Array.from(document.querySelectorAll('[data-volumes] .dh-verbatim'),p=>p.textContent).join('')===document.querySelector('#dh-original-text').value",
      ),
      true,
    )
    assert.equal(await count(), before + 1)
    await fill('[data-volume-rights]', '合成样本，仅作功能回归')
    await js(
      "window.confirm=()=>true;document.querySelector('[data-volumes]').scrollIntoView({block:'center',behavior:'instant'})",
    )
    await screenshot('volumes-' + width)
    await click('[data-save-volumes]')
    await until(
      "!!document.querySelector('[data-volume-index]')&&!document.querySelector('[data-dh-pending]')",
    )
    assert.equal(await count(), before + 3)
    assert.equal(await js("document.querySelectorAll('[data-volume-index] nav a').length"), 2)
    assert.equal(await js('document.documentElement.scrollWidth<=innerWidth+1'), true)
    await click('[data-volume-index] nav a:last-child')
    await until("document.querySelector('#dh-original-text')?.value.startsWith('第二章')")
    await js(`(()=>{
   window.confirm=()=>true
   const create=URL.createObjectURL
   URL.createObjectURL=function(value){value.text().then(v=>window.__combined=v);return create.call(URL,value)}
   const click=HTMLAnchorElement.prototype.click
   HTMLAnchorElement.prototype.click=function(){if(this.download)return;click.call(this)}
  })()`)
    await click('[data-export-volumes]')
    await until('!!window.__combined')
    assert.equal(await js('window.__combined===@TEXT@'.replace('@TEXT@', JSON.stringify(text))), true)
    assert.equal(
      (
        await db
          .prepare(
            'SELECT c.body FROM dh_text_versions v JOIN dh_content c USING(user_id,digest) WHERE v.user_id=? AND v.text_id=?',
          )
          .bind(owner, receipt.id)
          .first()
      ).body,
      '春分。',
    )
    console.log(
      'PASS: saved original, lost receipt, refresh, two private volumes and exact UTF-8 reassembly at width ' +
        width,
    )
  }
}
