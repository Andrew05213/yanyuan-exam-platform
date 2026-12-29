'use strict'
// The planner remains the only writer. A retest does not mark a task done.
const ReviewSchedule = (() => {
  const isReview = s => ['note-review', 'error-review'].includes(s.kind)
  const dayAfter = (day, n) =>
    new Date(Date.parse(day + 'T00:00:00Z') + 86400000 * n).toISOString().slice(0, 10)
  function open(id = '') {
    Hub.page('today', '复习队列')
    StudyHome.show($('#screen'), StudyProgress.ReviewSchedule, { key: Hub.routeToken })
    StudyPlanner.mount($('#study-planner-root'), new Date(Date.now() + 28800000).toISOString().slice(0, 10), id)
  }
  function render(planner, body) {
    const d = planner.data, serial = planner.serial, owner = PublicApp.session.userId
    const live = () =>
      planner.serial === serial && body.isConnected && StudySession.current() &&
      owner === PublicApp.session.userId && planner.tab === 'review' &&
      body === planner.root?.querySelector('[data-sp-body]')
    const rows = new Map(d.candidates.filter(isReview).map(s => [s.id, s]))
    const offset = { 'error-review': d.more?.errors ? 0 : null, 'note-review': d.more?.notes ? 0 : null }
    const busy = { 'error-review': false, 'note-review': false }
    const attempts = new Map()
    let message = '', report
    function show() {
      if (!live()) return
      StudyHome.show(body, StudyProgress.ReviewQueue, {
        key: serial + ':' + d.date,
        date: d.date, today: d.today, lastDay: dayAfter(d.today, 365),
        target: planner.reviewSource, standalone: planner.standaloneReview,
        rows: [...rows.values()].map(s => ({ ...s, href: StudyPlanner.sourceHref(s) })),
        more: { 'error-review': offset['error-review'] !== null, 'note-review': offset['note-review'] !== null },
        history: d.reviewHistory, truncated: d.reviewHistoryTruncated, busy: { ...busy }, message, report,
        onMore: page, onReschedule: reschedule,
      })
    }
    function reschedule(id, due) {
      if (!live() || planner.busy || d.date !== d.today) return
      const s = rows.get(id)
      if (!s) return
      const key = s.id + '|' + due
      if (!attempts.has(key)) attempts.set(key, crypto.randomUUID())
      return planner.mutate('reschedule', {
        taskId: s.id, due,
        rescheduleVersion: s.rescheduleVersion ?? null,
        requestId: attempts.get(key),
        ...(s.kind === 'error-review' ? { reviewError: s.sourceId } : { reviewNote: s.sourceId }),
      })
    }
    async function page(kind) {
      if (!live() || !Object.hasOwn(offset, kind) || busy[kind] || offset[kind] === null) return
      busy[kind] = true
      message = '正在读取…'
      show()
      try {
        const before = rows.size
        do {
          const q = new URLSearchParams({ queue: kind, date: d.date, offset: String(offset[kind]) })
          const res = await StudySession.request('/api/study-plans?' + q, {
            cache: 'no-store', signal: planner.controller.signal,
          })
          const result = await res.json()
          if (!live()) return
          if (!res.ok || !Array.isArray(result.items) || result.date !== d.date ||
              (result.next !== null && (!Number.isSafeInteger(result.next) || result.next <= offset[kind])))
            throw Error(result.error || '未能获取下一页。')
          for (const item of result.items)
            if (item?.kind === kind && typeof item.id === 'string' && typeof item.title === 'string' &&
                typeof item.due === 'string' && !rows.has(item.id)) rows.set(item.id, item)
          offset[kind] = result.next
        } while (rows.size === before && offset[kind] !== null)
        message = '本次新增 ' + (rows.size - before) + ' 项。'
      } catch (error) {
        if (live()) message = error.message + ' 可再次点击加载。'
      } finally {
        busy[kind] = false
        show()
      }
    }
    show()
    const focus = body.querySelector('[data-review-target]')
    if (focus) {
      focus.focus({ preventScroll: true })
      focus.scrollIntoView({ block: 'nearest', behavior: 'instant' })
    }
    void StudySession.request('/api/learning-report', {
      cache: 'no-store', signal: planner.controller.signal,
    }).then(async res => {
      if (!res.ok) throw Error()
      const r = await res.json()
      if (!live()) return
      report = Array.isArray(r.tags) ? r.tags.slice(0, 5) : null
      show()
    }).catch(() => {
      report = null
      show()
    })
  }
  return Object.freeze({ open, render, dayAfter })
})()
