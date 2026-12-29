'use strict'
// Both current work and read-only history share the versioned bank renderer.
// A history visit has its own cursor and filter; it never edits a draft.
const FixedWorkspace = (() => {
  let receipt = null,
    reviewState = null,
    material = true
  const current = () => (receipt ? reviewState : getState(currentPaper.id))
  const missing = (q, s) => s.answers[q.id] !== q.answer
  const shown = (q, s) => !wrongOnly || missing(q, s)
  const flagged = (s, id) => s.flags?.includes(String(id)) || false
  function list(paper = currentPaper) {
    return paper.sections.flatMap((sec) => sec.blocks.flatMap((b) => b.questions.map((q) => ({ q, sec, b }))))
  }
  function select(state) {
    const rows = list().filter(({ q }) => shown(q, state))
    return rows.find(({ q }) => String(q.id) === state.cursor) || rows[0]
  }
  function position(id) {
    const state = current()
    state.cursor = String(id)
    if (!receipt) persist()
  }
  function open(paperId, question, record = null) {
    const paper = allPapers().find((p) => p.id === paperId)
    if (!paper || (question && !allQuestions(paper).some((q) => String(q.id) === question))) return false
    receipt = record
    reviewState = record
      ? { answers: record.answers, elapsed: record.elapsed, submitted: record, view: 'one' }
      : null
    material = window.innerWidth > 900
    currentPaper = paper
    currentView = 'paper'
    const state = current()
    showAnswers = !!record || !!state.submitted
    wrongOnly = false
    if (question) {
      state.view = 'one'
      position(question)
    }
    document.querySelectorAll('[data-view]').forEach((el) => {
      el.classList.toggle('active', el.dataset.view === 'library')
      if (el.dataset.view === 'library') el.setAttribute('aria-current', 'page')
      else el.removeAttribute('aria-current')
    })
    setBreadcrumb('library', record ? '历史复盘' : paper.title)
    render()
    if (question) focusQuestion()
    else window.scrollTo({ top: 0, behavior: 'instant' })
    return true
  }
  function showReceipt(id, question) {
    const record = practice.attempts.find((r) => r.attemptId === id)
    return !!record && open(record.paperId, question, record)
  }
  function openOld(index) {
    const record = practice.attempts[index]
    if (!record || !StudySession.current()) return
    if (!record.attemptId) {
      // Assign a link to this specific legacy row only when opened.
      record.attemptId = Hub.id('fixed')
      if (!persist()) toast('本页可复盘，编号未存到设备。请先导出记录。')
    }
    navigate('fixed-review/' + record.attemptId)
  }
  function leave() {
    document.getElementById('fixed-confirm')?.close('cancel')
    if (document.getElementById('confirm-dialog')?.open)
      document.getElementById('confirm-dialog').close('cancel')
    receipt = null
    reviewState = null
  }
  function render(edit = false) {
    const p = currentPaper,
      s = current()
    const active = select(s)
    if (active) s.cursor = String(active.q.id)
    const previous = document.getElementById('fixed-material')
    const offset = previous?.scrollTop || 0
    const screen = $('#screen')
    screen.dataset.workspaceView = 'paper'
    // A new visit/reset gets fresh native radio controls. Editing the open
    // paper preserves keyboard focus, disclosure state and passage scroll.
    if (!edit) {
      StudyHome.clear(screen)
      screen.replaceChildren()
    }
    StudyHome.show(screen, StudyExams.FixedPaper, {
      paper: p,
      state: { ...s, answers: { ...s.answers } },
      receipt: receipt && {
        date: new Date(receipt.date).toLocaleString('zh-CN', { hour12: false }),
        elapsed: formatDuration(receipt.elapsed),
      },
      showAnswers, wrongOnly, material,
    })
    const passage = document.getElementById('fixed-material')
    if (passage && previous?.dataset.passage === passage.dataset.passage) passage.scrollTop = offset
    else if (passage) passage.scrollTop = 0
    if (!receipt) updateLive()
    QualityUI.decorate()
  }

  function focusQuestion(center = true) {
    const node = document.getElementById('q-' + currentPaper.id + '-' + current().cursor)
    const stem = node?.querySelector('.question-stem')
    stem?.focus({ preventScroll: true })
    if (!node) return
    const target = current().view !== 'all' ? document.querySelector('.fixed-section') : node
    const bounds = target.getBoundingClientRect()
    if (center || bounds.top < 80 || bounds.top > window.innerHeight - 200)
      target.scrollIntoView({ behavior: 'instant', block: 'start' })
  }
  function jump(id) {
    const found = list().find(({ q }) => String(q.id) === String(id))
    if (!found) return
    if (!shown(found.q, current())) wrongOnly = false
    position(id)
    if (window.innerWidth <= 900) material = false
    if (location.hash.includes('/q/'))
      history.replaceState(null, '', location.hash.split('/q/')[0] + '/q/' + id)
    render()
    focusQuestion()
  }
  function step(action) {
    const s = current()
    const visible = list().filter(({ q }) => shown(q, s))
    const i = visible.findIndex(({ q }) => String(q.id) === s.cursor)
    if (action === 'next' || action === 'back') {
      const target = visible[i + (action === 'next' ? 1 : -1)]
      if (target) jump(target.q.id)
      return
    }
    const items = list()
    const first = items.findIndex(({ q }) => String(q.id) === s.cursor)
    for (let k = 1; k <= items.length; k++) {
      const id = items[(first + k) % items.length].q.id
      if (action === 'unanswered' ? !s.answers[id] : flagged(s, id)) {
        jump(id)
        return
      }
    }
    toast(action === 'unanswered' ? '所有题目都已作答。' : '还没有标记的题目。')
  }
  function requestSubmit(trigger) {
    if (receipt || !currentPaper || document.getElementById('fixed-confirm') || !StudySession.current())
      return
    const p = currentPaper,
      s = current()
    if (s.submitted || !Object.keys(s.answers).length) {
      submit()
      document.querySelector('.fixed-result')?.focus()
      return
    }
    const remaining = p.count - Object.keys(s.answers).length
    const dialog = document.createElement('dialog')
    dialog.id = 'fixed-confirm'
    dialog.setAttribute('aria-labelledby', 'fixed-prompt')
    StudyHome.show(dialog, StudyExams.FixedSubmission, {
      total: p.count,
      remaining,
      flags: s.flags?.length || 0,
    })
    const token = Hub.routeToken
    dialog.addEventListener(
      'close',
      () => {
        const accepted = dialog.returnValue === 'confirm'
        StudyHome.clear(dialog)
        dialog.remove()
        if (!StudySession.current() || p !== currentPaper || token !== Hub.routeToken || s !== current())
          return
        if (!accepted) {
          trigger.focus({ preventScroll: true })
          return
        }
        submit()
        document.querySelector('.fixed-result')?.focus({ preventScroll: true })
      },
      { once: true },
    )
    document.body.append(dialog)
    dialog.showModal()
    dialog.querySelector('[value="cancel"]')?.focus()
  }
  function changed() {
    if (currentPaper && !receipt) render(true)
  }
  function action(task, button) {
    if (!currentPaper || !StudySession.current()) return
    const s = current()
    if (['back', 'next', 'flagged', 'unanswered'].includes(task)) return step(task)
    if (task === 'jump') return jump(button.dataset.jump)
    if (task === 'submit') return requestSubmit(button)
    if (task === 'one' || task === 'all') {
      s.view = task
      if (!receipt) persist()
    } else if (task === 'material') material = !material
    else if (task === 'flag' && !receipt) {
      const id = button.dataset.id
      s.flags = flagged(s, id) ? s.flags.filter((x) => x !== id) : [...(s.flags || []), id]
      position(id)
    } else if (task === 'clear') wrongOnly = false
    else if (task === 'answers') {
      showAnswers = !showAnswers
      if (!showAnswers) wrongOnly = false
    } else return
    render()
    if (task === 'clear') focusQuestion()
    else if (task === 'flag')
      document.querySelector('[data-fixed="flag"][data-id="' + s.cursor + '"]')?.focus()
    else if (task === 'answers') document.querySelector('[data-action="answers"]')?.focus()
    else document.querySelector('[data-fixed="' + task + '"]')?.focus()
  }
  function records(limit = 40) {
    const warning = practiceStore?.warning
    const total = practice.attempts.length
    const rows = practice.attempts.slice(-limit).reverse().map((r) => {
      const { id, title, version, count } = allPapers().find((paper) => paper.id === r.paperId)
      return {
        attemptId: r.attemptId, score: r.score, answered: r.answered, correct: r.correct,
        paper: { id, title, version, count },
        date: new Date(r.date).toLocaleString('zh-CN', { hour12: false }),
        elapsed: formatDuration(r.elapsed),
      }
    })
    StudyHome.show($('#screen'), StudyExams.FixedRecords, {
      rows, total, limit, storageNote: bank.storageNote,
      warning: storageAvailable ? '' : warning || '当前浏览器未能正常读取或保存记录，请及时导出备份。',
      raw: !!warning && practiceStore.raw !== null,
    })
    if (limit > 40) {
      const node = document
        .querySelectorAll('.record-row')
        [limit - 40]?.querySelector('.fixed-record-links .btn')
      node?.focus()
    }
  }
  return { open, showReceipt, openOld, leave, render, records, action, changed, readonly: () => !!receipt }
})()
