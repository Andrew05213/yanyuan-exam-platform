'use strict'

// A page is bound once, to a server-verified identity. A header records the
// page's expectation only. Authentication still comes from the gateway.
const StudySession = (() => {
  const marker = 'hezhi-sync-owner-v1'
  const lifecycle = new AbortController()
  let expected
  let monitoring = false
  let pending

  function identity(session) {
    if (session?.authenticated === false && !session.userId) return null
    if (
      session?.authenticated !== true ||
      typeof session.userId !== 'string' ||
      !session.userId.trim() ||
      session.userId.length > 300
    ) {
      throw Error('登录状态无法确认，请重新载入。')
    }
    return session.userId
  }

  function markerValue() {
    try {
      return localStorage.getItem(marker)
    } catch {
      return undefined
    }
  }

  function end() {
    if (lifecycle.signal.aborted) return
    lifecycle.abort()
    if (typeof OfflineWorkspace !== 'undefined') OfflineWorkspace.clearPrivateDrafts?.(expected, true)
    if (typeof OralCapture !== 'undefined') OralCapture.end()
    if (typeof EssayPhotos !== 'undefined') EssayPhotos.leave()
    if (typeof StudyHome !== 'undefined') StudyHome.clear?.()
    // Drop UI immediately. Do not let unload handlers repopulate cleared drafts.
    window.addEventListener('beforeunload', (event) => event.stopImmediatePropagation(), true)
    document.querySelectorAll('dialog[open]').forEach((dialog) => dialog.close())
    const panel = document.createElement('main')
    panel.className = 'empty-state'
    const title = document.createElement('h1')
    title.textContent = '登录状态已变化'
    const message = document.createElement('p')
    message.textContent = '此标签页已停止读写。请重新打开工作区，确认当前账户。'
    const reopen = document.createElement('a')
    reopen.href = '/index.html#today'
    reopen.className = 'btn primary'
    reopen.textContent = '重新打开工作区'
    panel.append(title, message, reopen)
    document.body.replaceChildren(panel)
    reopen.focus()
  }

  function current() {
    if (expected === undefined || lifecycle.signal.aborted) return false
    if (monitoring && markerValue() !== expected) {
      end()
      return false
    }
    return true
  }

  function requireCurrent() {
    if (!current()) throw Error('登录状态未确认或已变化，请重新打开工作区。')
  }

  function bind(snapshot, initial) {
    const user = identity(snapshot)
    const latest = markerValue()
    if (expected !== undefined || (latest !== initial && latest !== user)) {
      end()
      throw Error('账户已切换。')
    }
    expected = user
    OfflineWorkspace.reconcile(user)
    monitoring = markerValue() === user
    window.addEventListener('storage', (event) => {
      if (event.key === marker || event.key === null) current()
    })
    window.addEventListener('pageshow', (event) => {
      if (event.persisted) recheck()
    })
    window.addEventListener('online', recheck)
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) recheck()
    })
    // Stop late submits and draft saves from a signed-out document, even when
    // another tab is still on an old page and no network is available.
    window.addEventListener(
      'pagehide',
      (event) => {
        if (!current()) event.stopImmediatePropagation()
      },
      true,
    )
  }

  async function request(path, options = {}) {
    requireCurrent()
    const url = new URL(path, location.href)
    if (url.origin !== location.origin || !url.pathname.startsWith('/api/')) {
      throw Error('只允许同站工作区请求。')
    }
    const headers = new Headers(options.headers)
    headers.set('X-Hezhi-Session', expected === null ? 'guest' : 'user:' + encodeURIComponent(expected))
    // Older WebKit has no AbortSignal.any. The post-response identity
    // check still discards a late reply when a caller supplied its own signal.
    const signal = options.signal
      ? AbortSignal.any
        ? AbortSignal.any([lifecycle.signal, options.signal])
        : options.signal
      : lifecycle.signal
    const response = await fetch(path, {
      ...options,
      signal,
      headers,
      cache: 'no-store',
      credentials: 'same-origin',
      redirect: 'error',
    })
    if (response.headers.get('X-Hezhi-Session') === 'changed') end()
    requireCurrent()
    return response
  }

  function recheck() {
    if (!current() || pending) return pending
    pending = request('/api/session?check=1', { signal: AbortSignal.timeout?.(10000) })
      .then(async (response) => {
        if (response.ok && identity(await response.json()) !== expected) end()
      })
      .catch(() => {
        /* A temporary network failure does not sign the user out. */
      })
      .finally(() => {
        pending = undefined
      })
    return pending
  }

  return Object.freeze({ bind, current, end, markerValue, request, recheck })
})()
