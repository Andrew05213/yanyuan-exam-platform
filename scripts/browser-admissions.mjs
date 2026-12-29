import assert from 'node:assert/strict'

export async function verifyAdmissionRecovery({ base, send, js, until, screenshot, db, mf }, width) {
  await send('Page.navigate', { url: base + '/index.html#admissions' })
  await until("!!document.querySelector('[name=city]')")
  const saved = await db
    .prepare('SELECT version FROM admissions_plans WHERE user_id=?')
    .bind('browser-fixture')
    .first()
  await js(`(()=>{
    const native=window.fetch
    window.fetch=async(url,options)=>{
      const r=await native(url,options)
      if(String(url)==='/api/admissions'&&options?.method==='PUT'&&r.ok){
       window.__planReceipt=(await r.json()).version
       window.fetch=native
       return Response.json({error:'测试方案回执丢失'},{status:504})
      }
      return r
    }
    document.querySelector('[name=school][value=pku]').checked=true
    document.querySelector('[name=city]').value='北京'
    document.querySelector('[data-admission-profile] summary').click()
    document.querySelector('[data-indicator]').value='2'
    document.querySelector('[data-indicator]').dispatchEvent(new Event('change',{bubbles:true}))
    document.querySelector('button[value=save]').click()
  })()`)
  await until("!!window.__planReceipt&&!!document.querySelector('[data-admission-pending]')")
  assert.equal(await js("document.querySelector('.admissions-fields').disabled"), true)
  assert.equal(await js('document.documentElement.scrollWidth<=innerWidth+1'), true)
  const planVersion = await js('window.__planReceipt')
  assert.notEqual(planVersion, saved?.version)
  await screenshot('admissions-pending-' + width)
  await send('Page.reload')
  await until("!window.__planReceipt && !!document.querySelector('[data-admission-resolve=retry]')")
  await js("document.querySelector('[data-admission-resolve=retry]').click()")
  await until(
    "!document.querySelector('[data-admission-pending]') && document.body.innerText.includes('已确认原请求')",
  )
  const replay = await db
    .prepare('SELECT version FROM admissions_plans WHERE user_id=?')
    .bind('browser-fixture')
    .first()
  assert.equal(replay.version, planVersion)
  assert.equal(
    await js("Object.keys(sessionStorage).some(x=>x.startsWith('hezhi-admission-pending:'))"),
    false,
  )
  await screenshot('admissions-' + width)
  console.log('PASS: school plan lost receipt, locked recovery, reload and exact replay at width ' + width)
  if (width === 390) {
    const remotePlan = await db
      .prepare('SELECT payload,version FROM admissions_plans WHERE user_id=?')
      .bind('browser-fixture')
      .first()
    const proposal = { ...JSON.parse(remotePlan.payload), city: '上海' }
    const elsewhere = await mf.dispatchFetch('https://study.test/api/admissions', {
      method: 'PUT',
      headers: { 'oai-authenticated-user-id': 'browser-fixture', 'Content-Type': 'application/json' },
      body: JSON.stringify({ plan: proposal, version: remotePlan.version }),
    })
    assert.equal(elsewhere.status, 200)
    const remoteVersion = (await elsewhere.json()).version
    await js("document.querySelector('button[value=save]').click()")
    await until(
      "document.querySelector('[data-admission-diff]')?.textContent.includes('优先城市 · 本机为北京，已保存为上海')",
    )
    assert.equal(await js("document.querySelectorAll('[data-admission-diff] li').length"), 1)
    await screenshot('admissions-conflict-390')
    assert.equal(
      await js("document.querySelector('[data-admission-pending]').textContent.includes('北京')"),
      true,
    )
    await js("document.querySelector('[data-admission-resolve=retry]').click()")
    await until("document.querySelector('[data-admission-pending]')?.textContent.includes('冲突')")
    await js(`(()=>{
       window.__nativeConfirm=window.confirm
       window.confirm=()=>true
       document.querySelector('[data-admission-resolve=edit]').click()
    })()`)
    await until(
      "!document.querySelector('[data-admission-pending]')&&document.querySelector('[data-admission-state]')?.textContent.includes('尚未保存')",
    )
    await js('window.confirm=window.__nativeConfirm')
    assert.equal(await js("document.querySelector('[name=city]').value"), '北京')
    assert.equal(
      (
        await db
          .prepare('SELECT version FROM admissions_plans WHERE user_id=?')
          .bind('browser-fixture')
          .first()
      ).version,
      remoteVersion,
    )
    await js("document.querySelector('button[value=save]').click()")
    await until("document.body.innerText.includes('方案已保存。')")
    console.log(
      'PASS: remote plan changed, compare both copies, restore local as uncommitted edits, then save explicitly.',
    )
  }
  await js('window.__previousPage=true')
  await send('Page.reload')
  await until('!window.__previousPage')
  await until(
    "document.querySelector('[data-indicator]')?.value==='2' && !!document.querySelector('a[href^=\"#task/\"]')",
  )
  assert.equal(await js("document.querySelector('[name=city]').value"), '北京')
  await js('document.querySelector(\'.admissions-results a[href^="#task/"]\').click()')
  await until(
    "location.hash.startsWith('#task/') && !!document.querySelector('#screen h1') && !document.querySelector('.admissions-workspace')",
  )
}
