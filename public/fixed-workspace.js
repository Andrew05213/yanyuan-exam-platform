'use strict'
// Both current work and read-only history share the versioned bank renderer.
// A history visit has its own cursor and filter; it never edits a draft.
const FixedWorkspace = (() => {
  const e = (value) => escapeHTML(value)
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
  function reading(b, p) {
    if (!b.text) return ''
    const paragraphs = b.poem
      ? `<p class="poem">${escapeHTML(b.text)}</p>`
      : b.paragraphs
          .map(
            (para, i) =>
              `<p>${p.subject === '英语' && b.title.startsWith('Passage') ? `<span class="paragraph-no">${i + 1}</span> ` : ''}${para}</p>`,
          )
          .join('')
    return `<article class="reading ${p.subject === '英语' ? 'english-text' : ''}"><div class="reading-head"><h3>${b.title}</h3><div class="reading-source">${b.source || ''}${b.sourceUrl ? ' · <a href="' + escapeHTML(b.sourceUrl) + '" target="_blank" rel="noopener">原文出处</a>' : ''}</div></div><div class="reading-body">${paragraphs}</div>${b.note ? '<div class="reading-note">' + b.note + '</div>' : ''}</article>`
  }
  function questionHTML(q, p, sec) {
    const state = current(),
      selected = state.answers[q.id]
    if (wrongOnly && selected === q.answer) return ''
    const compact = p.subject === '数学' || sec.id === 'en-mc' || sec.id === 'en-cloze'
    return `<article id="q-${p.id}-${q.id}" class="question ${showAnswers ? 'review' : ''}"><div class="question-head"><span class="question-num">${q.id}</span><div tabindex="-1" class="question-stem ${p.subject === '英语' ? 'en' : ''}">${sec.id === 'en-cloze' ? 'Blank ' + q.id : q.stemHtml}</div><span class="question-points">${q.points} 分</span></div><div class="options ${compact ? 'compact' : ''}" role="radiogroup" aria-label="第 ${q.id} 题">${q.optionsHtml
      .map((o, i) => {
        const letter = 'ABCD'[i]
        return `<label class="option ${p.subject === '英语' ? 'en' : ''} ${showAnswers && letter === q.answer ? 'correct' : ''} ${showAnswers && selected === letter && letter !== q.answer ? 'wrong' : ''}"><input type="radio" name="${p.id}-${q.id}" data-question="${q.id}" ${receipt ? 'disabled' : ''} value="${letter}" ${selected === letter ? 'checked' : ''}><span class="option-letter">${letter}</span><span class="option-content">${o}</span></label>`
      })
      .join(
        '',
      )}</div>${showAnswers ? `<details class="analysis" ${selected !== q.answer ? 'open' : ''}><summary>正确答案 ${q.answer} · ${q.tag}</summary><p>${q.analysisHtml}</p></details>` : ''}</article>`
  }

  function downloads(p) {
    return p.studentPdf
      ? `<a href="${e(p.studentPdf)}" download>下载学生卷</a><a href="${e(p.answerPdf)}" download>下载答案解析</a>`
      : '<a href="sources/chinese-literary-reference.docx" download>下载参考卷（含答案）</a>'
  }
  function header(p, state) {
    const score = state.submitted
    return `<header class="fixed-head">
     <div><a href="${receipt ? '#records' : '#library'}">← ${receipt ? '本机记录' : '三科模拟卷'}</a><span>第 ${e(p.version)} 版 · ${p.count} 题 · ${p.duration} 分钟</span></div>
     <h1>${e(p.title)}</h1>
     ${receipt ? `<p>历史复盘 · ${e(new Date(receipt.date).toLocaleString('zh-CN', { hour12: false }))} · 用时 ${formatDuration(receipt.elapsed)} · 只读</p>` : ''}
     <details><summary>试卷说明和下载</summary><p>${e(p.intro)}</p><div>${downloads(p)}</div></details>
     ${p.archived ? `<p class="notice">${e(p.archiveNote || '这是旧版语文卷，现代文为 AI 生成。')} <a href="#paper/chinese-a-literary">打开文学素养提升版</a></p>` : ''}
     ${
       score
         ? `<div class="score-box fixed-result" tabindex="-1"><strong>${score.score} <small>/ 100 分</small></strong>
       <span>答对 ${score.correct} 题 · 错 ${score.answered - score.correct} 题 · 未答 ${p.count - score.answered} 题</span>
       ${!receipt ? '<a href="#records">查看本机历史 →</a>' : '<a href="#paper/' + e(p.id) + '">回到当前练习 →</a>'}</div>`
         : ''
     }
   </header>`
  }
  function navButton(q, state) {
    const answer = state.answers[q.id],
      flag = flagged(state, q.id)
    const verdict = showAnswers && answer ? (answer === q.answer ? 'good' : 'bad') : ''
    const hint = flag ? '已标记，' : ''
    return `<button type="button" class="q-nav ${answer ? 'answered' : ''} ${verdict}" data-jump="${q.id}" aria-label="跳到第 ${q.id} 题，${hint}${answer ? '已选 ' + answer : '未答'}${verdict === 'good' ? '，正确' : verdict === 'bad' ? '，错误' : ''}" ${flag ? 'data-flagged' : ''} ${String(q.id) === state.cursor ? 'aria-current="step"' : ''}>${q.id}</button>`
  }
  function tools(p, state) {
    const qs = allQuestions(p)
    return `<div class="fixed-tools">
    <div class="fixed-toolbar">
     <div class="fixed-mode">
      <button data-fixed="one" aria-pressed="${state.view !== 'all'}">逐题</button><button data-fixed="all" aria-pressed="${state.view === 'all'}">整卷</button>
     </div>
     <span id="progress-label">已答 ${Object.keys(state.answers).length}/${p.count}</span>
     ${receipt ? '' : `<div class="fixed-clock"><span id="timer" role="timer"></span><button class="btn secondary" data-action="timer" id="timer-button">开始计时</button></div>`}
     ${receipt ? '' : '<button class="btn primary" data-action="submit">提交并计分</button>'}
    </div>
    <div class="fixed-options">
     <details class="fixed-index"><summary>答题卡${state.flags?.length ? ' · ' + state.flags.length + ' 标记' : ''}</summary>
     <div class="fixed-list">${qs.map((q) => navButton(q, state)).join('')}</div>
     <p>有圆点的题号表示已标记。可直接跳到任一题。</p></details>
     ${!receipt ? '<button data-fixed="unanswered">找未答</button><button data-fixed="flagged">找标记</button>' : ''}
     <button data-action="answers">${showAnswers ? '隐藏解析' : '查看解析'}</button>
     ${showAnswers ? `<label><input id="wrong-only" type="checkbox" ${wrongOnly ? 'checked' : ''}> 只看错题与未答</label>` : ''}
    </div>
    ${receipt ? '' : `<p id="fixed-storage" role="status"></p>`}
   </div>`
  }
  function flag(s, id) {
    if (receipt) return ''
    return `<button class="fixed-flag" data-fixed="flag" data-id="${id}" aria-label="标记第 ${id} 题" aria-pressed="${flagged(s, id)}">${flagged(s, id) ? '取消标记' : '标记本题'}</button>`
  }
  function part(q, p, sec, s) {
    return `<div class="fixed-problem">${questionHTML(q, p, sec)}${flag(s, q.id)}</div>`
  }
  function single(p, state) {
    const selected = select(state)
    if (!selected) return ''
    const { q, sec, b } = selected
    const items = list().filter(({ q }) => shown(q, state))
    const idx = items.findIndex((item) => item.q.id === q.id)
    const hasText = !!b.text
    const copy = `<button class="fixed-material" data-fixed="material" aria-expanded="${material}" aria-controls="fixed-material">${material ? '收起材料' : '查看材料'}</button>`
    return `<section class="fixed-single">
    <div class="fixed-section"><h2>${sec.title}</h2>${hasText ? copy : ''}</div>
    ${sec.description ? `<p class="fixed-description">${sec.description}</p>` : ''}
    <div class="fixed-columns ${hasText && material ? 'fixed-split' : ''}">
      ${hasText ? `<div id="fixed-material" data-passage="${p.id}-${b.questions[0].id}" tabindex="0" role="region" aria-label="本题材料" ${material ? '' : 'hidden'}>${reading(b, p)}</div>` : ''}
      <div class="fixed-side">${part(q, p, sec, state)}
       <div class="fixed-switch">
        <button class="btn secondary" data-fixed="back" ${idx === 0 ? 'disabled' : ''}>上一题</button>
        <span>${idx + 1} / ${items.length}</span>
        ${idx === items.length - 1 ? (receipt ? '<a class="btn secondary" href="#records">返回记录</a>' : '<button class="btn primary" data-action="submit">提交并计分</button>') : '<button class="btn primary" data-fixed="next">下一题</button>'}
       </div>
      </div>
    </div>
   </section>`
  }
  function all(p, s) {
    return p.sections
      .map((sec) => {
        const blocks = sec.blocks
          .map((b) => {
            const questions = b.questions.filter((q) => shown(q, s))
            return questions.length ? reading(b, p) + questions.map((q) => part(q, p, sec, s)).join('') : ''
          })
          .join('')
        return blocks
          ? `<section><div class="fixed-section"><h2>${sec.title}</h2></div><p class="fixed-description">${sec.description || ''}</p>${blocks}</section>`
          : ''
      })
      .join('')
  }
  function render() {
    const p = currentPaper,
      s = current()
    const active = select(s)
    if (active) s.cursor = String(active.q.id)
    const body = s.view === 'all' ? all(p, s) : single(p, s)
    const previous = document.getElementById('fixed-material')
    const offset = previous?.scrollTop || 0
    const screen = $('#screen')
    screen.dataset.workspaceView = 'paper'
    screen.innerHTML = `<div class="fixed-page">
     ${header(p, s)}
     ${tools(p, s)}
     <div class="fixed-main">${body || '<p class="notice" role="status">没有错题或未答题。<button class="text-link" data-fixed="clear">查看全部</button></p>'}</div>
     <footer>
      ${receipt ? '<a href="#records">← 返回本机记录</a>' : '<p>答题仅保存在本浏览器。切到后台会暂停，时间到后可以继续核对。重做会保留此前已交记录。</p><button class="btn secondary" data-action="reset">重新作答</button><button class="btn secondary" data-action="export">导出练习备份</button><a href="#records">本机记录</a>'}
     </footer>
    </div>`
    const passage = document.getElementById('fixed-material')
    if (passage && previous?.dataset.passage === passage.dataset.passage) passage.scrollTop = offset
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
    dialog.innerHTML = `<form method="dialog"><h2 id="fixed-prompt">提交这次练习？</h2>
    <p>已答 ${p.count - remaining} / ${p.count} 题，还有 ${remaining} 题未答。${s.flags?.length ? '有 ' + s.flags.length + ' 道标记题。' : ''}</p>
    <p>未答题计 0 分。本次提交会保留在本机记录中。</p>
    <div class="dialog-actions">
     <button class="btn secondary" value="cancel" autofocus>继续答题</button>
     <button class="btn primary" value="confirm">确认提交</button>
    </div></form>`
    const token = Hub.routeToken
    dialog.addEventListener(
      'close',
      () => {
        const accepted = dialog.returnValue === 'confirm'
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
  }
  function changed(id) {
    const s = current()
    const obj = allQuestions(currentPaper).find((q) => String(id) === String(q.id))
    const card = document.getElementById('q-' + currentPaper.id + '-' + id)
    if (showAnswers && card) {
      card.querySelectorAll('.option').forEach((el, i) => {
        el.classList.toggle('correct', 'ABCD'[i] === obj.answer)
        el.classList.toggle('wrong', 'ABCD'[i] === s.answers[id] && s.answers[id] !== obj.answer)
      })
    }
    document.querySelector('.fixed-list [aria-current]')?.removeAttribute('aria-current')
    const nav = document.querySelector('.fixed-list [data-jump="' + id + '"]')
    if (nav) nav.outerHTML = navButton(obj, s)
    document.querySelector('.fixed-result')?.remove()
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
    const raw =
      warning && practiceStore.raw !== null
        ? '<button class="btn secondary" data-action="export-raw">导出本页载入的原件</button>'
        : ''
    const total = practice.attempts.length
    const rows = practice.attempts.slice(-limit).reverse()
    $('#screen').innerHTML = `<div class="page-heading page-heading--split">
      <div><h1>本机练习记录</h1><p>${e(bank.storageNote)}</p></div>
      <div class="page-actions"><button class="btn primary" data-action="export">导出记录</button><button class="btn secondary" data-action="import">导入备份</button></div></div>
     ${storageAvailable ? '' : `<div class="notice" role="alert">${e(warning || '当前浏览器未能正常读取或保存记录，请及时导出备份。')}${raw}</div>`}
     <div class="record-panel">
      ${
        total
          ? `<p>已显示 ${rows.length} / ${total} 次练习。复盘只读，回到练习会打开当前进度。</p><div class="record-list">
        ${rows
          .map((r, i) => {
            const p = allPapers().find((p) => p.id === r.paperId)
            return `<article class="record-row">
            <div class="record-score">${r.score}<small>/100</small></div>
            <div><h3>${e(p.title)} · v${e(p.version)}</h3>
             <p>${e(new Date(r.date).toLocaleString('zh-CN', { hour12: false }))} · 已答 ${r.answered}/${p.count} · 答对 ${r.correct} · 用时 ${formatDuration(r.elapsed)}</p></div>
            <div class="fixed-record-links">
             ${r.attemptId ? `<a class="btn secondary" href="#fixed-review/${e(r.attemptId)}">复盘这次</a>` : `<button class="btn secondary" data-fixed-record="${total - i - 1}">复盘这次</button>`}
             <a href="#paper/${e(p.id)}">回到练习</a>
            </div></article>`
          })
          .join('')}
        </div>${rows.length < total ? `<button class="btn secondary" data-fixed-more="${limit + 40}">再看 40 条</button>` : ''}`
          : '<div class="empty-state"><h2>还没有提交的练习</h2><a class="btn primary" href="#library">选一份模拟卷</a></div>'
      }
     </div>`
    if (limit > 40) {
      const node = document
        .querySelectorAll('.record-row')
        [limit - 40]?.querySelector('.fixed-record-links .btn')
      node?.focus()
    }
  }
  return { open, showReceipt, openOld, leave, render, records, action, changed, readonly: () => !!receipt }
})()
