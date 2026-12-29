import assert from 'node:assert/strict'

// The real static admin page talks only to this per-document, in-browser
// fixture. verify_admin separately checks auth against the compiled Worker.
function installFixture() {
  if (location.pathname !== '/admin.html') return
  const scenario = new URLSearchParams(location.search).get('guard')
  if (!scenario) return
  const state = (window.adminFixture = { scenario, seen: [], deny: false })
  window.fetch = async (url, options) => {
    const headers = new Headers(options.headers)
    state.seen.push([url, headers.get('X-Hezhi-Session'), options.method, options.redirect])
    if (url === '/api/admin/session' || url === '/api/admin/session?check=1') {
      if (state.deny)
        return Response.json({ error: 'changed' }, { status: 409, headers: { 'X-Hezhi-Session': 'changed' } })
      return Response.json({ userId: 'admin+test', admin: true, encryptionReady: true })
    }
    if (url === '/api/admin/providers') {
      if (options.method === 'POST') return Response.json({ error: 'revision conflict' }, { status: 409 })
      return Response.json({
        providers: [
          {
            name: 'Private record',
            id: 'sample',
            model: 'private-model',
            baseUrl: 'https://example.invalid',
            enabled: true,
          },
        ],
        encryptionReady: true,
      })
    }
    if (url === '/api/admin/oral-audio')
      return scenario === 'startup'
        ? new Response('No access', { status: 403 })
        : Response.json({ settings: { providerId: null, revision: 1 } })
    if (url.startsWith('/api/admin/usage?')) {
      await new Promise((resolve) => {
        state.release = resolve
      })
      state.finished = true
      return Response.json({
        rows: [{ userId: 'late-private-record' }],
        totals: [],
        pagination: { page: 1, pages: 1, total: 1 },
      })
    }
    throw Error('Unexpected call')
  }
}

export async function verifyAdminSession({ base, send, js, until }) {
  await send('Page.enable')
  const { identifier } = await send('Page.addScriptToEvaluateOnNewDocument', {
    source: '(' + installFixture.toString() + ')()',
  })
  try {
    for (const [scenario, width] of [
      ['startup', 390],
      ['switch', 1280],
      ['revoked', 390],
    ]) {
      await send('Emulation.setDeviceMetricsOverride', {
        width,
        height: 850,
        deviceScaleFactor: 1,
        mobile: width === 390,
      })
      await send('Page.navigate', { url: base + '/admin.html?guard=' + scenario })
      await until("window.adminFixture?.scenario==='" + scenario + "'&&window.adminFixture.seen.length>=3")
      if (scenario !== 'startup') {
        await until("!document.querySelector('#admin-app').hidden")
        assert.equal(
          await js("document.querySelector('#providers-list').textContent.includes('Private record')"),
          true,
        )
        await js("document.querySelector('#provider-form').requestSubmit()")
        await until("document.querySelector('#provider-message').textContent.includes('revision conflict')")
        assert.equal(await js("document.querySelector('#admin-app').hidden"), false)
        await js(
          "document.querySelector('#provider-key').value='test-only';document.querySelector('#tab-usage').click()",
        )
        await until('!!window.adminFixture.release')
        if (scenario === 'switch') {
          await js(
            "window.adminFixture.deny=true;window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}))",
          )
        } else {
          await js(
            "window.dispatchEvent(new StorageEvent('storage',{key:'hezhi-sync-owner-v1',newValue:'another-user'}))",
          )
        }
      }
      await until("!document.querySelector('#admin-retry').hidden")
      if (scenario !== 'startup') {
        await js('window.adminFixture.release()')
        await until('window.adminFixture.finished')
      }
      const all = await js('window.adminFixture.seen')
      assert.deepEqual(all[0], ['/api/admin/session', null, 'GET', 'error'])
      assert.ok(
        all
          .slice(1)
          .every(([, marker, , redirect]) => marker === 'user:admin%2Btest' && redirect === 'error'),
      )
      if (scenario === 'switch') assert.ok(all.some(([url]) => url === '/api/admin/session?check=1'))
      const before = all.length
      await js("document.querySelector('#refresh-providers').click()")
      assert.equal(await js('window.adminFixture.seen.length'), before)
      assert.equal(
        await js("document.querySelector('#admin-app').hidden&&document.querySelector('#admin-app').inert"),
        true,
      )
      assert.equal(
        await js(
          "document.querySelector('#provider-key').value+document.querySelector('#admin-account').textContent",
        ),
        '',
      )
      assert.doesNotMatch(
        await js('document.body.textContent'),
        /Private record|late-private-record|private-model/,
      )
      assert.match(
        await js("document.getElementById('access-title').textContent"),
        scenario === 'startup' ? /没有管理权限/ : /账户已变化/,
      )
    }
    console.log(
      'PASS: administrator startup revocation, same-page write conflict, account switch on restore, cross-tab logout, late usage response and private field cleanup.',
    )
  } finally {
    await send('Page.removeScriptToEvaluateOnNewDocument', { identifier })
  }
}
