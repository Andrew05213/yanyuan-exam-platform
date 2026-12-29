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
    console.log(
      'PASS: populated project list, 504 retry after reload, retained project deep link, Back and Forward at ' +
        width,
    )
  }
}
