'use strict'
// The opening page is a reader of owner-scoped summaries. Only the explicit
// controls of the planner, exam or archive can modify the underlying records.
const Today = {
  controller: null,
  serial: 0,
  date: null,
  leave() {
    if (typeof StudyPlanner !== 'undefined') StudyPlanner.leave()
    this.serial++
    this.controller?.abort()
    this.controller = null
    this.date = null
  },
  calendar(day) {
    const date = day ? new Date(day + 'T00:00:00+08:00') : new Date()
    return new Intl.DateTimeFormat('zh-CN', {
      timeZone: 'Asia/Shanghai',
      month: 'long',
      day: 'numeric',
      weekday: 'long',
    }).format(date)
  },
  progress(row) {
    const total = Number.isSafeInteger(row.count) && row.count > 0 ? row.count : null
    const n = Number.isSafeInteger(row.answered) ? row.answered : 0
    const marked = Number.isSafeInteger(row.flagged) ? row.flagged : 0
    const seconds = Number.isSafeInteger(row.elapsedSeconds) ? row.elapsedSeconds : 0
    return `<div class="learn-counts" data-resume-progress>
    <strong>已答 ${n}${total ? '/' + total : ''} 题</strong>
    ${row.position ? '<span>停在第 ' + Number(row.position) + ' 题</span>' : ''}
    <span>标记 ${marked} 题</span><span>用时 ${Hub.fmt(seconds)}</span>
   </div>${total ? '<progress value="' + Math.min(n, total) + '" max="' + total + '" aria-label="答题进度"></progress>' : ''}`
  },
  opening(data, local) {
    const e = escapeHTML
    const active = local || data?.resume
    const latest = data?.latestPacket
    const member = PublicApp.session.authenticated
    const common = '<a class="learn-more" href="#studio">组卷工作台 <span aria-hidden="true">↗</span></a>'
    if (active) {
      const type = active.pending
        ? '等待交卷回执'
        : active.selfReview
          ? '自评待保存'
          : active.conflict
            ? '本标签页的冲突副本'
            : local
              ? '本机草稿'
              : '云端草稿'
      const explanation = active.pending
        ? '上次交卷尚未收到确认。请打开原卷核对并重试，已保存的记录不会重复计算。'
        : active.selfReview
          ? '上次的自评修改还没有确认。请打开原答卷继续保存。'
          : active.conflict
            ? '本标签页与另一份本机草稿不同。请先打开核对，保留两份作答。'
            : local
              ? '继续时将核对云端版本，保留未同步的作答。'
              : '按建卷时间选择的未交卷。打开后可检查本机与云端的版本。'
      return `<span class="learn-kicker">笔试　/　${type}</span>
     <h1>${e(active.title || '未完成的训练卷')}</h1>
     ${this.progress(active)}
     <p>${explanation}</p>
     <div class="learn-buttons"><a class="learn-primary" href="#packet/${e(active.id)}" id="today-continue">${active.pending ? '核对交卷回执' : active.selfReview ? '继续自评' : local ? '继续本机草稿' : '继续云端草稿'} <span aria-hidden="true">→</span></a><a class="learn-more" href="#saved">学习档案</a></div>`
    }
    if (latest?.id)
      return `<span class="learn-kicker">最近的训练卷</span>
     <h1>${e(latest.title)}</h1>
     <p>可以打开原卷练习，已提交的成绩和解析保存在<a href="#saved">学习档案</a>。</p>
     <div class="learn-buttons"><a class="learn-primary" href="#packet/${e(latest.id)}" id="today-continue">打开训练卷 <span aria-hidden="true">→</span></a>${common}</div>`
    const goal = data?.goal?.selection
    const schoolPath = goal?.training
      ? '#school/' + e(goal.id) + (goal.languageId ? '/' + e(goal.languageId) : '')
      : '#schools'
    return `<span class="learn-kicker">${goal ? e(goal.name) + '　/　备考' : '笔试　/　口试　/　写作'}</span>
     <h1>${goal ? '选择今天的训练' : '从一份试卷开始'}</h1>
     <p>${goal?.unavailable ? '这所学校尚无所选语种的训练。可查看其他语种或选择笔试科目。' : goal && !goal.training ? '这所学校暂未开设训练专区。可选择其他学校的通用训练。' : goal ? '按学校和目标语种查看训练项目，或自行选择题型、难度与题量。' : '语文、数学、英语三科模拟卷随时可练。也可以按学校、题型和难度自己组卷。'}</p>
     <div class="learn-buttons">${
       member
         ? `<a class="learn-primary" href="${goal ? schoolPath : '#studio'}">${goal?.training ? (goal.unavailable ? '查看其他方向' : '进入学校专区') : goal ? '查看训练学校' : '开始组卷'} <span aria-hidden="true">→</span></a><a class="learn-more" id="today-continue" href="#saved">学习档案</a>`
         : `<a class="learn-primary" id="today-continue" href="#library">打开三科模拟卷 <span aria-hidden="true">→</span></a>${common}`
     }</div>`
  },
  goal(goal) {
    const e = escapeHTML,
      exam = goal?.exam
    if (!goal)
      return `<h2>择校与考期</h2>
    <p>选定候选院校，录入考试时间后，临近场次会显示在这里。</p>
    <a class="learn-more" href="#admissions">设置择校方案 <span aria-hidden="true">↗</span></a>`
    const date = exam?.start?.slice(0, 10)
    return `<h2>${exam ? (exam.ongoing ? '正在考试' : '下一场考试') : '我的择校方案'}</h2>
   ${
     exam
       ? `<strong class="learn-deadline">${e(this.calendar(date).replace('星期', ' · 周'))}　${e(exam.start.slice(11))}</strong>
      <p>${e(exam.name)}<br><small>个人录入 · 北京时间</small></p>`
       : `<strong class="learn-school">${e(goal.selection.name)}</strong><p>${goal.language ? e(goal.language) + ' · ' : ''}已选 ${Number(goal.count)} 所学校<br>暂无后续考试日程</p>`
   }
    <a class="learn-more" href="#admissions">查看方案与考期 <span aria-hidden="true">↗</span></a>`
  },
  paths() {
    const links = [
      [
        '01',
        '笔试训练',
        'studio',
        '按校组卷',
        [
          ['library', '三科模拟'],
          ['exam-imports', '试卷导入'],
          ['standards', '考试标准'],
          ['community', '共享题库'],
        ],
      ],
      [
        '02',
        '专项训练',
        'oral',
        '口试题库',
        [
          ['writing', '作文与翻译'],
          ['schools', '学校与语种'],
          ['mistakes', '错题复习'],
        ],
      ],
      [
        '03',
        '复盘与资料',
        'saved',
        '学习档案',
        [
          ['report', '学习报告'],
          ['records', '本机练习'],
          ['library-center', '资料库'],
          ['task-center', '任务中心'],
        ],
      ],
    ]
    return links
      .map(
        ([n, title, to, label, items]) => `<article class="learn-route">
    <div class="learn-index">${n}</div>
    <div><h2>${title}</h2><div class="learn-link-row"><a href="#${to}" class="learn-key-link">${label}</a>${items.map(([hash, text]) => `<a href="#${hash}">${text}</a>`).join('')}</div></div>
    <a class="learn-arrow" aria-label="进入${label}" href="#${to}">↗</a></article>`,
      )
      .join('')
  },
  jump(id) {
    const target = document.getElementById(id)
    if (!target) return
    const detail = target.closest('details')
    if (detail) detail.open = true
    target.focus({ preventScroll: true })
    target.scrollIntoView({ block: 'start', behavior: 'instant' })
  },
  plan(data) {
    const box = document.getElementById('learn-day')
    if (!box || !this.date || data.date !== this.date || currentView !== 'today') return
    const day = StudyAgenda.daySummary(data.date, data.plan.tasks, data.candidates)
    const e = escapeHTML
    const reviews = day.reviews
      ? `<a class="learn-review" href="${e(day.reviewPath)}"><strong>复习错题</strong><span>${data.truncated ? '当前列表 ' : ''}${day.reviews} 组 · 打开首组 →</span></a>`
      : ''
    const rows = day.next
      .map((task) => {
        const inside = `<span>${e(task.title)}</span><small>${task.status} · ${task.minutes} 分</small>`
        return task.href
          ? `<a class="learn-task" href="${e(task.href)}">${inside}</a>`
          : `<button type="button" class="learn-task" data-learn-jump="study-planner-root">${inside}</button>`
      })
      .join('')
    box.innerHTML = `<div class="learn-card-head"><h2>今日安排</h2><button type="button" class="learn-jump" data-learn-jump="study-planner-root">${day.total ? '查看计划' : '安排任务'} ↘</button></div>
  ${
    day.total
      ? `<div class="learn-counts"><strong>完成 ${day.done}/${day.total} 项</strong><span>计划 ${day.planned} 分钟</span>${day.minutes ? `<span>已用 ${day.minutes} 分钟</span>` : ''}</div>
  <progress aria-label="今日已完成任务" value="${day.done}" max="${day.total}"></progress>
  ${rows || `<p>${day.skipped ? '今天其余任务已跳过。' : '今天的计划已全部完成。'}</p>`}`
      : '<p>今天还没有安排任务。可以加入一项训练，也可以先去做题。</p>'
  }
  ${reviews}`
  },
  render() {
    this.leave()
    const serial = this.serial,
      controller = new AbortController()
    this.controller = controller
    const member = PublicApp.session.authenticated
    const screen = document.querySelector('#screen')
    const latest = member ? StudyFlow.latestDraft(null) : null
    screen.innerHTML = `<div class="learn-home">
     <header class="learn-head"><div><span>今日学习</span><time id="learn-date">${this.calendar()}</time></div>
      ${member ? '<button class="learn-jump" type="button" data-learn-jump="learn-day">今日安排 ↓</button>' : '<a class="learn-more" href="#schools">选择学校 ↗</a>'}</header>
     <section class="learn-hero"><div id="learn-resume">${this.opening(null, latest)}</div>
      <a class="learn-credit" href="https://www.metmuseum.org/art/collection/search/56988" target="_blank" rel="noopener noreferrer">葛饰北斋《骏州江尻》 ↗</a>
     </section>
     <div class="learn-grid">
      <section class="learn-routes shell-home-actions" aria-label="训练与复盘">${this.paths()}</section>
      <aside class="learn-side" aria-label="今日安排与择校">
       <section id="learn-day" tabindex="-1" class="learn-card" aria-live="polite">${
         member
           ? '<h2>今日安排</h2><p role="status">正在核对学习计划…</p>'
           : '<h2>访客练习</h2><p>可组卷、核分、练口试和写作。登录后可保存私人档案、安排任务和跨设备续答。</p>' +
             PublicApp.loginLink('登录并保存')
       }</section>
       <section id="learn-goal" class="learn-card">${member ? '<h2>择校与考期</h2><p>正在读取个人日程…</p>' : '<h2>学校与语种</h2><p>按学校查看训练项目和已录入的考试要求。</p><a class="learn-more" href="#schools">查看学校 ↗</a>'}</section>
      </aside>
     </div>
     <nav class="learn-research" aria-label="文学与研究">
      <strong>文学与研究</strong>
      <a href="/literature">文学研习</a><a href="/literature?language=ja#library">日本文学</a>
      <a href="/reading-notes">读书笔记</a><a href="#projects">研究项目</a>
      <a href="#knowledge-graph">知识图谱</a><a href="#references">学术文献</a>
     </nav>
     <section id="today-personal" class="today-personal">${member ? '<p class="today-loading" role="status">正在读取学习记录…</p>' : ''}</section>
    </div>`
    const page = screen.querySelector('.learn-home')
    page.addEventListener('click', (event) => {
      const jump = event.target.closest('[data-learn-jump]')
      if (jump) this.jump(jump.dataset.learnJump)
    })
    if (!member) return
    const target = page.querySelector('#today-personal')
    const current = () =>
      serial === this.serial &&
      !controller.signal.aborted &&
      currentView === 'today' &&
      target.isConnected &&
      StudySession.current()
    const goal = page.querySelector('#learn-goal')
    const update = (data) => {
      if (!current()) return
      const day = data?.today || new Date(Date.now() + 28800000).toISOString().slice(0, 10)
      this.date = day
      page.querySelector('#learn-date').textContent = this.calendar(day)
      if (data) {
        const resume = page.querySelector('#learn-resume')
        const hadFocus = resume.contains(document.activeElement)
        resume.innerHTML = this.opening(data, StudyFlow.latestDraft(data.latestPacket))
        if (hadFocus) resume.querySelector('#today-continue')?.focus({ preventScroll: true })
        goal.innerHTML = this.goal(data.goal)
      } else {
        goal.innerHTML = '<h2>日程暂时无法读取</h2><a class="learn-more" href="#admissions">打开择校方案</a>'
      }
      target.innerHTML = `<div class="learn-sections">
    <nav aria-label="管理学习"><button type="button" data-learn-jump="study-planner-root">学习计划 ↓</button>
      <button type="button" data-learn-jump="study-chief-root">学习统筹 ↓</button>
      <button type="button" data-learn-jump="dashboard-archive">近期记录 ↓</button></nav>
     <section id="study-planner-root" tabindex="-1" aria-label="个性化学习计划"></section>
     <details class="learn-panel"><summary>学习统筹<span>任务优先级与面试准备</span></summary>
      <section id="study-chief-root" tabindex="-1" class="today-panel" aria-label="学习统筹"></section>
     </details>
     <details class="learn-panel"><summary>近期记录<span>答卷、错题与到期笔记</span></summary>
      <section id="dashboard-archive" tabindex="-1">${data ? this.summary(data) : '<p role="alert">学习档案暂不可用。</p><button type="button" class="btn secondary" id="today-retry">重新读取档案</button>'}</section>
     </details></div>`
      if (!data) {
        const retry = target.querySelector('#today-retry')
        retry.closest('details').open = true
        retry.onclick = async () => {
          retry.disabled = true
          try {
            const response = await StudySession.request('/api/today', {
              credentials: 'same-origin',
              cache: 'no-store',
              signal: controller.signal,
            })
            if (!response.ok) throw Error()
            const result = await response.json()
            if (!current()) return
            page.querySelector('#learn-resume').innerHTML = this.opening(
              result,
              StudyFlow.latestDraft(result.latestPacket),
            )
            goal.innerHTML = this.goal(result.goal)
            const archive = target.querySelector('#dashboard-archive')
            archive.innerHTML = this.summary(result)
            archive.focus({ preventScroll: true })
          } catch {
            if (current()) retry.textContent = '未能连接，再试一次'
          } finally {
            retry.disabled = false
          }
        }
      }
      const chief = target.querySelector('#study-chief-root')
      const section = chief.closest('details')
      const openChief = () => {
        if (!current() || !section.open) return
        section.removeEventListener('toggle', openChief)
        void StudyChief.mount(chief, controller.signal)
      }
      section.addEventListener('toggle', openChief)
      StudyPlanner.mount(target.querySelector('#study-planner-root'), day)
    }
    StudySession.request('/api/today', {
      credentials: 'same-origin',
      cache: 'no-store',
      signal: controller.signal,
    })
      .then((response) => (response.ok ? response.json() : null))
      .then(update, () => update(null))
  },
  summary(data) {
    const e = escapeHTML
    const num = (n) => (Number.isSafeInteger(n) && n >= 0 ? String(n) : '—')
    const date = (value) => (typeof value === 'string' ? e(value.slice(0, 10)) : '')
    const noteLink = (note) =>
      `<a class="today-record" href="/reading-notes#note/${encodeURIComponent(note.id)}"><strong>${e(note.title)}</strong><small>${date(note.reviewOn || note.updatedAt)}</small></a>`
    const kinds = StudyFlow.kindNames()
    const records = data.recentRecords
      .map(
        (record) =>
          `<a class="today-record" href="${e(record.id ? StudyFlow.recordLink(record) : '#saved')}"><strong>${e(record.title)}</strong><small>${e(kinds[record.kind] || '学习档案')} · ${date(record.updatedAt)}</small></a>`,
      )
      .join('')
    const metrics = [
      ['到期笔记', data.dueCount, '/literature#review'],
      ['累计错题组', data.errorSets, '#mistakes'],
      ['今日更新笔记', data.notesUpdatedToday, '/reading-notes'],
      ['今日更新档案', data.recordsUpdatedToday, '#saved'],
    ]
    return `
   <section class="today-panel today-overview" aria-label="学习记录概览">
    <div class="today-panel-head"><h2>学习记录</h2><span>${date(data.today)} · 北京时间</span></div>
    <div class="today-metrics">${metrics.map(([label, value, href]) => `<a href="${href}"><strong>${num(value)}</strong><span>${label}</span></a>`).join('')}</div>
   </section>
   <div class="today-columns">
    <article class="today-panel">
     <div class="today-panel-head"><h3>到期复习</h3><a href="/literature#review">全部复习</a></div>
     ${data.due.length ? data.due.map(noteLink).join('') : '<p>暂无到期笔记。</p>'}
     ${data.dueCount > data.due.length ? '<p>其余到期笔记可在全部复习中查看。</p>' : ''}
    </article>
    <article class="today-panel">
     <div class="today-panel-head"><h3>最近笔记</h3><a href="/reading-notes">笔记库</a></div>
     ${data.recentNotes.length ? data.recentNotes.map(noteLink).join('') : '<p>暂无已保存的正文笔记。</p>'}
    </article>
    <article class="today-panel">
     <div class="today-panel-head"><h3>最近学习档案</h3><a href="#saved">全部档案</a></div>
     ${records || '<p>暂无已保存的学习档案。</p>'}
    </article>
   </div>`
  },
}
