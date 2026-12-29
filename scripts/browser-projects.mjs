import assert from 'node:assert/strict'
export async function verifyProjectDirectory({ base, send, js, until, screenshot, db }) {
  const count = async () =>
    (
      await db
        .prepare('SELECT count(*) AS n FROM research_projects WHERE owner_id=?')
        .bind('browser-fixture')
        .first()
    ).n
  for (const width of [390, 1280]) {
    await send('Emulation.setDeviceMetricsOverride', {
      width,
      height: 850,
      deviceScaleFactor: 1,
      mobile: width === 390,
    })
    await js('window.__beforeDirectory=true')
    await send('Page.navigate', { url: base + '/index.html?directory=' + width + '#projects' })
    await until("!window.__beforeDirectory && !!document.querySelector('[data-create] [name=question]')")
    const before = await count()
    await js(`(()=>{
      const native=window.fetch
      window.fetch=async(url,options)=>{
        const r=await native(url,options)
        if(String(url)==='/api/research-projects'&&options?.method==='POST'&&JSON.parse(options.body).action==='create'&&r.ok){
          window.__project=(await r.json()).id
          window.fetch=native
          return Response.json({error:'创建回执丢失'},{status:504})
        }
        return r
      }
      const form=document.querySelector('[data-create]')
      form.elements.title.value='季节对读 ${width}'
      form.elements.question.value='相同词语在两处的功能是否相同？'
      form.requestSubmit()
   })()`)
    await until(
      "!!window.__project&&document.querySelector('[data-create] [role=status]')?.innerText.includes('回执丢失')",
    )
    const key = await js('window.__project')
    assert.equal(await count(), before + 1)
    await send('Page.reload')
    await until(
      "!window.__project&&document.querySelector('[data-create] [name=title]')?.readOnly&&!!document.querySelector('[data-project]')",
    )
    assert.equal(await js("document.querySelector('[data-create] [name=title]').value"), '季节对读 ' + width)
    await js("document.querySelector('[data-create]').requestSubmit()")
    await until("!!document.querySelector('[data-bench=bench-plan]')")
    assert.equal(await js('location.hash'), '#projects/' + key)
    assert.equal(await count(), before + 1)
    await js('window.__previousProject=true')
    await send('Page.reload')
    await until("!window.__previousProject&&!!document.querySelector('[data-project-workbench]')")
    await js("document.querySelector('[data-back]').click()")
    await until("location.hash==='#projects'&&!!document.querySelector('[data-project-search]')")
    assert.equal(await js("document.querySelectorAll('[data-project]').length"), before + 1)
    assert.equal(await js("!!document.querySelector('[data-project-workbench]')"), false)
    await js(
      `document.querySelector('[data-project="${key}"]').scrollIntoView({behavior:'instant',block:'center'})`,
    )
    await screenshot('project-list-' + width)
    await js(`document.querySelector('[data-project="${key}"]').click()`)
    await until("document.querySelector('[data-bench=bench-plan]')!==null")
    await js('history.back()')
    await until("location.hash==='#projects'&&!!document.querySelector('[data-project]')")
    assert.equal(await js('document.documentElement.scrollWidth<=innerWidth+1'), true)
    await js('history.forward()')
    await until("!!document.querySelector('[data-bench=bench-plan]')")
    assert.equal(await js('location.hash'), '#projects/' + key)
    // Reproduce old links from the graph, search and archive. The first
    // click switches reports without changing the project route.
    const reports = ['旧版', '新版'].map((label) => ({
      id: crypto.randomUUID(),
      at: new Date().toISOString(),
      report: { title: '测试报告', sections: [{ heading: '证据', paragraphs: [label + '合成段落'] }] },
      links: [],
    }))
    const bench = {
      theme: '',
      purpose: '',
      plan: '',
      progress: '',
      review: [],
      hypotheses: [],
      draft: { background: '', method: '', limitations: '', conclusion: '' },
      reports,
    }
    await db
      .prepare(
        "UPDATE research_projects SET payload=json_set(payload,'$.workbench',json(?)) WHERE owner_id=? AND id=?",
      )
      .bind(JSON.stringify(bench), 'browser-fixture', key)
      .run()
    const legacy = new URL('/index.html', base)
    legacy.searchParams.set('directory', String(width))
    legacy.searchParams.set('openProject', key)
    legacy.searchParams.set('openReport', reports[0].id)
    legacy.hash = '#projects'
    const displayed = (i) =>
      `location.hash==='#projects/${key}'&&new URL(location.href).searchParams.get('openReport')==='${reports[i].id}'&&document.querySelector('[data-report-body]')?.innerText.includes('${reports[i].report.sections[0].paragraphs[0]}')`
    await send('Page.navigate', { url: legacy.href })
    await until(displayed(0))
    assert.equal(await js("new URL(location.href).searchParams.has('openProject')"), false)
    assert.equal(await js("new URL(location.href).searchParams.get('directory')"), String(width))
    await js('window.__oldReport=true')
    await send('Page.reload')
    await until('!window.__oldReport&&' + displayed(0))
    await js("document.querySelector('[data-bench=bench-plan] [name=theme]').value='未提交主题'")
    await js(`document.querySelector('[data-report="${reports[1].id}"]').click()`)
    await until(displayed(1))
    await js('history.back()')
    await until(displayed(0))
    assert.equal(
      await js("document.querySelector('[data-bench=bench-plan] [name=theme]').value"),
      '未提交主题',
    )
    await js('history.forward()')
    await until(displayed(1))
    await js("document.querySelector('[data-back]').click()")
    await until(
      "location.hash==='#projects'&&!!document.querySelector('[data-project-search]')&&!new URL(location.href).searchParams.has('openReport')",
    )
    await js('history.back()')
    await until(displayed(1))
    await js('history.forward()')
    await until("location.hash==='#projects'&&!!document.querySelector('[data-project-search]')&&!new URL(location.href).searchParams.has('openReport')")
    await js('history.back()')
    await until(displayed(1))
    legacy.searchParams.set('openReport', 'missing-report')
    await send('Page.navigate', { url: legacy.href })
    await until("document.querySelector('[data-bench-status]')?.textContent.includes('报告不存在')")
    assert.equal(
      await js(
        "new URL(location.href).searchParams.has('openReport')||!!document.querySelector('[data-report-body]').textContent",
      ),
      false,
    )
    console.log(
      'PASS: legacy project/report links, reload, report history with an unsaved form, directory and missing archive at ' +
        width,
    )
    console.log(
      'PASS: populated project list, 504 retry after reload, retained project deep link, Back and Forward at ' +
        width,
    )
  }
}
