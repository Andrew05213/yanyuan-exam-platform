import assert from 'node:assert/strict'

// Run after the research fixtures against the local, authenticated Worker.
// Measure the actual Chromium document, without network timing thresholds.
export async function verifyRelease({ base, send, js, until, screenshot, db }) {
  const open = async (path, ready) => {
    await js('window.__releasePrevious=true')
    await send('Page.navigate', { url: base + path })
    await until('!window.__releasePrevious&&(' + ready + ')')
  }
  const frames = async () => {
    const state = await send('Runtime.evaluate', {
      expression:
        'document.fonts.ready.then(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true)))))',
      awaitPromise: true,
      returnByValue: true,
    })
    assert.equal(state.result.value, true)
  }
  async function key(name) {
    const params = { key: name, code: name, windowsVirtualKeyCode: name === 'Tab' ? 9 : 13 }
    await send('Input.dispatchKeyEvent', {
      ...params,
      type: name === 'Enter' ? 'keyDown' : 'rawKeyDown',
      ...(name === 'Enter' ? { text: '\r', unmodifiedText: '\r' } : {}),
    })
    await send('Input.dispatchKeyEvent', { ...params, type: 'keyUp' })
  }
  async function focus(selector) {
    const target = 'document.querySelector(' + JSON.stringify(selector) + ')'
    await until(target + '&& !' + target + '.disabled')
    await js(target + '.focus()')
    await until('document.activeElement===' + target)
  }
  async function tab(selector) {
    await key('Tab')
    await until('document.activeElement.matches(' + JSON.stringify(selector) + ')')
    assert.equal(
      await js("document.activeElement.matches(':focus-visible')"),
      true,
      selector + ' keyboard focus',
    )
  }
  async function accessible(selector, role) {
    const root = await send('DOM.getDocument', { depth: 0 })
    const { nodeId } = await send('DOM.querySelector', { nodeId: root.root.nodeId, selector })
    assert.ok(nodeId, selector)
    const { nodes } = await send('Accessibility.getPartialAXTree', { nodeId, fetchRelatives: false })
    assert.equal(nodes[0]?.role?.value, role, selector + ' accessibility role')
    assert.ok(nodes[0].name?.value?.trim(), selector + ' accessible name')
  }
  async function layout(route, width) {
    await frames()
    const timings = await js(`(()=>{
      const resources=performance.getEntriesByType('resource')
      const navigation=performance.getEntriesByType('navigation')[0]
      const paints=performance.getEntriesByType('paint')
      const paths=resources.map(r=>new URL(r.name,location.href).pathname)
      return {
        resources:resources.length,
        scripts:resources.filter(r=>r.initiatorType==='script').length,
        transferBytes:resources.reduce((sum,r)=>sum+r.transferSize,0),
        decodedBytes:resources.reduce((sum,r)=>sum+r.decodedBodySize,0),
        domReadyMs:navigation.domContentLoadedEventEnd,
        observedReadyMs:performance.now(),
        fcpMs:paints.find(p=>p.name==='first-contentful-paint')?.startTime??null,
        examPayloads:paths.filter(p=>['/bank.json','/workflows.json','/difficulty.json','/exam-standards.json','/schools.json'].includes(p)).length,
        modelEndpoints:paths.filter(p=>['/api/ai-questions','/api/essay-review'].includes(p)).length
      }
    })()`)
    for (const value of Object.values(timings))
      assert.ok(value === null || (Number.isFinite(value) && value >= 0))
    // Stable byte budgets on the actual routed pages. Timings are observational.
    const budget = { today: 960000, editions: 1120000, versions: 1200000, editor: 1200000 }[route]
    if (route === 'today') assert.ok(timings.scripts <= 10, 'Too many startup scripts: '+timings.scripts)
    assert.ok(timings.resources > 0 && timings.decodedBytes > 0)
    assert.ok(timings.decodedBytes <= budget, route + ' decoded ' + timings.decodedBytes + ' > ' + budget)
    const violations = await js(String.raw`(()=>{
      const errors=[],seen=new Set()
      for(const {id} of document.querySelectorAll('[id]')){
        if(id&&seen.has(id))errors.push('duplicate ID '+id)
        seen.add(id)
      }
      for(const img of document.querySelectorAll('main img:not([alt])')) if(img.getClientRects().length)errors.push('image without alt')
      for(const el of document.querySelectorAll('main [aria-labelledby],main [aria-describedby]')){
        for(const k of ['aria-labelledby','aria-describedby']){
          for(const ref of (el.getAttribute(k)||'').split(/\s+/).filter(Boolean))
            if(!document.getElementById(ref))errors.push('missing '+k+' target '+ref)
        }
      }
      return errors
    })()`)
    assert.deepEqual(violations, [], route + ' accessibility references: ' + violations.join(', '))
    assert.equal(timings.examPayloads, 0, route + ' should not preload exam data')
    assert.equal(timings.modelEndpoints, 0)
    console.log('RELEASE_METRICS ' + JSON.stringify({ route, width, ...timings }))

    const before = await js('parseFloat(getComputedStyle(document.documentElement).fontSize)')
    assert.ok(before > 0)
    for (const scale of [1, 2]) {
      if (scale === 2)
        await js(
          "document.documentElement.style.setProperty('font-size'," + 2 * before + "+'px','important')",
        )
      await frames()
      const measured = await js(`(()=>{
        const html=document.documentElement
        const overflow=html.scrollWidth-innerWidth
        const offending=overflow>1?Array.from(document.body.querySelectorAll('*')).filter(el=>{
          const rect=el.getBoundingClientRect()
          return rect.width && rect.right>innerWidth+1
        }).slice(0,6).map(el=>el.tagName+'.'+Array.from(el.classList).join('.')):[]
        return {font:parseFloat(getComputedStyle(html).fontSize),overflow,offending}
      })()`)
      assert.ok(Math.abs(measured.font - before * scale) < 0.1)
      assert.ok(measured.overflow <= 1, JSON.stringify({ route, width, scale, ...measured }))
    }
    await screenshot('release-' + route + '-' + width)
    await js("document.documentElement.style.removeProperty('font-size')")
    await frames()
  }

  const draftKey = 'hezhi-parallel:browser-fixture:draft'
  const draft = () => js('JSON.parse(sessionStorage.getItem(' + JSON.stringify(draftKey) + '))')
  const saved = async (id) =>
    (
      await db
        .prepare("SELECT count(*) n FROM dh_analyses WHERE user_id=? AND id=? AND kind='comparison'")
        .bind('browser-fixture', id)
        .first()
    ).n
  const network = (offline) =>
    send('Network.emulateNetworkConditions', {
      offline,
      latency: 0,
      downloadThroughput: -1,
      uploadThroughput: -1,
    })
  await send('Network.enable')
  try {
    for (const width of [390, 1280]) {
      await send('Emulation.setDeviceMetricsOverride', {
        width,
        height: 900,
        deviceScaleFactor: 1,
        mobile: width === 390,
      })
      await open(
        '/#today',
        "!!document.querySelector('#learn-day [data-learn-jump]')&&!!document.querySelector('#dashboard-archive')",
      )
      await layout('today', width)
      await accessible('[data-learn-jump=learn-day]', 'button')
      await focus('[data-learn-jump=learn-day]')
      await key('Enter')
      await until("document.activeElement.id==='learn-day'")
      await tab('#learn-day [data-learn-jump]')
      await key('Enter')
      await until("document.activeElement.id==='study-planner-root'")

      await open('/literature#editions', "!!document.querySelector('[data-ed-pair=hana] [data-ed-save]')")
      await layout('editions', width)
      await accessible('#ed-work', 'combobox')
      await accessible('[data-ed-id=hana-aozora-42-a]', 'button')
      await focus('#ed-work')
      await tab('#ed-translation')
      await focus('.ed-headings .ed-head:last-child a')
      await tab('[data-ed-id=hana-aozora-42-a]')
      await key('Enter')
      await until(
        "document.querySelector('[data-ed-id=hana-aozora-42-a]')?.getAttribute('aria-pressed')==='true'",
      )
      await tab('[data-ed-id=hana-ws-2150454-a]')
      await key('Enter')
      await until("document.querySelector('.ed-citation[aria-live=polite] blockquote')?.lang==='zh'")
      await focus('.ed-save summary')
      await key('Enter')
      await tab('[data-ed-save]')
      await key('Enter')
      await focus('[data-ed-study]')
      await key('Enter')
      await until(
        "location.pathname==='/humanities'&&new URLSearchParams(location.search).get('parallel')==='1'&&!!document.querySelector('[data-load-docs]:enabled')",
      )
      await layout('versions', width)
      await accessible('[data-parallel-mode]', 'combobox')
      await focus('[data-select-v="1"]')
      await tab('[data-load-docs]')
      await key('Enter')
      await focus('[data-start-at]')
      await tab('[data-begin-reading]')
      await key('Enter')
      await until("document.activeElement.matches('[data-parallel-editor] h1')")
      await tab('[data-parallel-editor] input')
      await tab('[data-question]')
      await accessible('[data-question]', 'textbox')
      await js('document.activeElement.select()')
      await send('Input.insertText', { text: '首句如何分段？' })
      await focus('[data-selection]')
      await send('Input.insertText', { text: '只对照首段两个版本。' })
      await layout('editor', width)

      // Block the wire, rather than synthesizing a DOM offline event.
      const note = '断网期间的个人判断 ' + width
      try {
        await network(true)
        await until('navigator.onLine===false')
        await focus('[data-note]')
        await send('Input.insertText', { text: note })
        await tab('[data-save-reading]')
        await key('Enter')
        await until(
          "document.querySelector('[data-parallel-editor] [role=alert]')?.textContent.includes('不改内容重试')",
        )
      } finally {
        await network(false)
      }
      await until('navigator.onLine===true')
      const copy = await draft()
      assert.equal(copy.protocol.note, note)
      assert.equal(copy.protocol.question, '首句如何分段？')
      const id = 'cmp-' + copy.requestId
      assert.equal(await saved(id), 0)
      await open('/humanities?parallel=1', "!!document.querySelector('[data-resume]')")
      await focus('[data-resume]')
      await key('Enter')
      await until("document.activeElement.matches('[data-parallel-editor] h1')")
      assert.equal(await js("document.querySelector('[data-note]').value"), note)
      assert.deepEqual(await draft(), copy)
      assert.equal(await saved(id), 0, 'no automatic submission on reconnect')
      await focus('[data-save-reading]')
      await key('Enter')
      await until("!!document.querySelector('[data-parallel-report]')")
      assert.equal(await js("new URLSearchParams(location.search).get('run')"), id)
      assert.equal(await saved(id), 1)
      assert.equal(await draft(), null)
      console.log(
        'PASS: native keyboard, accessible names, double root text size, online recovery and exact human-confirmed replay at ' +
          width,
      )
    }
  } finally {
    await network(false)
    await send('Network.disable')
  }
}
