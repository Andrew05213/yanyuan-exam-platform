'use strict'
// Compatibility boundary for the hash router and the existing plan editor.
// Only the current, verified mount may publish owner-scoped summaries.
const Today = {
  view: null,
  date: null,
  leave() {
    if (typeof StudyPlanner !== 'undefined') StudyPlanner.leave()
    this.view?.leave()
    this.view = null
    this.date = null
  },
  plan(data) {
    if (!this.view || !this.date || data.date !== this.date) return
    const day = StudyAgenda.daySummary(data.date, data.plan.tasks, data.candidates)
    this.view.plan({ ...day, truncated: !!data.truncated })
  },
  planFailed(date) {
    if (date === this.date) this.view?.plan(null)
  },
  render() {
    if (this.view) this.leave()
    if (!StudySession.current()) return
    const member = PublicApp.session.authenticated
    const host = document.createElement('div')
    document.querySelector('#screen').replaceChildren(host)
    this.view = StudyHome.mount(host, {
      member,
      current: () => host.isConnected && currentView === 'today' && StudySession.current(),
      signin: member ? '' : PublicApp.signin(),
      latest: (packet) => StudyFlow.latestDraft(packet),
      fmt: (seconds) => Hub.fmt(seconds),
      kinds: StudyFlow.kindNames(),
      recordLink: (record) => StudyFlow.recordLink(record),
      async load(signal) {
        const response = await StudySession.request('/api/today', {
          credentials: 'same-origin',
          cache: 'no-store',
          signal,
        })
        if (!response.ok) throw Error('学习档案暂不可用。')
        return response.json()
      },
      planner: (root, day) => {
        this.date = day
        StudyPlanner.mount(root, day)
      },
      chief: (root, signal) => StudyChief.mount(root, signal),
    })
  },
}
