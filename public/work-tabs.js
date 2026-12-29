'use strict'
// Route tabs, not independent DOM instances. Do not persist note bodies, answers, or model payloads.
const WorkTabs = {
  root: null,
  tabs: [],
  current: '#today',
  states: new Map(),
  owner: null,
  serial: 0,
  max: 8,
  valid(hash) {
    return (
      typeof hash === 'string' &&
      hash.startsWith('#') &&
      hash.length > 1 &&
      !StudyRoutes.resolve(hash, { authenticated: true }).unknown
    )
  },
  key() {
    return this.owner ? 'hezhi-worktabs-v1:' + encodeURIComponent(this.owner) : null
  },
  label(hash) {
    const path = hash.slice(1).split('/')
    return (
      {
        packet: '训练卷',
        attempt: '作答复盘',
        paper: '模拟卷',
        'fixed-review': '本机复盘',
        school: '学校专区',
        essay: '作文档案',
        mistake: '错题复习',
        preset: '个人预设',
        task: '口试任务',
        run: '组合口试',
        report: '学习报告',
        feedback: '反馈',
      }[path[0]] ||
      names[path[0]] ||
      '工作区'
    )
  },
  init() {
    if (this.root) return
    this.root = document.getElementById('work-tabs')
    if (!this.root) return
    this.owner = PublicApp.session.authenticated ? PublicApp.session.userId : null
    this.current = this.valid(location.hash) ? location.hash : '#today'
    const key = this.key()
    if (key)
      try {
        const list = JSON.parse(sessionStorage.getItem(key) || '[]')
        if (Array.isArray(list))
          this.tabs = [...new Set(list.filter((x) => this.valid(x)))].slice(0, this.max)
      } catch {}
    this.tabs = this.tabs.length ? this.tabs : ['#today']
    this.draw()
  },
  save() {
    const key = this.key()
    if (key)
      try {
        sessionStorage.setItem(key, JSON.stringify(this.tabs))
      } catch {}
  },
  pin() {
    if (this.tabs.includes(this.current)) return
    if (this.tabs.length >= this.max) {
      toast('最多固定8个标签，请先关闭一个。')
      return
    }
    this.tabs.push(this.current)
    this.save()
    this.draw(this.tabs.length - 1)
  },
  draw(focus) {
    if (!this.root) return
    const rail = document.createElement('div')
    rail.className = 'work-tab-list'
    rail.setAttribute('aria-label', '已固定的工作区')
    const labels = this.tabs.map((hash) => this.label(hash))
    for (const [i, hash] of this.tabs.entries()) {
      const item = document.createElement('div')
      item.className = 'work-tab'
      const a = document.createElement('a')
      a.href = hash
      const label = labels[i]
      const duplicate = labels.indexOf(label) !== labels.lastIndexOf(label)
      a.textContent = duplicate
        ? label + ' ' + labels.slice(0, i + 1).filter((name) => name === label).length
        : label
      a.title = a.textContent
      if (hash === this.current) a.setAttribute('aria-current', 'page')
      const close = document.createElement('button')
      close.type = 'button'
      close.textContent = '×'
      close.setAttribute('aria-label', '取消固定' + a.textContent)
      close.onclick = () => {
        this.tabs = this.tabs.filter((x) => x !== hash)
        this.states.delete(hash)
        this.save()
        this.draw(i)
      }
      item.append(a, close)
      rail.append(item)
    }
    const pin = document.createElement('button')
    pin.type = 'button'
    pin.className = 'btn secondary'
    pin.id = 'work-tab-pin'
    pin.disabled = this.tabs.includes(this.current)
    pin.textContent = pin.disabled ? '已固定' : '＋ 固定'
    pin.setAttribute('aria-label', pin.disabled ? '当前页已固定' : '固定当前页')
    pin.onclick = () => this.pin()
    const assist = document.createElement('button')
    assist.type = 'button'
    assist.className = 'btn secondary'
    assist.id = 'context-assistant-open'
    assist.textContent = 'AI 助手'
    assist.onclick = () => ContextAssistant.open()
    this.root.replaceChildren(rail, pin, assist)
    const anchor = Number.isInteger(focus)
      ? rail.children[Math.min(focus, rail.children.length - 1)]?.querySelector('a')
      : rail.querySelector('[aria-current="page"]')
    const entry = anchor?.parentElement
    if (entry && rail.scrollWidth > rail.clientWidth)
      rail.scrollLeft = Math.max(0, entry.offsetLeft - rail.firstElementChild.offsetLeft)
    if (Number.isInteger(focus)) (anchor || pin).focus({ preventScroll: true })
  },
  before(next) {
    if (!this.root || !this.valid(next) || next === this.current) return
    this.serial++
    if (this.tabs.includes(this.current)) {
      const state = { scroll: Math.max(0, window.scrollY) }
      if (this.current === '#studio' && document.querySelector('#tier-form')) {
        try {
          state.config = DifficultyEngine.clone(TierStudio.read())
          state.preset = TierStudio.activePresetId
        } catch {}
      }
      if (this.current === '#saved' && document.querySelector('#flow-archive-query'))
        state.archive = {
          school: document.querySelector('#flow-archive-school').value,
          kind: document.querySelector('#flow-archive-kind').value,
          query: document.querySelector('#flow-archive-query').value,
        }
      if (
        this.current.startsWith('#packet/') &&
        typeof ExamWorkspace !== 'undefined' &&
        ExamWorkspace.active() &&
        Hub.packet?.schema === 2 &&
        PublicApp.session.authenticated
      ) {
        state.question = ExamWorkspace.index
        state.mode = ExamWorkspace.mode
        state.positions = [...ExamWorkspace.positions]
        if (StudyFlow.hasUnsavedWritten()) StudyFlow.saveDraft()
      }
      this.states.set(this.current, state)
    }
    ContextAssistant.invalidate()
    this.current = next
    const state = this.states.get(next)
    if (state?.config && next === '#studio' && !TierStudio.explicit) {
      TierStudio.config = DifficultyEngine.clone(state.config)
      TierStudio.activePresetId = state.preset
      Hub.school = state.config.schoolId
    }
    this.draw()
  },
  after() {
    if (!this.root) return
    const key = this.current,
      state = this.states.get(key),
      serial = ++this.serial
    if (!state) return
    let frames = 0
    const restore = () => {
      if (serial !== this.serial || this.current !== key) return
      const screen = document.getElementById('screen')
      if (!screen) return
      const loading = screen.querySelector('.loading,.loading-state')
      if (loading && frames++ < 120) {
        requestAnimationFrame(restore)
        return
      }
      if (state.archive && key === '#saved' && screen.querySelector('#flow-archive-query')) {
        const a = state.archive
        for (const [id, v] of [
          ['school', a.school],
          ['kind', a.kind],
          ['query', a.query],
        ]) {
          const field = document.getElementById('flow-archive-' + id)
          if (field) field.value = v
        }
        void StudyFlow.loadArchive(true)
      }
      if (
        Number.isInteger(state.question) &&
        key.startsWith('#packet/') &&
        ExamWorkspace.active() &&
        Hub.packet?.schema === 2
      ) {
        ExamWorkspace.index = Math.min(
          state.question,
          Math.max(0, ExamWorkspace.items(Hub.packet).length - 1),
        )
        ExamWorkspace.mode = state.mode
        ExamWorkspace.positions = new Map(state.positions || [])
        ExamWorkspace.apply()
      }
      window.scrollTo({ top: state.scroll, behavior: 'instant' })
    }
    requestAnimationFrame(restore)
  },
}
const ContextAssistant = {
  dialog: null,
  epoch: 0,
  busy: false,
  preview: null,
  hits: [],
  selection: [],
  lastOpen: null,
  node(tag, text) {
    const n = document.createElement(tag)
    if (text !== undefined) n.textContent = text
    return n
  },
  get(id) {
    return document.getElementById(id)
  },
  invalidate() {
    this.epoch++
    this.preview = null
    this.hits = []
    this.selection = []
    if (this.dialog?.open) this.dialog.close()
    if (this.dialog) {
      this.get('ca-hits').replaceChildren()
      this.get('ca-preview').replaceChildren()
      this.get('ca-results').replaceChildren()
      this.get('ca-question').value = ''
      this.get('ca-terms').value = ''
      this.get('ca-excerpt').value = ''
      this.get('ca-source-mode').value = 'notes'
      this.get('ca-note-panel').hidden = false
      this.get('ca-excerpt-panel').hidden = true
      this.get('ca-status').textContent = ''
    }
  },
  init() {
    if (this.dialog) return
    this.dialog = this.get('context-assistant')
    if (!this.dialog) return
    this.get('ca-close').onclick = () => this.dialog.close()
    this.dialog.addEventListener('close', () => {
      this.invalidate()
      this.lastOpen?.focus()
    })
    this.get('ca-search').onsubmit = (e) => {
      e.preventDefault()
      void this.search()
    }
    this.get('ca-prepare').onclick = () => void this.prepare()
    this.get('ca-question').addEventListener('input', () => this.clearPreview())
    this.get('ca-task').addEventListener('change', () => this.clearPreview())
    this.get('ca-excerpt').addEventListener('input', () => this.clearPreview())
    this.get('ca-source-mode').addEventListener('change', () => this.switchSource())
  },
  switchSource() {
    const excerpt = this.get('ca-source-mode').value === 'excerpt'
    this.get('ca-note-panel').hidden = excerpt
    this.get('ca-excerpt-panel').hidden = !excerpt
    this.clearPreview()
  },
  open() {
    const selection = window.getSelection(),
      screen = document.getElementById('screen')
    const selected =
      selection?.rangeCount && screen?.contains(selection.anchorNode) && screen.contains(selection.focusNode)
        ? selection.toString().trim()
        : ''
    this.init()
    if (!this.dialog) return
    this.lastOpen = document.activeElement
    this.get('ca-context').textContent = '当前位置：' + WorkTabs.label(WorkTabs.current)
    const practice = document.querySelector('.flow-mixed-paper,.hub-written-toolbar')
    this.get('ca-practice').hidden = !practice
    this.get('ca-auth').hidden = !!PublicApp.session.authenticated
    this.get('ca-form').hidden = !PublicApp.session.authenticated
    this.dialog.showModal()
    if (selected && PublicApp.session.authenticated) {
      this.get('ca-source-mode').value = 'excerpt'
      this.get('ca-excerpt').value = selected.slice(0, 4500)
      this.switchSource()
      this.get('ca-status').textContent =
        selected.length > 4500 ? '已截取前4500字，请核对。尚未发送。' : '已填入选段，请核对。尚未发送。'
    }
  },
  clearPreview() {
    this.epoch++
    this.preview = null
    this.get('ca-preview').replaceChildren()
    this.get('ca-results').replaceChildren()
  },
  async request(body) {
    const r = await StudySession.request('/api/literature/research-ai', {
      method: 'POST',
      credentials: 'same-origin',
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    const data = await r.json()
    if (!r.ok) throw Error(data.error || '研究请求未完成。')
    return data
  },
  async op(fn, render) {
    if (this.busy) return
    const token = this.epoch,
      owner = PublicApp.session.userId
    this.busy = true
    const status = this.get('ca-status')
    status.textContent = '处理中…'
    for (const b of this.dialog.querySelectorAll('[data-ca-request]')) b.disabled = true
    try {
      const data = await fn()
      if (token !== this.epoch || !this.dialog.open || owner !== PublicApp.session.userId) return
      render(data)
    } catch (e) {
      if (token === this.epoch && this.dialog.open)
        status.textContent = e.message + ' 请核对用量记录；不会自动重试。'
    } finally {
      this.busy = false
      for (const b of this.dialog.querySelectorAll('[data-ca-request]')) b.disabled = false
    }
  },
  async search() {
    if (this.busy) return
    this.clearPreview()
    this.selection = []
    this.get('ca-hits').replaceChildren()
    const terms = this.get('ca-terms')
      .value.split(/[\n，,]/)
      .map((x) => x.trim())
      .filter(Boolean)
    if (!terms.length || terms.length > 8 || terms.some((x) => x.length > 100)) {
      this.get('ca-status').textContent = '请输入1–8个关键词，每个不超过100字。'
      return
    }
    await this.op(
      () => this.request({ action: 'search', scope: 'private', terms }),
      (data) => {
        this.hits = data.hits
        const box = this.get('ca-hits')
        for (const hit of this.hits) {
          const label = this.node('label'),
            check = this.node('input')
          check.type = 'checkbox'
          check.onchange = () => {
            if (check.checked && this.selection.length >= 4) {
              check.checked = false
              return
            }
            this.selection = this.selection.filter((x) => x.id !== hit.id)
            if (check.checked) this.selection.push({ kind: 'private', id: hit.id, version: hit.version })
            this.clearPreview()
          }
          label.append(check, this.node('strong', hit.title), this.node('small', hit.excerpt))
          box.append(label)
        }
        this.get('ca-status').textContent =
          '本地检索 ' + this.hits.length + ' 项，未调用模型。请选择1–4份资料。'
      },
    )
  },
  async prepare() {
    if (this.busy) return
    this.clearPreview()
    const question = this.get('ca-question').value.trim(),
      task = this.get('ca-task').value
    const excerptMode = this.get('ca-source-mode').value === 'excerpt',
      excerpt = this.get('ca-excerpt').value.trim()
    if (!question || (excerptMode ? !excerpt : !this.selection.length)) {
      this.get('ca-status').textContent = '请填写研究问题，并选择笔记或输入要分析的选段。'
      return
    }
    const body = {
      scope: 'private',
      task,
      question,
      language: '中文',
      ...(excerptMode
        ? { excerpt }
        : { sources: this.selection.map((x) => ({ ...x })), nonce: crypto.randomUUID() }),
    }
    await this.op(
      () => this.request({ action: excerptMode ? 'excerpt-preview' : 'preview', ...body }),
      (data) => {
        this.preview = { body, data, excerptMode }
        const box = this.get('ca-preview')
        box.append(
          this.node('h3', '实际发送内容'),
          this.node('p', '模型：' + data.destination.host + ' · ' + data.destination.model),
          this.node('p', '问题：' + data.question + ' · 输出：' + data.language),
        )
        for (const s of data.sources) {
          box.append(
            this.node('strong', s.key + ' · ' + s.title + (s.truncated ? '（截断）' : '')),
            this.node('pre', s.text),
          )
        }
        const button = this.node('button', '确认发送以上内容并分析（可能计费）')
        button.type = 'button'
        button.className = 'btn primary'
        button.dataset.caRequest = ''
        button.onclick = () => void this.analyze()
        box.append(button)
        this.get('ca-status').textContent = '预览未调用模型，确认后使用现有研究助手额度。'
      },
    )
  },
  async analyze() {
    if (this.busy || !this.preview) return
    const { body, data, excerptMode } = this.preview
    this.preview = null
    this.get('ca-preview').replaceChildren(this.node('p', '本次确认已使用；不会自动重复发送。'))
    await this.op(
      () =>
        this.request({
          action: excerptMode ? 'excerpt-analyze' : 'analyze',
          ...body,
          ...(excerptMode ? { nonce: data.nonce } : {}),
          fingerprint: data.fingerprint,
          confirm: true,
        }),
      (d) => {
        const box = this.get('ca-results')
        box.replaceChildren(this.node('h3', 'AI 研究草稿（待核验）'), this.node('p', d.model))
        for (const f of d.result.findings) {
          box.append(this.node('strong', f.statement))
          for (const e of f.evidence) box.append(this.node('p', e.source + '：' + e.quote))
        }
        box.append(this.node('h3', '限制'))
        for (const s of d.result.limitations) box.append(this.node('p', s))
        box.append(this.node('h3', '后续问题'))
        for (const s of d.result.questions) box.append(this.node('p', s))
        this.get('ca-status').textContent = '分析已返回，仅当前窗口显示，需人工核验。'
      },
    )
  },
}
