'use strict'
// Keep the selected source, results cursor and callbacks bound to the same
// account and route. React owns the form fields, focus and row rendering.
const MistakeLibrary = (() => {
  let screen = null
  const live = (s) => !!s && screen === s && s.context.live() && s.host === $('#screen')
  const url = (kind, next, q = '') =>
    '?kind=' + kind + (q ? '&q=' + encodeURIComponent(q) : '') +
    (next ? '&beforeTime=' + encodeURIComponent(next.time) + '&beforeId=' + encodeURIComponent(next.id) : '')

  function update(s, changes) {
    if (!live(s)) return
    s.props = { ...s.props, ...changes }
    StudyHome.show(s.host, StudyProgress.MistakeLibrary, s.props)
  }
  function render(ui, selected) {
    const sources = bank.papers.map(p => ({ value: 'base:' + p.id, label: '固定卷 · ' + p.title }))
    if (ui.packet && selected.startsWith('current:'))
      sources.push({ value: selected, label: '当前卷 · ' + ui.packet.title })
    if (selected.startsWith('cloud:'))
      sources.push({ value: selected, label: '云端卷 · 正在核对原卷…' })
    const s = screen = { host: $('#screen'), context: ui.context(), sources }
    update(s, {
      key: Hub.routeToken,
      selected: sources.some(o => o.value === selected) ? selected : sources[0].value,
      sources,
      sourceNote: '', sourceBusy: false, sourceMore: false, sourceRetry: false,
      rows: [], more: false, busy: false, retry: false, status: '',
      saving: false, result: '',
      suggestions: { items: [], message: '正在读取复习建议…' },
      corrections: StudyFlow.corrections(),
      feedback: entry => WorkflowEngine.feedback(entry, StudyFlow.data),
      onDownload: () => {
        if (live(s) && s.props.preview)
          Hub.download('未确认的错题.json', JSON.stringify(s.props.preview, null, 2), 'application/json')
      },
      onAction: (action, index) => live(s) && ui.act(action, index),
      onSource: value => live(s) && ui.selectSource(value),
      onQuery: value => {
        if (live(s) && s.search && value.trim() !== s.search.query) {
          s.search = null
          update(s, { busy: false, more: false, status: '检索词已变化，点击检索以更新列表。' })
        }
      },
      onSearch: () => live(s) && ui.search(),
      onMore: () => s.search?.page(),
      onSourceMore: () => s.menu?.page(),
    })
  }
  function source(value, note) {
    const s = screen
    if (!live(s)) return
    update(s, { selected: value, sourceNote: note })
  }
  async function loadSources(ui) {
    const s = screen
    if (!live(s)) return
    const menu = s.menu = { next: null, busy: false }
    const current = () => live(s) && s.menu === menu
    const sources = new Map(s.sources.map(row => [row.value, row]))
    const selected = s.props.selected
    const first = ui.selectSource(selected)
    const epoch = ui.sourceEpoch
    menu.page = async () => {
      if (!current() || menu.busy) return
      menu.busy = true
      update(s, { sourceBusy: true })
      try {
        const result = await Hub.api(url('packet', menu.next))
        if (!current()) return
        for (const row of result.records) {
          const value = 'cloud:' + row.id
          if (row.subtype === 'written' && !sources.has(value))
            sources.set(value, { value, label: '云端卷 · ' + row.title })
        }
        menu.next = result.next
        update(s, { sources: [...sources.values()], sourceRetry: false, sourceMore: !!menu.next })
      } catch {
        if (current()) update(s, { sourceRetry: true, sourceMore: true })
      } finally {
        menu.busy = false
        if (current()) update(s, { sourceBusy: false })
      }
    }
    await Promise.all([first, menu.page()])
    if (current() && selected.startsWith('cloud:')) {
      const title = epoch === ui.sourceEpoch && ui.packet ? ui.packet.title : '请重新选择'
      sources.set(selected, { value: selected, label: '云端卷 · ' + title })
      update(s, { sources: [...sources.values()] })
    }
  }
  async function search() {
    const s = screen
    if (!live(s)) return
    const run = s.search = {
      query: $('#mistake-query')?.value.trim() || '',
      seen: new Set(), items: [], next: null, shown: 0, first: true, busy: false,
    }
    const current = () => live(s) && s.search === run
    run.page = async () => {
      if (!current() || run.busy) return
      run.busy = true
      update(s, { busy: true, status: '正在查找错题记录…', ...(run.first ? { rows: [], more: false } : {}) })
      try {
        if (run.first || (run.shown >= run.items.length && run.next)) {
          const result = await Hub.api(url('error-set', run.next, run.query))
          if (!current()) return
          for (const r of result.records) {
            if (run.seen.has(r.id)) continue
            run.items.push(r)
            run.seen.add(r.id)
          }
          run.next = result.next
          run.first = false
        }
        const batch = run.items.slice(run.shown, run.shown + 12).map(r => ({
          id: r.id, title: r.title, school: Hub.schoolById(r.schoolId)?.short || '', date: Hub.dateText(r.createdAt),
        }))
        run.shown += batch.length
        update(s, {
          rows: [...s.props.rows, ...batch],
          retry: false,
          more: !!run.next || run.shown < run.items.length,
          status: run.shown ? '已显示 ' + run.shown + ' 组，按最近更新排列。'
            : run.query ? '没有匹配的记录，试试简短的关键词。'
              : '还没有错题组。可手动录入，也可从已交笔试归档错题。',
        })
      } catch (error) {
        if (current()) update(s, { status: '未能读取错题记录。' + error.message, more: true, retry: true })
      } finally {
        run.busy = false
        if (current()) update(s, { busy: false })
      }
    }
    await run.page()
  }
  function session() {
    const s = screen
    if (!live(s)) return
    return { live: () => live(s), update: changes => update(s, changes) }
  }
  return Object.freeze({ render, session, loadSources, search, source })
})()
