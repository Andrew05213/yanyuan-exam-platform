import assert from 'node:assert/strict'

export async function verifyEditionDesk({ base, send, js, until, screenshot, db }) {
  const choose = async (selector, value) =>
    js(
      `(()=>{const el=document.querySelector('${selector}');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(el,'${value}');el.dispatchEvent(new Event('change',{bubbles:true}))})()`,
    )
  for (const width of [390, 1280]) {
    await send('Emulation.setDeviceMetricsOverride', {
      width,
      height: 860,
      deviceScaleFactor: 1,
      mobile: width === 390,
    })
    await send('Page.navigate', { url: base + '/literature#editions' })
    await until("!!document.querySelector('[data-ed-pair=hana] [data-ed-save]')")
    assert.equal(await js("document.querySelectorAll('.ed-fragment').length"), 4)
    await js("document.querySelector('[data-ed-id=hana-ws-2150454-b]').click()")
    await until("document.querySelector('.ed-citation blockquote')?.textContent.includes('池尾地方')")
    const href = await js('location.href')
    assert.match(href, /pair=hana&edition=hana-ws-2150454&fragment=b#editions$/)
    assert.equal(await js("document.querySelector('.ed-citation blockquote').lang"), 'zh')
    await js('window.__fragment=true')
    await send('Page.reload')
    await until(
      "!window.__fragment&&document.querySelector('[data-ed-id=hana-ws-2150454-b]')?.getAttribute('aria-pressed')==='true'&&!!document.querySelector('[data-ed-save]')",
    )
    const positions = await js(
      "Array.from(document.querySelectorAll('.ed-active .ed-fragment'),el=>{const {x,y}=el.getBoundingClientRect();return [x,y]})",
    )
    assert.equal(width === 390 ? positions[0][1] < positions[1][1] : positions[0][0] < positions[1][0], true)
    assert.equal(await js('document.documentElement.scrollWidth<=innerWidth+1'), true)
    await js("document.querySelector('.ed-sheet').scrollIntoView({block:'center',behavior:'instant'})")
    await screenshot('editions-' + width)
    await choose('#ed-work', 'guxiang')
    await until("!!document.querySelector('.ed-gap')&&!document.querySelector('[data-ed-save]')")
    assert.equal(await js("!!document.querySelector('.ed-gap a[href*=card59433]')"), true)
    const firstVersion = await js('location.href')
    await choose('#ed-translation', 'guxiang-inoue-42939')
    await until("!!document.querySelector('.ed-gap a[href*=card42939]')")
    assert.equal(await js("document.querySelectorAll('.ed-fragment[lang=ja]').length"), 0)
    const secondVersion = await js('location.href')
    await js("document.querySelector('[data-ed-id=guxiang-pg-27166-a]').click()")
    await until(
      "location.href.includes('alongside=guxiang-inoue-42939')&&!!document.querySelector('.ed-gap a[href*=card42939]')",
    )
    await js('window.__guxiang=true')
    await send('Page.reload')
    await until(
      "!window.__guxiang&&!!document.querySelector('.ed-gap a[href*=card42939]')&&!!document.querySelector('.ed-citation blockquote')",
    )
    const history = await send('Page.getNavigationHistory')
    assert.deepEqual(
      history.entries.slice(history.currentIndex - 2, history.currentIndex).map((x) => x.url),
      [firstVersion, secondVersion],
    )
    await js('history.back()')
    await until(
      "!!document.querySelector('.ed-gap a[href*=card42939]')&&!document.querySelector('.ed-citation blockquote')",
    )
    assert.equal(await js('location.href'), secondVersion)
    await js('history.back()')
    await until("!!document.querySelector('.ed-gap a[href*=card59433]')")
    assert.equal(await js('location.href'), firstVersion)
    await choose('#ed-work', 'xue-er')
    await until("!!document.querySelector('[data-ed-pair=xue-er] [data-ed-save]')")
    assert.equal(
      await js("document.querySelector('.ed-fragment[lang=ja]').innerText.includes('學びて時に之を習ふ')"),
      true,
    )
    const before = await db
      .prepare("SELECT count(*) n FROM dh_text_versions WHERE user_id=? AND text_id LIKE 'edition-xueer-%'")
      .bind('browser-fixture')
      .first()
    assert.equal(before.n, width === 390 ? 0 : 2)
    await js(
      "document.querySelector('.ed-save summary').click(); document.querySelector('[data-ed-save]').click()",
    )
    await until("document.querySelectorAll('[data-ed-open]').length===2")
    const rows = await db
      .prepare("SELECT count(*) n FROM dh_text_versions WHERE user_id=? AND text_id LIKE 'edition-xueer-%'")
      .bind('browser-fixture')
      .first()
    assert.equal(rows.n, 2)
    await js("document.querySelectorAll('[data-ed-open]')[1].click()")
    await until("document.querySelector('#dh-original-text')?.value.includes('之を習ふ')")
    assert.match(await js('location.href'), /revision=1&passage=p1/)
    await send('Page.navigate', { url: base + '/literature?pair=hana&edition=xueer-ja-214057#editions' })
    await until("!!document.querySelector('.ed-desk [role=alert]')")
    assert.equal(await js("document.querySelectorAll('.ed-fragment').length"), 0)
    console.log(
      'PASS: two text directions, metadata-only editions, invalid version, fragment reload, browser Back and explicit acquisition at width ' +
        width,
    )
  }
}
