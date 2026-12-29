'use strict'
// The day planner is the only writer. Queue rows carry just the owner's own
// titles + source IDs. A retest never automatically marks a task as done.
const ReviewSchedule = (() => {
  const e = (value) => StudyPlanner.e(value)
  const isReview = (s) => ['note-review', 'error-review'].includes(s.kind)
  const dayAfter = (day, n) =>
    new Date(Date.parse(day + 'T00:00:00Z') + 86400000 * n).toISOString().slice(0, 10)
  function open(id = '') {
    Hub.page('today', '复习队列')
    $('#screen').innerHTML =
      '<div class="schedule-page"><a class="back-link" href="#today">← 今日学习</a><header class="page-heading page-heading--split"><h1>复习队列</h1><a href="#mistakes" class="btn secondary">错题库</a></header><section id="study-planner-root" aria-label="复习与学习计划"></section></div>'
    StudyPlanner.mount(
      $('#study-planner-root'),
      new Date(Date.now() + 28800000).toISOString().slice(0, 10),
      id,
    )
  }
  function row(s, d, pin) {
    const review = s.kind === 'error-review',
      path = StudyPlanner.sourceHref(s)
    const overdue = s.due < d.date,
      waiting = s.due > d.date
    const status = waiting ? '未到期' : overdue ? '已逾期' : '当日到期'
    return `<article class="schedule-row" data-review-id="${e(s.id)}" ${pin ? 'data-review-target tabindex="-1"' : ''}>
     <div class="schedule-copy">
       <small>${pin ? '当前来源 · ' : ''}${review ? '错题' : '笔记'} · ${e(s.due)} · ${status}</small>
       <h3>${e(s.title)}</h3>
       <div class="schedule-actions">${path ? `<a href="${e(path)}" class="text-link">${review ? '核对初答' : '打开笔记'}</a>` : ''}
       ${path && review ? `<a href="${e(path)}/redo" class="text-link">遮住答案重练</a>` : ''}</div>
     </div>
     ${
       d.date === d.today
         ? `<form data-review-reschedule="${e(s.id)}"><label>下次复习日期<input type="date" name="due" required value="${e(waiting ? s.due : d.today)}" min="${e(d.today)}" max="${dayAfter(d.today, 365)}"></label>
     <button class="btn secondary" type="submit">确认改期</button></form>`
         : ''
     }
   </article>`
  }
  function history(d) {
    return `<details class="queue-previous"><summary>复习反馈历史 · ${d.reviewHistory.length} 条</summary>
     ${d.reviewHistory.length ? d.reviewHistory.map((h) => `<div class="sp-task"><strong>${e(h.title)}</strong><p>${e(h.day)} · ${e({ again: '再次学习', hard: '困难', good: '已理解' }[h.outcome] || h.outcome)} · 下次 ${e(h.due)}</p></div>`).join('') : '<p>还没有确认过复习反馈。</p>'}
     ${d.reviewHistoryTruncated ? '<p>仅显示最近 100 条。</p>' : ''}</details>`
  }
  function render(planner, body) {
    const d = planner.data,
      serial = planner.serial,
      target = planner.reviewSource
    const live = () =>
      planner.serial === serial &&
      body.isConnected &&
      StudySession.current() &&
      planner.tab === 'review' &&
      body === planner.root?.querySelector('[data-sp-body]')
    const rows = new Map(d.candidates.filter(isReview).map((s) => [s.id, s]))
    const pinned = (s) => s.kind === 'error-review' && s.sourceId === target
    const ordered = () =>
      [...rows.values()].sort(
        (a, b) => Number(pinned(b)) - Number(pinned(a)) || String(a.due).localeCompare(String(b.due)),
      )
    const more = d.more || {}
    const offset = { 'error-review': more.errors ? 0 : null, 'note-review': more.notes ? 0 : null }
    const attempts = new Map()
    body.innerHTML = `<section class="review-schedule"><header class="queue-head"><div><h3>按日期复习 · ${e(d.date)}</h3>
     <p class="sp-note">完成练习后，请在当天任务里确认复习反馈。调整日期不改变成绩。</p></div>${planner.standaloneReview ? '<a class="text-link" href="#report">学习报告</a>' : '<a class="text-link" href="#reviews' + (target ? '/' + e(target) : '') + '">独立打开</a>'}</header>
     ${target && !ordered().some(pinned) ? '<p class="notice">当前账户未找到指定错题，请从错题库重新打开。</p>' : ''}
     <div class="queue-controls"><label>范围<select data-queue-due><option value="all">全部日期</option><option value="due">当日与逾期</option><option value="future">未来</option></select></label>
       <label>来源<select data-queue-kind><option value="all">全部来源</option><option value="error-review">错题</option><option value="note-review">笔记</option></select></label>
       <label>筛选已载入记录<input type="search" data-queue-query maxlength="150" placeholder="输入标题关键词"></label></div>
     <p class="sp-note" data-queue-info role="status"></p>
     <div data-queue-rows></div>
     <div class="queue-controls"><button class="btn secondary" type="button" data-queue-more="error-review" ${more.errors ? '' : 'hidden'}>加载更多错题</button>
     <button class="btn secondary" type="button" data-queue-more="note-review" ${more.notes ? '' : 'hidden'}>加载更多笔记</button></div>
     <div data-queue-message role="status"></div>
     ${history(d)}<div data-sp-report>正在读取学习报告…</div><a href="#report" class="text-link">查看完整学习报告</a></section>`
    const select = (s) => body.querySelector(s)
    const list = select('[data-queue-rows]'),
      info = select('[data-queue-info]'),
      message = select('[data-queue-message]')
    function show() {
      const due = select('[data-queue-due]').value,
        kind = select('[data-queue-kind]').value,
        q = select('[data-queue-query]').value.trim().toLowerCase()
      const filtered = ordered().filter(
        (s) =>
          (kind === 'all' || kind === s.kind) &&
          (!q || s.title.toLowerCase().includes(q)) &&
          (due === 'all' || (due === 'due' ? s.due <= d.date : s.due > d.date)),
      )
      info.textContent =
        '已载入 ' +
        rows.size +
        ' 项，显示 ' +
        filtered.length +
        ' 项。其中 ' +
        filtered.filter((s) => s.due <= d.date).length +
        ' 项在所选日期前已到期（含当日）。'
      list.innerHTML = filtered.length
        ? filtered.map((s) => row(s, d, pinned(s))).join('')
        : '<p>没有匹配的项目。可更改筛选条件，或前往错题库和阅读笔记。</p>'
      for (const form of list.querySelectorAll('[data-review-reschedule]'))
        form.onsubmit = (event) => {
          event.preventDefault()
          if (!live() || planner.busy) return
          const s = rows.get(form.dataset.reviewReschedule),
            due = form.elements.due.value
          const key = s.id + '|' + due
          if (!attempts.has(key)) attempts.set(key, crypto.randomUUID())
          void planner.mutate('reschedule', {
            taskId: s.id,
            due,
            rescheduleVersion: s.rescheduleVersion ?? null,
            requestId: attempts.get(key),
            ...(s.kind === 'error-review' ? { reviewError: s.sourceId } : { reviewNote: s.sourceId }),
          })
        }
    }
    for (const element of body.querySelectorAll('[data-queue-kind],[data-queue-due],[data-queue-query]'))
      element.oninput = show
    show()
    for (const button of body.querySelectorAll('[data-queue-more]'))
      button.onclick = async () => {
        const kind = button.dataset.queueMore
        if (!live() || button.disabled || offset[kind] === null) return
        button.disabled = true
        message.textContent = '正在读取…'
        try {
          let before = rows.size
          do {
            const q = new URLSearchParams({ queue: kind, date: d.date, offset: String(offset[kind]) })
            const res = await StudySession.request('/api/study-plans?' + q, {
              cache: 'no-store',
              signal: planner.controller.signal,
            })
            const result = await res.json()
            if (!live()) return
            if (
              !res.ok ||
              !Array.isArray(result.items) ||
              result.date !== d.date ||
              (result.next !== null && (!Number.isSafeInteger(result.next) || result.next <= offset[kind]))
            )
              throw Error(result.error || '未能获取下一页。')
            for (const item of result.items)
              if (item.kind === kind && !rows.has(item.id)) rows.set(item.id, item)
            offset[kind] = result.next
          } while (rows.size === before && offset[kind] !== null)
          button.hidden = offset[kind] === null
          message.textContent = '本次新增 ' + (rows.size - before) + ' 项。'
          show()
        } catch (error) {
          if (live()) message.textContent = error.message + ' 可再次点击加载。'
        } finally {
          if (live()) button.disabled = false
        }
      }
    const focus = select('[data-review-target]')
    if (focus) {
      focus.focus({ preventScroll: true })
      focus.scrollIntoView({ block: 'nearest', behavior: 'instant' })
    }
    void StudySession.request('/api/learning-report', {
      cache: 'no-store',
      signal: planner.controller.signal,
    })
      .then(async (res) => {
        if (!res.ok) throw Error()
        const r = await res.json()
        if (live())
          select('[data-sp-report]').innerHTML =
            '<h3>优先复习知识点</h3>' +
            (r.tags.length
              ? r.tags
                  .slice(0, 5)
                  .map(
                    (t) =>
                      '<p>' + e(t.subject) + ' · ' + e(t.tag) + ' · ' + e(t.uniqueWrong) + ' 道不同错题</p>',
                  )
                  .join('')
              : '<p>还没有可统计的客观错题。</p>')
      })
      .catch(() => {
        if (live()) select('[data-sp-report]').textContent = '报告暂时不可用，仍可查看复习项目。'
      })
  }
  return Object.freeze({ open, render, dayAfter })
})()
