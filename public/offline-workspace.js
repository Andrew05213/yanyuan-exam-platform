'use strict'
// Explicit opt-in queue: only an exact user-clicked snapshot. No background AI or private HTTP caching.
const OfflineWorkspace = {
  owner: null,
  started: false,
  prefix: 'hezhi-sync-v1:',
  marker: 'hezhi-sync-owner-v1',
  key(id) {
    if (!this.owner) return null
    try {
      if (localStorage.getItem(this.marker) !== this.owner) return null
    } catch {
      return null
    }
    return this.prefix + encodeURIComponent(this.owner) + ':' + id
  },
  clearPrivateDrafts(owner, tabOnly = false) {
    if (!owner) return
    const user = encodeURIComponent(owner)
    const names = [
      'yanyuan-draft-v1:',
      'yanyuan-packet-pending-v1:',
      'yanyuan-oral-draft-v1:',
      'hezhi-essay-v1:',
      'hz-review-v1:',
      'hz-essay-review:',
      'hezhi-parallel:',
      'hezhi-project:',
      'hezhi-intake:',
      'hezhi:note:',
    ]
    const prefixes = names.map((n) => n + user + ':')
    // Include the tab-local fork that protects concurrent edits. Keep the
    // original fixed-paper collection and all unrelated account keys.
    for (const storageName of tabOnly ? ['tab'] : ['local', 'tab']) {
      try {
        const store = storageName === 'tab' ? sessionStorage : localStorage
        for (let i = store.length - 1; i >= 0; i--) {
          const key = store.key(i)
          if (!key) continue
          const base = key.startsWith('hz-tab-draft:') ? key.slice('hz-tab-draft:'.length) : key
          if (
            prefixes.some((prefix) => base.startsWith(prefix)) ||
            key === 'hezhi-admission-pending:' + user ||
            key === 'hezhi-worktabs-v1:' + user ||
            key === 'hezhi-ai-recovery-v1:' + user
          )
            store.removeItem(key)
        }
      } catch {}
    }
  },
  reconcile(owner) {
    this.owner = owner || null
    try {
      const previous = localStorage.getItem(this.marker),
        prefix = this.owner ? this.prefix + encodeURIComponent(this.owner) + ':' : null
      for (let i = localStorage.length - 1; i >= 0; i--) {
        const k = localStorage.key(i)
        if (k?.startsWith(this.prefix) && (!prefix || !k.startsWith(prefix))) localStorage.removeItem(k)
      }
      if (previous && previous !== this.owner) this.clearPrivateDrafts(previous)
      if (this.owner) localStorage.setItem(this.marker, this.owner)
      else localStorage.removeItem(this.marker)
    } catch {}
  },
  read(id) {
    try {
      const key = this.key(id),
        v = key && JSON.parse(localStorage.getItem(key) || 'null')
      return v &&
        v.expectedOwner === this.owner &&
        v.packet === id &&
        typeof v.requestId === 'string' &&
        Number.isSafeInteger(v.revision) &&
        v.draft
        ? v
        : null
    } catch {
      return null
    }
  },
  write(id, value) {
    const key = this.key(id)
    if (!key || value.expectedOwner !== this.owner || value.packet !== id) return false
    try {
      localStorage.setItem(key, JSON.stringify(value))
      return true
    } catch {
      return false
    }
  },
  remove(id, requestId) {
    const key = this.key(id)
    if (!key) return
    try {
      if (!requestId || this.read(id)?.requestId === requestId) localStorage.removeItem(key)
    } catch {}
  },
  init(session) {
    this.reconcile(session?.authenticated ? session.userId : null)
    if (this.started) return
    this.started = true
    const status = document.getElementById('offline-connection')
    let notice
    const show = (connected, initial = false) => {
      if (!status) return
      clearTimeout(notice)
      status.textContent = connected
        ? initial
          ? ''
          : '网络已恢复，请核对待同步记录和交卷回执。'
        : '网络离线，已打开的试卷可继续作答。仅在本机保存的草稿尚未交卷。'
      if (connected && !initial)
        notice = setTimeout(() => {
          status.textContent = ''
        }, 6500)
    }
    show(navigator.onLine, true)
    window.addEventListener('online', () => show(true))
    window.addEventListener('offline', () => show(false))
    document.addEventListener(
      'click',
      (e) => {
        const a = e.target.closest?.('a[href]')
        if (!a) return
        const u = new URL(a.href, location.href)
        if (u.origin === location.origin && u.pathname === '/signout-with-chatgpt') {
          if (
            !window.confirm(
              '退出登录将清除此设备当前账号的待同步队列及本机答题、笔记草稿；未同步内容请先备份。继续？',
            )
          ) {
            e.preventDefault()
            return
          }
          if (typeof StudySession !== 'undefined' && !StudySession.current()) {
            e.preventDefault()
            return
          }
          this.reconcile(null)
          if (typeof StudySession !== 'undefined') StudySession.end()
        }
      },
      true,
    )
    window.addEventListener('storage', (e) => {
      if ((e.key === this.marker || e.key === null) && e.newValue !== this.owner) {
        this.clearPrivateDrafts(this.owner, true)
        this.owner = null
        if (typeof StudySession !== 'undefined') StudySession.end()
        else location.reload()
      }
    })
    if ('serviceWorker' in navigator && window.isSecureContext)
      navigator.serviceWorker.register('/hezhi-sw.js', { scope: '/' }).catch(() => {})
  },
}

// The literature SPA is independently bootstrapped; verify the live session before local cleanup.
if (
  typeof location !== 'undefined' &&
  (typeof document === 'undefined' || !document.currentScript?.dataset?.researchSession) &&
  /^\/(literature|reading-notes)\/?$/.test(location.pathname)
)
  fetch('/api/session', { cache: 'no-store', credentials: 'same-origin' })
    .then((r) => {
      if (!r.ok) throw Error('session')
      return r.json()
    })
    .then((s) => OfflineWorkspace.init(s))
    .catch(() => {})
