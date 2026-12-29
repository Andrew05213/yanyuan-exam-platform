import assert from 'node:assert/strict'
export async function verifyParallelDesk({ base, send, js, until, screenshot, db, mf }) {
  const click = async (selector) => {
    const text = JSON.stringify(selector)
    await until('!!document.querySelector(' + text + ')&&!document.querySelector(' + text + ').disabled')
    await js('document.querySelector(' + text + ').click()')
  }
  const fill = (selector, value) =>
    js(`(()=>{
  const el=document.querySelector(${JSON.stringify(selector)})
  const proto=el instanceof HTMLSelectElement?HTMLSelectElement.prototype:el instanceof HTMLTextAreaElement?HTMLTextAreaElement.prototype:HTMLInputElement.prototype
  Object.getOwnPropertyDescriptor(proto,'value').set.call(el,${JSON.stringify(value)})
  el.dispatchEvent(new Event(proto===HTMLSelectElement.prototype?'change':'input',{bubbles:true}))
 })()`)
  const upload = async (blob) =>
    js(`(()=>{
   const file=new File([${blob}],'reading.json',{type:'application/json'})
   const data=new DataTransfer()
   data.items.add(file)
   const picker=document.querySelector('[data-recheck] input[type=file]')
   picker.files=data.files
   picker.dispatchEvent(new Event('change',{bubbles:true}))
 })()`)
  async function fixture(id, language, body) {
    const r = await mf.dispatchFetch('https://study.test/api/humanities', {
      method: 'POST',
      headers: { 'oai-authenticated-user-id': 'browser-fixture' },
      body: JSON.stringify({
        action: 'save',
        id,
        revision: 0,
        body,
        metadata: {
          title: '同名版本',
          source: '合成材料',
          author: '测试',
          language,
          tags: '',
          format: 'paste',
        },
      }),
    })
    assert.equal(r.status, 200)
  }
  const many = '第一行\n'.repeat(65)
  await fixture('reading-1', 'zh', many + '星、星\n另一行')
  await fixture('reading-2', 'ja', many + '星のひかり\n星')
  const count = async () =>
    (
      await db
        .prepare("SELECT count(*) n FROM dh_analyses WHERE user_id=? AND id LIKE 'cmp-%'")
        .bind('browser-fixture')
        .first()
    ).n
  for (const width of [1280, 390]) {
    const before = await count()
    await send('Emulation.setDeviceMetricsOverride', {
      width,
      height: 860,
      deviceScaleFactor: 1,
      mobile: width === 390,
    })
    await send('Page.navigate', { url: base + '/humanities?id=reading-1&revision=1' })
    await until("document.querySelector('[data-parallel-link]')?.href.includes('reading-1')")
    await click('[data-parallel-link]')
    await until("document.querySelector('[data-select-doc=\"0\"]')?.value==='reading-1'")
    await fill('[data-select-doc="1"]', 'reading-2')
    await click('[data-load-docs]')
    await until("!!document.querySelector('[data-version-preview]')")
    await fill('[data-start-at]', '66')
    await click('[data-begin-reading]')
    await until('!!document.querySelector(\'[data-segment="0-p66"]\')')
    await fill('[data-question]', '两个版本的星字出现了几次？')
    await fill('[data-selection]', '只比较末段。')
    await click('[data-picker="1"] summary')
    await fill('[data-picker="1"] input', 'p67')
    await click('[data-pick="1-p67"]')
    await click('[data-picker="1"] summary')
    await fill('[data-decision="1"]', 'confirmed')
    await until('document.querySelectorAll(\'[data-read-side="1"] [data-segment]\').length===2')
    await click('[data-quote-panel="0-p66"] summary')
    await fill('[data-quote-text]', '星')
    await until("document.querySelectorAll('[data-quote-panel] .pr-anchor').length===2")
    await fill('[data-quote-note]', '核对第二个星字。')
    assert.equal(await js("document.querySelector('[data-add-quote]').disabled"), true)
    await js("document.querySelectorAll('[data-quote-panel] .pr-anchor')[1].click()")
    await fill('[data-quote-role]', 'counter')
    await click('[data-add-quote]')
    await until("document.querySelector('[data-selected-quote]')?.innerText.includes('反证')")
    await fill('[data-terms]', '星\nの')
    await fill('[data-limits]', '只检索两个字形，不推断影响。')
    const layout = await js(
      "Array.from(document.querySelectorAll('[data-read-side]'),x=>{const r=x.getBoundingClientRect();return [r.left,r.top]})",
    )
    assert.equal(width === 390 ? layout[0][1] < layout[1][1] : layout[0][0] < layout[1][0], true)
    assert.equal(await js('document.documentElement.scrollWidth<=innerWidth+1'), true)
    await js(
      "document.querySelector('[data-read-groups]').scrollIntoView({block:'start',behavior:'instant'})",
    )
    await screenshot('parallel-editor-' + width)
    await js(`(()=>{
    const native=window.fetch
    window.fetch=async(url,init)=>{
      const r=await native(url,init)
      if(String(url)==='/api/humanities'&&init?.method==='POST'&&JSON.parse(init.body).action==='comparisonSave'&&r.ok){
        window.__accepted=(await r.json()).run
        window.fetch=native
        return Response.json({error:'测试中断'},{status:504})
      }
      return r
    }
   })()`)
    await click('[data-save-reading]')
    await until(
      "!!window.__accepted&&document.querySelector('[data-parallel-editor] [role=alert]')?.textContent.includes('测试中断')",
    )
    const run = await js('window.__accepted')
    assert.equal(await count(), before + 1)
    await send('Page.reload')
    await until("!window.__accepted&&!!document.querySelector('[data-resume]')")
    await click('[data-resume]')
    await until("document.querySelector('[data-decision]')?.value==='confirmed'")
    await click('[data-save-reading]')
    await until("!!document.querySelector('[data-parallel-report]')")
    assert.equal(await js('location.search'), '?run=' + run)
    assert.equal(await count(), before + 1)
    assert.equal(await js("document.querySelector('[data-download]').disabled"), true)
    assert.equal(await js('document.documentElement.scrollWidth<=innerWidth+1'), true)
    await js(
      "document.querySelector('[data-parallel-report]').scrollIntoView({block:'start',behavior:'instant'})",
    )
    await screenshot('parallel-report-' + width)
    await js(`(()=>{
     const create=URL.createObjectURL
     URL.createObjectURL=function(value){window.__download=value;return create.call(URL,value)}
     const click=HTMLAnchorElement.prototype.click
     HTMLAnchorElement.prototype.click=function(){if(this.download)return;click.call(this)}
   })()`)
    await click('[data-export-consent]')
    await click('[data-download]')
    await until('window.__download instanceof Blob')
    await click('[data-recheck] summary')
    await upload('window.__download')
    await until("document.querySelector('[data-local-result]')?.innerText.includes('星 2 次')")
    await upload("'{}'")
    await until(
      "!!document.querySelector('[data-recheck] [role=alert]')&&!document.querySelector('[data-local-result]')",
    )
    const href = await js("document.querySelector('[data-quote-href]').href")
    assert.equal(new URL(href).searchParams.get('from'), String(many.length + 2))
    await click('[data-quote-href]')
    await until("document.querySelector('[data-source-quote]')?.textContent==='星'")
    assert.equal(
      await js("document.querySelector('[data-source-quote]').previousSibling.textContent"),
      '星、',
    )
    await send('Page.navigate', { url: href.replace(/digest=[a-f0-9]+/, 'digest=invalid') })
    await until("!!document.querySelector('#dh-source-p66 [role=alert]')")
    assert.equal(await js("!!document.querySelector('[data-source-quote]')"), false)
    await send('Page.navigate', { url: base + '/humanities?run=' + run })
    await until("!!document.querySelector('[data-parallel-report]')")
    assert.equal(await count(), before + 1)

    const lead = await db
      .prepare(
        "SELECT id, revision FROM research_projects WHERE owner_id=? AND json_extract(payload,'$.title')=?",
      )
      .bind('browser-fixture', '季节对读 ' + width)
      .first()
    assert.ok(lead)
    const submit = async (uid, patch = {}) => {
      const action = {
        action: 'bench-from-reading',
        id: lead.id,
        revision: lead.revision,
        confirm: true,
        run,
        indexes: [0],
        claim: '检验出处',
        ...patch,
      }
      const r = await mf.dispatchFetch('https://study.test/api/research-projects', {
        method: 'POST',
        headers: {
          'oai-authenticated-user-id': uid,
          'Content-Type': 'application/json',
          Origin: 'https://study.test',
        },
        body: JSON.stringify(action),
      })
      return r.status
    }
    assert.equal(await submit('another'), 404)
    assert.equal(await submit('browser-fixture', { confirm: false }), 400)
    assert.equal(await submit('browser-fixture', { digest: 'invalid' }), 409)
    await click('[data-to-project] summary')
    await click('[data-keep-quote]')
    await click('[data-project-load]')
    await until("document.querySelector('[data-proof-project]')?.options.length>1")
    await fill('[data-proof-project]', lead.id)
    await until("!!document.querySelector('[data-proof-claim]')")
    await fill('[data-proof-claim]', '只检验这一处')
    await click('[data-proof-submit]')
    await until("!!document.querySelector('[data-proof-link]')")
    await click('[data-proof-link]')
    await until("!!document.querySelector('[data-evidence-open]')")
    assert.equal(await js("document.querySelector('[data-evidence-open]').href"), href)
    assert.equal(await js("document.querySelector('[data-ev-run]').search"), '?run=' + run)
    assert.equal(
      await js("document.querySelector('[data-bench=bench-update-hypothesis] input').checked"),
      false,
    )
    assert.equal(
      await js("document.querySelector('[data-project-workbench]').textContent.includes('反面证据')"),
      true,
    )
    await js(
      "document.querySelector('[data-bench=bench-hypothesis]').closest('details').open=true;document.querySelector('[data-evidence-open]').scrollIntoView({block:'center',behavior:'instant'})",
    )
    await screenshot('project-proof-' + width)
    await click('[data-evidence-open]')
    await until("document.querySelector('[data-source-quote]')?.textContent==='星'")
    assert.equal(
      await js("document.querySelector('[data-source-quote]').previousSibling.textContent"),
      '星、',
    )
    console.log(
      'PASS: selected comparison evidence, owner check, exact quote deep link and unconfirmed judgment at ' +
        width,
    )
    console.log(
      'PASS: genuine reading entry, paragraph 66, split translation, repeated quote, 504 replay, local reproduction and immutable deep link at width ' +
        width,
    )
  }
}
