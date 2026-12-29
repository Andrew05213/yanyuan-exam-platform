'use strict'
// Preserve the bookmark and the authenticated route. The component owns the
// request lifecycle, visible graph and revision-checked changes.
const KnowledgeGraph = {
  root: null,
  leave() {
    if (this.root) StudyHome.clear(this.root)
    this.root = null
  },
  render() {
    this.leave()
    if (!PublicApp.session.authenticated) return PublicApp.gate('登录后打开私人知识图谱')
    const screen = document.querySelector('#screen')
    const url = new URL(location.href)
    const id = url.searchParams.get('kgFocus')
    const focus = id && id.length <= 1600 ? id : ''
    if (id) {
      url.searchParams.delete('kgFocus')
      history.replaceState(history.state, '', url.pathname + url.search + url.hash)
    }
    this.root = screen
    StudyHome.show(screen, StudyResearch.GraphWorkspace, {
      focus,
      services: { current: StudySession.current, request: StudySession.request },
    })
  },
}
