'use strict'

const ResearchProjects = {
  pending: new Map(),
  reads: null,
  leave() {
    this.reads?.cancel()
    window.removeEventListener('popstate', this.restoreProjectRoute)
  },
  async request(query = '', body, signal) {
    let slot = ''
    if (body && !body.requestId && body.action !== 'create' && body.action !== 'delete') {
      slot = JSON.stringify(body)
      if (!this.pending.has(slot)) this.pending.set(slot, crypto.randomUUID())
      body = { ...body, requestId: this.pending.get(slot) }
    }
    const data = await StudyResearch.workspaceJSON(StudySession.request, '/api/research-projects' + query, {
      signal,
      ...(body
        ? {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
          }
        : {}),
    })
    if (slot) this.pending.delete(slot)
    return data
  },
  // Back from the directory to a specific archive changes both query and
  // fragment. Browsers can emit popstate alone for that transition. Defer to
  // the regular router first. In-project changes only restore the report panel.
  restoreProjectRoute() {
    const target = location.hash
    const from = WorkTabs.current
    if (from === target) return
    if (
      !new URL(location.href).searchParams.has('openReport') &&
      !document.querySelector('[data-report][aria-expanded=true]')
    )
      return
    setTimeout(() => {
      if (target === location.hash && WorkTabs.current === from && StudySession.current()) route()
    }, 0)
  },
  render(selected = '') {
    if (!PublicApp.session.authenticated) {
      PublicApp.gate('登录后打开研究项目')
      return
    }
    // Only mount browser events after the authenticated view actually opens.
    window.addEventListener('popstate', this.restoreProjectRoute)
    const screen = document.querySelector('#screen')
    this.reads ??= StudyResearch.latestRead()
    StudyHome.show(screen, StudyResearch.ProjectShell, {})
    const page = new URL(location.href)
    const old = page.searchParams.get('openProject') || ''
    const id = selected || (/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(old) ? old : '')
    if (!id || (old && old !== id)) page.searchParams.delete('openReport')
    if (page.searchParams.has('openProject')) {
      page.searchParams.delete('openProject')
      page.hash = id ? '#projects/' + id : '#projects'
    }
    if (page.href !== location.href) {
      history.replaceState(history.state, '', page)
      if (typeof WorkTabs !== 'undefined') WorkTabs.before(page.hash)
    }
    this.open(screen.querySelector('.project-workspace'), id)
  },
  async open(root, id = '', offset = 0, search = '') {
    const task = this.reads.begin()
    const current = () => root.isConnected && task.current() && StudySession.current()
    if (!current()) return
    const services = {
      current,
      pendingKey: 'hezhi-project:' + encodeURIComponent(PublicApp.session.userId) + ':create',
      open: (...args) => this.open(root, ...args),
      navigate: (key) => {
        if (current()) location.hash = key ? '#projects/' + key : '#projects'
      },
      exportRaw: text => Hub.download('项目创建记录.txt', text, 'text/plain;charset=utf-8'),
      send: body => this.request('', body),
    }
    StudyHome.show(root, StudyResearch.ProjectStatus, {})
    try {
      const query = id
        ? { id, noteOffset: String(offset), noteQuery: search }
        : { offset: String(offset), q: search }
      const data = await this.request('?' + new URLSearchParams(query), null, task.signal)
      if (!current()) return
      if (id && data?.project?.id !== id) throw Error('项目回执与当前页面不符。')
      StudyHome.show(root, id ? StudyResearch.ProjectDetail : StudyResearch.ProjectList, {
        data, offset, search, services,
      })
      const dock = root.querySelector('[data-project-workbench]')
      if (!dock || !data.workbench || data.project.role !== 'owner') return
      ProjectWorkbench.mount(dock, data.project, data.workbench, data.projectGraph, async states => {
        if (!current()) return
        await this.open(root, id)
        const active = root.querySelector('[data-project-workbench]')
        if (!active || !root.isConnected || !StudySession.current()) return
        const groups = active.querySelectorAll('.hub-panel > details')
        states.forEach((value, i) => {
          if (groups[i]) groups[i].open = value
        })
        const status = active.querySelector('[data-bench-status]')
        if (status) {
          status.textContent = '已保存。'
          status.focus()
        }
      })
    } catch (error) {
      if (!current()) return
      StudyHome.show(root, StudyResearch.ProjectStatus, {
        error: error.message,
        back: () => id ? services.navigate() : this.open(root),
      })
    }
  },
}
