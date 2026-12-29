'use strict'
// Keyboard and legacy button adapter. Native React pages already own a
// renderer and receive the same opening event without downloading another.
;(() => {
  let host
  let opening = false
  const services = {
    current: () => StudySession.current(),
    request: (path, init) => StudySession.request(path, init),
    async quick(query) {
      if (!StudySession.current()) return []
      await StudyResources.ready(['bank', 'schools'])
      if (!StudySession.current()) return []
      return findPracticeSearchHits(query).map(hit => ({
        title: hit.title,
        description: hit.description,
        open: () => openPracticeSearchHit(hit),
      }))
    },
  }
  async function open(trigger) {
    if (opening || document.querySelector('dialog[open]') || !StudySession.current()) return
    if (typeof StudyFeatures === 'undefined') {
      window.dispatchEvent(new CustomEvent('hezhi:open-search', { detail: trigger }))
      return
    }
    opening = true
    try {
      await StudyFeatures.ready('searchView')
      if (!StudySession.current() || document.querySelector('dialog[open]')) return
      if (!host?.isConnected) {
        host = document.createElement('div')
        document.body.append(host)
      }
      StudyHome.show(host, StudySearch.SearchDialog, { opening: { trigger }, services })
    } catch {
      if (StudySession.current()) {
        const message = document.createElement('p')
        message.setAttribute('role', 'alert')
        message.textContent = '搜索界面暂时无法加载，请重新打开搜索。'
        document.body.prepend(message)
        setTimeout(() => message.remove(), 5000)
      }
    } finally {
      opening = false
    }
  }
  document.addEventListener('click', event => {
    const trigger = event.target.closest?.('[data-global-search-open]')
    if (!trigger) return
    event.preventDefault()
    void open(trigger)
  })
  document.addEventListener('keydown', event => {
    if (event.defaultPrevented || event.isComposing || document.querySelector('dialog[open]')) return
    if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === 'k') {
      event.preventDefault()
      void open(document.activeElement)
    }
  })
  window.__hezhiSearchReady = true
})()
