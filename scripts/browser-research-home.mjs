import assert from 'node:assert/strict'

export async function verifyResearchHome({ base, send, js, until, screenshot, db, setGuest }) {
  const uid = 'browser-fixture',
    id = crypto.randomUUID()
  const stamp = new Date(Date.now() + 1000).toISOString()
  const question = '叙述者为何在第二段改用这一种称呼？'
  const project = {
    id,
    ownerId: uid,
    status: 'active',
    title: '《心》的称谓变化',
    question,
    description: 'private_description',
    revision: 1,
    members: [],
    links: [],
    milestones: [],
  }
  await db
    .prepare('INSERT INTO research_projects VALUES(?,?,?,?,?,?)')
    .bind(id, uid, JSON.stringify(project), 'active', 1, stamp)
    .run()
  const paragraphs = ['合成第一段', '合成第二段'].map((original, i) => ({
    id: 'home-' + i,
    original,
    translation: '',
    originalSource: '测试用例',
    translationSource: '',
    annotation: '',
    anchor: '',
  }))
  const desk = { schema: 1, passages: paragraphs, position: 'home-1' }
  await db
    .prepare("INSERT INTO literature_reading_desks VALUES(?,'kokoro',4,?)")
    .bind(uid, JSON.stringify(desk))
    .run()
  await db
    .prepare(
      "INSERT INTO workspace_activity(owner_id,kind,target_id,revision,seen_at) VALUES(?,'work','kokoro',0,?) ON CONFLICT(owner_id,kind,target_id,revision) DO UPDATE SET seen_at=excluded.seen_at",
    )
    .bind(uid, stamp)
    .run()
  const home = "document.querySelector('[data-research-home]')"
  const ready = home + "?.dataset.researchHome==='member'"
  const resources = "performance.getEntriesByType('resource').map(e=>new URL(e.name).pathname)"
  async function navigate(path, condition) {
    await js('window.__homePrevious=true')
    await send('Page.navigate', { url: base + path })
    await until('!window.__homePrevious&&(' + condition + ')')
  }
  for (const width of [390, 1280]) {
    await send('Emulation.setDeviceMetricsOverride', {
      width,
      height: 860,
      deviceScaleFactor: 1,
      mobile: width === 390,
    })
    await navigate('/literature', ready)
    assert.equal(await js("document.querySelector('[data-home-question]').textContent"), question)
    assert.equal(await js("document.querySelector('[data-home-project]').hash"), '#projects/' + id)
    assert.equal(
      await js("document.querySelector('[data-home-position]').getAttribute('href')"),
      '/literature?work=kokoro&readerRevision=4&readerPassage=home-1#reader',
    )
    assert.equal(
      await js("document.querySelector('[data-home-position]').textContent.includes('第 2 段')"),
      true,
    )
    assert.equal(
      await js('document.querySelector(\'[data-research-home] a[href="/humanities?parallel=1"]\')!==null'),
      true,
    )
    assert.equal(
      await js('document.querySelector(\'[data-research-home] a[href="/literature#stars"]\')!==null'),
      true,
    )
    assert.equal(
      await js(
        resources +
          ".some(p=>['/api/literature/entries','/api/literature/materials','/api/literature/reading-desk','/api/humanities'].includes(p))",
      ),
      false,
    )
    assert.equal(await js('document.documentElement.scrollWidth<=innerWidth+1'), true)
    assert.equal(await js(resources+".some(p=>/(atlas|star-map|project-link|relations|transmission)-[a-zA-Z0-9_-]+[.]js$/.test(p))"),false)
    await screenshot('research-home-' + width)
    await js("document.querySelector('.rh-routes a').click()")
    await until(
      "location.hash==='#library'&&!!document.querySelector('.work-card')&&!!document.querySelector('.library-actions .primary:not(:disabled)')",
    )
    await js('history.back()')
    await until(ready)
    await js("document.querySelector('[data-home-position]').click()")
    await until(
      "document.querySelector('.reader-pagination span')?.innerText.includes('2 / 2')&&document.querySelector('.reader-text')?.textContent==='合成第二段'",
    )
    await navigate(
      '/literature?language=ja',
      "document.querySelector('.research-language-nav button[aria-pressed=true]')?.innerText.includes('日')",
    )
    assert.equal(
      await js("!!document.querySelector('.work-card')&&!document.querySelector('[data-research-home]')"),
      true,
    )
    console.log(
      'PASS: owner questions, metadata-only research home, exact saved reading, library, language query and Back at width ' +
        width,
    )
  }
  await navigate('/reading-notes',"!!document.querySelector('.notebook-intro h1')&&"+resources+".includes('/api/literature/entries')")
  assert.equal(await js(resources+".includes('/api/integration')"),false)
  assert.equal(await js("!!document.querySelector('[data-research-home]')"),false)
  await send('Page.navigate', { url: 'about:blank' })
  await until("location.href==='about:blank'")
  setGuest(true)
  try {
    await navigate('/literature', home + "?.dataset.researchHome==='guest'")
    assert.equal(
      await js(
        resources +
          ".some(p=>['/api/literature/entries','/api/literature/materials','/api/integration'].includes(p))",
      ),
      false,
    )
    assert.equal(await js("document.querySelectorAll('[data-home-position],[data-home-project]').length"), 0)
    assert.equal(
      await js(
        "document.querySelector('[data-research-home]').innerText.includes(" + JSON.stringify(question) + ')',
      ),
      false,
    )
    await js("document.querySelector('[data-home-example]').click()")
    await until("!!document.querySelector('[data-ed-pair=hana] .ed-fragment')")
    assert.equal(await js("!!document.querySelector('[data-ed-save]')"), false)
    console.log(
      'PASS: anonymous research landing requests no private overview, shows published reading examples and no acquisition action.',
    )
  } finally {
    setGuest(false)
  }
}
