'use strict'
// A device draft belongs to the account that opened it. Before replacing or
// clearing bytes re-read the slot. A stale page can save its fork to the
// current tab only. Recovery never auto-submits either side of a conflict.
const DraftSlot = (() => {
  function open(key, decode) {
    const owner = PublicApp.session.userId
    const current = () =>
      !!owner &&
      owner === PublicApp.session.userId &&
      PublicApp.session.authenticated &&
      StudySession.current()
    const shadow = 'hz-tab-draft:' + key
    let bytes = null,
      tabBytes = null,
      blocked = '',
      value = null,
      scope = 'local',
      unavailable = false
    if (!current()) throw Error('请先确认当前账户。')
    try {
      bytes = localStorage.getItem(key)
    } catch {
      unavailable = true
    }
    try {
      tabBytes = sessionStorage.getItem(shadow)
    } catch {}
    const source = tabBytes ?? bytes
    if (tabBytes !== null) scope = 'tab'
    if (source !== null)
      try {
        value = decode(JSON.parse(source))
        if (!value) throw Error('empty draft')
      } catch {
        blocked = '本机原稿格式或版本不匹配，已停止覆盖。可导出原件。'
      }
    function warn() {
      if (blocked) return blocked
      if (scope === 'memory') return '当前内容仅保留在页面中，请先导出。'
      if (scope === 'tab') return '本机另有草稿或存储受限。当前修改只保留在此标签页，关闭前请保存或导出。'
      if (unavailable) return '无法读取本机存储，请及时保存或导出。'
      return ''
    }
    function write(next) {
      if (!current() || blocked) return false
      const json = JSON.stringify(next)
      if (scope === 'local' && !unavailable)
        try {
          if (localStorage.getItem(key) === bytes) {
            if (bytes !== json) localStorage.setItem(key, json)
            if (localStorage.getItem(key) === json) {
              bytes = json
              return true
            }
          }
        } catch {}
      try {
        if (sessionStorage.getItem(shadow) === tabBytes) {
          sessionStorage.setItem(shadow, json)
          if (sessionStorage.getItem(shadow) === json) {
            scope = 'tab'
            tabBytes = json
            return true
          }
        }
      } catch {}
      scope = 'memory'
      return false
    }
    function clear() {
      if (!current() || blocked) return false
      try {
        if (scope === 'local' && !unavailable) {
          if (localStorage.getItem(key) !== bytes) {
            scope = 'tab'
            return false
          }
          if (bytes !== null) localStorage.removeItem(key)
          bytes = null
        }
        if (tabBytes !== null && sessionStorage.getItem(shadow) === tabBytes) {
          sessionStorage.removeItem(shadow)
          tabBytes = null
        }
        return true
      } catch {
        return false
      }
    }
    return {
      current,
      value,
      write,
      clear,
      get warning() {
        return warn()
      },
      get blocked() {
        return !!blocked
      },
      get original() {
        return blocked && current() ? source : null
      },
      get scope() {
        return scope
      },
    }
  }
  return Object.freeze({ open })
})()
