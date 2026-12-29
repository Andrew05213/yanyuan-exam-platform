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
    const tools = document.querySelector('.exam-mode-tools')
    if (!tools) return
    this.cardOpen = false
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
        this.cardOpen = !this.cardOpen
        this.updateCard()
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
    tools.addEventListener('input', (e) => {
      if (e.target.type !== 'range') return
      paper.style.setProperty('--exam-material-width', e.target.value + '%')
      this.ratio = e.target.value
    })
    if (this.ratio) {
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
    this.updateCard()
  },
  updateCard() {
    if (!this.active()) return
    const all = this.items(Hub.packet)
    const current = all[this.index]
    const list = this.visibleItems(Hub.packet, StudyFlow.mixedResult, this.wrongOnly)
    const answered = all.filter((q) => String(Hub.answers[q.id] ?? '').trim()).length
    StudyHome.show(this.tools, StudyExams.ExamControls, {
      mode: this.mode, mobile: this.isMobile(), focusMode: this.focusMode, ratio: this.ratio,
      hasMaterial: !!this.paper.querySelector('.exam-active-section > .reading'),
      materialOpen: this.materialOpen, cardOpen: this.cardOpen,
      current: current?.id, visible: list.map((q) => q.id),
      answered, total: all.length, answers: Hub.answers, flags: WrittenAttempt.current().flags,
      canMark: !Hub.review && !Hub.writtenMeta,
      canFilter: !this.legacy && !!Hub.review && !!StudyFlow.mixedResult,
      canRedo: !!Hub.review, wrongOnly: this.wrongOnly,
    })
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
