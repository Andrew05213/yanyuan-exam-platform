'use strict'
// Presentation only. Keep the original question inputs, scoring and owner-scoped draft store.
const ExamWorkspace = {
  packetId: null,
  mode: null,
  index: 0,
  wrongOnly: false,
  materialOpen: true,
  focusMode: false,
  routeHash: null,
  paper: null,
  positions: new Map(),
  draftState: '',
  items(packet) {
    return packet.blocks.flatMap((block, section) =>
      block.questions.map((q) => ({ id: String(q.id), section })),
    )
  },
  visibleItems(packet, result, wrong) {
    const items = this.items(packet)
    if (!wrong || !result) return items
    const ids = new Set(
      result.details.filter((d) => ['待订正', '未答'].includes(d.status)).map((d) => String(d.id)),
    )
    return items.filter((q) => ids.has(q.id))
  },
  isMobile() {
    return window.matchMedia('(max-width: 900px)').matches
  },
  active() {
    return !!(this.paper?.isConnected && Hub.packet?.id === this.packetId)
  },
  attach() {
    const paper = document.querySelector('.flow-mixed-paper'),
      packet = Hub.packet
    if (!paper || packet?.kind !== 'written') return
    this.legacy = paper.hasAttribute('data-legacy-written')
    const changedPacket = this.packetId !== packet.id
    if (changedPacket) {
      this.packetId = packet.id
      this.index = 0
      this.wrongOnly = false
      this.materialOpen = true
      this.focusMode = false
      this.mode = null
      this.positions.clear()
      this.draftState = ''
    }
    this.paper = paper
    this.routeHash = location.hash
    this.mode = this.mode || (this.isMobile() ? 'single' : 'split')
    if (!Hub.review) {
      this.wrongOnly = false
      if (changedPacket && PublicApp.session.authenticated) {
        try {
          const position = this.items(packet).findIndex(
            (q) => q.id === WrittenAttempt.current(packet).position,
          )
          if (position >= 0) this.index = position
        } catch {}
      }
    }
    const reviewPosition =
      Hub.review && location.hash.match(/^#attempt\/[A-Za-z0-9_-]{1,100}\/q\/(\d+)$/)?.[1]
    if (reviewPosition) {
      const target = this.items(packet).findIndex((q) => q.id === reviewPosition)
      if (target >= 0) {
        this.wrongOnly = false
        this.index = target
      }
    }
    const tools = document.createElement('section')
    tools.className = 'exam-mode-tools no-print'
    tools.setAttribute('aria-label', '答题视图')
    tools.innerHTML =
      '<div class="exam-mode-row"><button type="button" data-exam-mode="all" class="btn secondary">整卷</button><button type="button" data-exam-mode="single" class="btn secondary">单题</button><button type="button" data-exam-mode="split" class="btn secondary">材料分屏</button><button type="button" data-exam-action="focus" class="btn secondary" aria-pressed="false">专注模式</button><button type="button" data-exam-action="material" class="btn secondary" aria-expanded="true">收起材料</button><label class="exam-ratio">材料宽度 <input type="range" min="30" max="65" value="46" aria-label="材料栏宽度"></label></div><div class="exam-mode-row exam-pagination"><button type="button" class="btn secondary" data-exam-action="prev">上一题</button><span id="exam-position" role="status"></span><button type="button" class="btn secondary" data-exam-action="next">下一题</button><button type="button" class="btn secondary" data-exam-action="flag" aria-pressed="false">标记本题</button><button type="button" class="btn secondary" data-exam-action="find-flag">找标记</button><button type="button" class="btn secondary" data-exam-action="unanswered">找未答</button><button type="button" class="btn secondary" data-exam-action="card" aria-expanded="false">答题卡</button><button type="button" class="btn secondary" data-exam-action="wrong" hidden>只看错题</button><button type="button" class="btn secondary" data-exam-action="redo" hidden>重新练习（另存）</button></div><div class="exam-progress"><progress id="exam-answered" aria-label="已答题目"></progress><span id="exam-answered-count"></span></div><div id="exam-card" class="exam-answer-card" hidden></div><p id="exam-draft-state" role="status"></p><p id="exam-empty" hidden>没有需要订正或未答的客观题。</p>'
    paper.before(tools)
    this.tools = tools
    tools.addEventListener('click', (e) => {
      const b = e.target.closest('button')
      if (!b) return
      if (b.dataset.examMode) {
        this.remember()
        this.mode = b.dataset.examMode
        this.apply()
        return
      }
      const action = b.dataset.examAction
      if (action === 'flag') this.flag()
      if (action === 'find-flag' || action === 'unanswered') this.findNext(action === 'find-flag')
      if (action === 'prev') this.step(-1)
      if (action === 'next') this.step(1)
      if (action === 'card') {
        const card = tools.querySelector('#exam-card')
        card.hidden = !card.hidden
        b.setAttribute('aria-expanded', String(!card.hidden))
      }
      if (action === 'material') {
        this.remember()
        this.materialOpen = !this.materialOpen
        this.apply()
      }
      if (action === 'focus') {
        this.toggleFocus()
      }
      if (action === 'wrong') {
        this.wrongOnly = !this.wrongOnly
        this.index = 0
        this.apply()
      }
      if (action === 'redo') this.redo()
      if (b.dataset.examJump) {
        this.remember()
        this.index = this.items(Hub.packet).findIndex((q) => q.id === b.dataset.examJump)
        if (this.index >= 0) {
          this.apply()
          this.jumpFocus()
          this.savePosition()
        }
      }
    })
    tools.querySelector('input[type=range]').addEventListener('input', (e) => {
      paper.style.setProperty('--exam-material-width', e.target.value + '%')
      this.ratio = e.target.value
    })
    if (this.ratio) {
      tools.querySelector('input[type=range]').value = this.ratio
      paper.style.setProperty('--exam-material-width', this.ratio + '%')
    }
    if (!this.bound) {
      this.bound = true
      document.addEventListener('fullscreenchange', () => {
        if (!document.fullscreenElement && this.nativeFocus) this.endFocus()
      })
      window.addEventListener('hashchange', () => {
        if (!this.active()) this.endFocus()
      })
      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && this.focusMode) this.endFocus()
      })
      document.addEventListener('keydown', (e) => {
        if (
          !this.active() ||
          !e.altKey ||
          e.ctrlKey ||
          e.metaKey ||
          e.shiftKey ||
          !['ArrowLeft', 'ArrowRight'].includes(e.key) ||
          e.target.closest('input,textarea,select,[contenteditable]')
        )
          return
        e.preventDefault()
        this.step(e.key === 'ArrowLeft' ? -1 : 1)
      })
      window.addEventListener('pagehide', () => {
        if (this.active() && StudyFlow.hasUnsavedWritten()) {
          Hub.pauseTimer()
          StudyFlow.saveDraft()
        }
      })
    }
    this.apply()
    ExamSync.attach(tools, packet)
    if (reviewPosition)
      requestAnimationFrame(() => {
        if (this.paper === paper && this.active())
          paper.querySelector('.exam-active-question')?.scrollIntoView({ block: 'start' })
      })
  },
  async toggleFocus() {
    if (this.focusMode) {
      this.endFocus()
      return
    }
    const screen = this.paper.closest('#screen')
    this.focusMode = true
    this.apply()
    try {
      await screen.requestFullscreen()
      this.nativeFocus = document.fullscreenElement === screen
      if (!this.active() || !this.focusMode) this.endFocus()
    } catch {
      /* The expanded page view also works in browsers without fullscreen. */
    }
  },
  endFocus() {
    this.focusMode = false
    this.nativeFocus = false
    if (document.fullscreenElement?.id === 'screen') document.exitFullscreen().catch(() => {})
    if (this.active()) this.apply()
  },
  remember() {
    if (!this.active()) return
    const reading = this.paper.querySelector('.flow-paper-section.exam-active-section > .reading')
    if (reading) this.positions.set(this.items(Hub.packet)[this.index]?.section, reading.scrollTop)
  },
  flag() {
    if (!this.active() || Hub.review || Hub.writtenMeta) return
    const q = this.items(Hub.packet)[this.index]
    if (!q) return
    const flags = WrittenAttempt.current().flags
    if (flags.has(q.id)) flags.delete(q.id)
    else flags.add(q.id)
    this.updateCard()
    StudyFlow.saveDraft()
  },
  findNext(flagged) {
    const all = this.items(Hub.packet)
    const flags = WrittenAttempt.current().flags
    for (let step = 1; step <= all.length; step++) {
      const next = (this.index + step) % all.length
      const id = all[next].id
      if (flagged ? !flags.has(id) : String(Hub.answers[id] || '').trim()) continue
      this.remember()
      this.index = next
      this.wrongOnly = false
      this.apply()
      this.jumpFocus()
      this.savePosition()
      return
    }
    toast(flagged ? '还没有标记的题目。' : '所有题目都已作答。')
  },
  jumpFocus() {
    const q = this.paper.querySelector('.exam-active-question')
    if (!q) return
    const focus = q.querySelector('.question-stem') || q
    focus.tabIndex = -1
    focus.focus({ preventScroll: true })
    focus.scrollIntoView({ block: 'nearest' })
  },
  step(delta) {
    const list = this.visibleItems(Hub.packet, StudyFlow.mixedResult, this.wrongOnly),
      all = this.items(Hub.packet)
    const current = all[this.index],
      pos = list.findIndex((q) => q.id === current?.id),
      next = list[Math.min(list.length - 1, Math.max(0, pos + delta))]
    if (!next) return
    this.remember()
    this.index = all.findIndex((q) => q.id === next.id)
    this.apply()
    this.jumpFocus()
    this.savePosition()
  },
  savePosition() {
    if (!Hub.review && !Hub.writtenMeta) StudyFlow.saveDraft()
  },
  openCorrection(id) {
    const target = this.items(Hub.packet).findIndex((q) => q.id === String(id))
    if (target < 0 || !this.active()) return
    this.index = target
    this.apply()
    const button = this.paper.querySelector('.exam-active-question [data-flow=retry-question]')
    if (button) {
      button.scrollIntoView({ block: 'nearest' })
      button.focus()
      button.click()
    }
  },
  apply() {
    if (!this.active()) return
    const p = Hub.packet,
      all = this.items(p),
      list = this.visibleItems(p, StudyFlow.mixedResult, this.wrongOnly),
      allowed = new Set(list.map((q) => q.id))
    if (!allowed.has(all[this.index]?.id) && list.length)
      this.index = all.findIndex((q) => q.id === list[0].id)
    const current = all[this.index],
      single = this.mode !== 'all',
      paper = this.paper
    paper.dataset.examView = this.mode
    paper.classList.toggle('exam-focus', this.focusMode)
    paper.classList.toggle('exam-material-closed', !this.materialOpen)
    const sections = [...paper.querySelectorAll('.flow-paper-section')]
    let offset = 0
    for (const [i, section] of sections.entries()) {
      const questions = [...section.querySelectorAll('.flow-mixed-question')]
      const sectionItems = all.slice(offset, offset + questions.length)
      offset += questions.length
      const active = !!current && current.section === i
      section.classList.toggle('exam-active-section', active)
      section.classList.toggle(
        'exam-filter-hidden',
        !sectionItems.some((q) => allowed.has(q.id)) || (single && !active),
      )
      section.classList.toggle('exam-has-material', !!section.querySelector(':scope > .reading'))
      for (const [j, q] of questions.entries()) {
        const item = sectionItems[j]
        q.classList.toggle('exam-active-question', item?.id === current?.id)
        q.classList.toggle(
          'exam-filter-hidden',
          !allowed.has(item?.id) || (single && item?.id !== current?.id),
        )
        q.dataset.examQid = item?.id || ''
        for (const input of q.querySelectorAll('[data-flow-answer],[data-flow-multi]'))
          input.disabled = !!Hub.review
      }
    }
    const reading = paper.querySelector('.exam-active-section > .reading')
    if (reading && this.positions.has(current?.section))
      reading.scrollTop = this.positions.get(current.section)
    const t = this.tools
    for (const b of t.querySelectorAll('[data-exam-mode]')) {
      b.setAttribute('aria-pressed', String(b.dataset.examMode === this.mode))
      b.hidden = b.dataset.examMode === 'split' && this.isMobile()
    }
    t.querySelector('[data-exam-action=focus]').setAttribute('aria-pressed', String(this.focusMode))
    const material = t.querySelector('[data-exam-action=material]')
    material.hidden = !single || !reading
    material.setAttribute('aria-expanded', String(this.materialOpen))
    material.textContent = this.materialOpen ? '收起材料' : '查看材料'
    t.querySelector('[data-exam-action=focus]').textContent = this.focusMode ? '退出专注' : '专注模式'
    const wrong = t.querySelector('[data-exam-action=wrong]')
    wrong.hidden = this.legacy || !Hub.review || !StudyFlow.mixedResult
    wrong.textContent = this.wrongOnly ? '查看全部题' : '只看错题'
    wrong.setAttribute('aria-pressed', String(this.wrongOnly))
    t.querySelector('[data-exam-action=redo]').hidden = !Hub.review
    t.querySelector('#exam-empty').hidden = !!list.length
    const pos = list.findIndex((q) => q.id === current?.id)
    t.querySelector('#exam-position').textContent = list.length
      ? '第 ' + (pos + 1) + ' / ' + list.length + ' 题（原题 ' + current.id + '）'
      : '0 题'
    t.querySelector('[data-exam-action=prev]').disabled = pos <= 0
    t.querySelector('[data-exam-action=next]').disabled = pos < 0 || pos >= list.length - 1
    this.updateCard()
  },
  updateCard() {
    if (!this.active()) return
    const all = this.items(Hub.packet),
      current = all[this.index],
      list = this.visibleItems(Hub.packet, StudyFlow.mixedResult, this.wrongOnly),
      card = this.tools.querySelector('#exam-card')
    const keep = document.activeElement?.dataset.examJump
    const answered = all.filter((q) => String(Hub.answers[q.id] ?? '').trim()).length
    const progress = this.tools.querySelector('#exam-answered')
    progress.max = Math.max(1, all.length)
    progress.value = answered
    this.tools.querySelector('#exam-answered-count').textContent = '已答 ' + answered + ' / ' + all.length
    const flags = WrittenAttempt.current().flags
    const flag = this.tools.querySelector('[data-exam-action=flag]')
    flag.hidden = Hub.review || !!Hub.writtenMeta
    flag.setAttribute('aria-pressed', String(flags.has(current?.id)))
    flag.textContent = flags.has(current?.id) ? '取消标记' : '标记本题'
    const nextFlag = this.tools.querySelector('[data-exam-action=find-flag]')
    nextFlag.textContent = '找标记（' + flags.size + '）'
    nextFlag.disabled = !flags.size
    this.tools.querySelector('[data-exam-action=unanswered]').disabled = answered === all.length
    const layout = list.map((q) => q.id).join(',')
    if (card.dataset.layout !== layout) {
      card.dataset.layout = layout
      card.replaceChildren(
        ...list.map((q) => {
          const b = document.createElement('button')
          b.type = 'button'
          b.className = 'exam-card-number'
          b.dataset.examJump = q.id
          b.textContent = q.id
          return b
        }),
      )
      if (keep)
        Array.from(card.children)
          .find((b) => b.dataset.examJump === keep)
          ?.focus()
    }
    for (const b of card.children) {
      const id = b.dataset.examJump
      const hasAnswer = !!String(Hub.answers[id] || '').trim()
      b.classList.toggle('answered', hasAnswer)
      b.classList.toggle('exam-flagged', flags.has(id))
      b.setAttribute(
        'aria-label',
        '第 ' + id + ' 题，' + (hasAnswer ? '已答' : '未答') + (flags.has(id) ? '，已标记' : ''),
      )
      if (current?.id === id) b.setAttribute('aria-current', 'true')
      else b.removeAttribute('aria-current')
    }
    WrittenAttempt.renderStatus(this.tools.querySelector('#exam-draft-state'))
  },
  draftSaved() {
    this.updateCard()
  },
  allowNavigation(hash, changed = false) {
    if (!this.active() || hash === this.routeHash || !StudyFlow.hasUnsavedWritten()) return true
    if (!confirm('本卷还有未提交或未保存的作答。确认离开？已保存的本机草稿可在本设备恢复。')) {
      if (changed && this.routeHash) history.replaceState(null, '', this.routeHash)
      return false
    }
    Hub.pauseTimer()
    StudyFlow.saveDraft()
    return true
  },
  redo() {
    if (!this.active() || Hub.busy || !Hub.review) return
    if (!confirm('开始新的独立练习？此前已保存的成绩保留；当前未保存的内容将清空。')) return
    Hub.pauseTimer()
    Hub.answers = {}
    Hub.review = false
    Hub.writtenMeta = null
    Hub.writtenReferenceSeen = false
    Hub.writtenTimer = null
    StudyFlow.manualScores = {}
    StudyFlow.aiGrades = {}
    StudyFlow.mixedResult = null
    StudyFlow.mixedSaveError = ''
    StudyFlow.writtenDirty = false
    WrittenAttempt.redo()
    this.index = 0
    this.wrongOnly = false
    this.positions.clear()
    this.draftState = ''
    Hub.renderPacket()
  },
}
