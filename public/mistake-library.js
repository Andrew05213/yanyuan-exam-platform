'use strict'
// Source and result cursors remain bound to the initiating screen and filter.
// Each user action reveals another group of rows without discarding earlier ones.
const MistakeLibrary = (() => {
  const e = (x) => StudyFlow.e(x)
  const pageSize = 12
  let library = null,
    menu = null
  const here = (run) => run?.context.live() && run.box === $(run.selector)
  const current = (run) => here(run) && (run === library || run === menu)
  const url = (kind, next, q = '') =>
    '?kind=' +
    kind +
    (q ? '&q=' + encodeURIComponent(q) : '') +
    (next ? '&beforeTime=' + encodeURIComponent(next.time) + '&beforeId=' + encodeURIComponent(next.id) : '')
  function render(ui, selected) {
    const fixed = bank.papers
      .map(
        (p) =>
          `<option value="base:${e(p.id)}" ${selected === 'base:' + p.id ? 'selected' : ''}>固定卷 · ${e(p.title)}</option>`,
      )
      .join('')
    const handoff =
      ui.packet && selected.startsWith('current:')
        ? `<option value="${e(selected)}" selected>当前卷 · ${e(ui.packet.title)}</option>`
        : ''
    $('#screen').innerHTML = `<div class="mistake-library">
   <header class="page-heading page-heading--split"><div><h1>错题与复习</h1><p>回看初答、遮住答案重练，或安排下一次复习。</p></div><div class="schedule-actions"><a class="btn primary" href="#reviews">复习队列</a><a class="btn secondary" href="#report">学习报告</a></div></header>
   <div class="mistake-jumps" aria-label="错题页定位"><button class="text-link" type="button" data-jump-review="mistake-query">查找错题 ↓</button><button class="text-link" type="button" data-jump-review="mistake-input">快速录入 ↓</button></div>
   <div class="review-columns">
   <section class="hub-panel mistake-archive" aria-label="错题档案">
     <form id="mistake-filter"><label>查找错题<input id="mistake-query" type="search" maxlength="200" placeholder="知识点、题目或关键词"></label><button class="btn secondary" type="submit">检索</button></form>
     <p id="mistake-result-status" role="status"></p>
     <div id="mistake-records"></div>
     <button class="btn secondary" type="button" id="mistake-more" hidden>显示更多错题组</button>
   </section>
   <section class="hub-panel hub-form mistake-entry"><h2>快速录入</h2>
    <label>试卷来源<select id="mistake-source">${fixed}${handoff}</select></label>
    <div id="mistake-source-note" role="status"></div>
    <button class="text-link" id="mistake-source-more" type="button" hidden>加载更早的训练卷</button>
    <label class="hub-field">题号与错误选项<textarea id="mistake-input" rows="4" maxlength="4000" placeholder="3B、8D、12AC"></textarea></label>
    <p class="hub-form-note">支持单选、多选和不定项。手动录入只统计所报错题，未报题不计成绩。</p>
    <button class="btn primary flow-wide" data-flow="analyse-errors" id="mistake-analyse">核对并归档</button>
    <span class="hub-form-note" id="mistake-status" role="status"></span>
   </section></div>
   <div id="mistake-quick-results"></div>
   <section class="hub-panel flow-space"><div class="section-top"><h2>作文与口试改进点</h2><button type="button" class="btn secondary" data-flow="refresh-subjective">刷新</button></div><p class="hub-form-note">仅列已保存的批改建议与口试复盘，单独呈现。</p><div id="subjective-review-list" role="status">正在读取复习建议…</div></section>
   </div>`
    for (const item of document.querySelectorAll('[data-jump-review]'))
      item.onclick = () => {
        const field = document.getElementById(item.dataset.jumpReview)
        field.focus({ preventScroll: true })
        field.scrollIntoView({ block: 'center', behavior: 'instant' })
      }
    $('#mistake-filter').onsubmit = (event) => {
      event.preventDefault()
      ui.search()
    }
    $('#mistake-query').oninput = () => {
      const more = $('#mistake-more')
      if (library && library.query !== $('#mistake-query').value.trim()) {
        library = null
        more.hidden = true
        $('#mistake-result-status').textContent = '检索词已变化，点击检索以更新列表。'
      }
    }
  }
  async function loadSources(ui, selected) {
    const select = $('#mistake-source'),
      button = $('#mistake-source-more')
    if (!select) return
    const run = (menu = {
      context: ui.context(),
      box: select,
      selector: '#mistake-source',
      seen: new Set(),
      next: null,
    })
    const first = ui.selectSource(select.value)
    const epoch = ui.sourceEpoch
    const add = (id, title) => {
      if (run.seen.has(id)) return
      const option = document.createElement('option')
      option.value = 'cloud:' + id
      option.textContent = '云端卷 · ' + title
      select.append(option)
      run.seen.add(id)
    }
    async function page() {
      if (!current(run) || run.busy) return
      run.busy = true
      if (button) button.disabled = true
      try {
        const result = await Hub.api(url('packet', run.next))
        if (!current(run)) return
        for (const row of result.records) if (row.subtype === 'written') add(row.id, row.title)
        run.next = result.next
        if (button) {
          button.hidden = !run.next
          button.textContent = '加载更早的训练卷'
        }
      } catch {
        if (!current(run)) return
        if (button) {
          button.hidden = false
          button.textContent = '获取云端卷失败，点此重试'
        }
      } finally {
        run.busy = false
        if (button && current(run)) button.disabled = false
      }
    }
    if (button) button.onclick = page
    await first
    if (!current(run)) return
    if (selected.startsWith('cloud:') && epoch === ui.sourceEpoch) {
      const id = selected.slice(6)
      add(id, '正在核对原卷…')
      select.value = selected
      const resolving = ui.selectSource(selected)
      await Promise.all([page(), resolving])
      if (current(run)) {
        const candidate = [...select.options].find((o) => o.value === selected)
        if (candidate)
          candidate.textContent =
            '云端卷 · ' + (ui.sourceKey === selected && ui.packet ? ui.packet.title : '请重新选择')
      }
    } else await page()
  }
  function row(r) {
    return `<article class="review-row"><div><div class="meta">${e(Hub.schoolById(r.schoolId)?.short || '')} · ${e(Hub.dateText(r.createdAt))}</div>
      <h3><a href="#mistake/${e(r.id)}">${e(r.title)}</a></h3></div>
      <div><a class="text-link" href="#mistake/${e(r.id)}/redo">重练</a><a class="text-link" href="#reviews/${encodeURIComponent(r.id)}">排期</a></div></article>`
  }
  async function search(ui) {
    const box = $('#mistake-records'),
      label = $('#mistake-result-status'),
      more = $('#mistake-more')
    if (!box || !label || !more) return
    const run = (library = {
      box,
      context: ui.context(),
      selector: '#mistake-records',
      query: $('#mistake-query')?.value.trim() || '',
      seen: new Set(),
      items: [],
      next: null,
      shown: 0,
      first: true,
    })
    box.innerHTML = ''
    more.hidden = true
    async function page() {
      if (!current(run) || run.busy) return
      run.busy = true
      more.disabled = true
      label.textContent = '正在查找错题记录…'
      try {
        if (run.first || (run.shown >= run.items.length && run.next)) {
          const result = await Hub.api(url('error-set', run.next, run.query))
          if (!current(run)) return
          for (const record of result.records) {
            if (run.seen.has(record.id)) continue
            run.items.push(record)
            run.seen.add(record.id)
          }
          run.next = result.next
          run.first = false
        }
        const batch = run.items.slice(run.shown, run.shown + pageSize)
        if (batch.length) box.insertAdjacentHTML('beforeend', batch.map(row).join(''))
        run.shown += batch.length
        more.hidden = !run.next && run.shown >= run.items.length
        more.textContent = '显示更多错题组'
        label.textContent = run.shown
          ? '已显示 ' + run.shown + ' 组，按最近更新排列。'
          : run.query
            ? '没有匹配的记录，试试简短的关键词。'
            : '还没有错题组。可手动录入，也可从已交笔试归档错题。'
      } catch (error) {
        if (!current(run)) return
        label.textContent = '未能读取错题记录。' + error.message
        more.hidden = false
        more.textContent = '重新读取'
      } finally {
        run.busy = false
        if (current(run)) more.disabled = false
      }
    }
    more.onclick = page
    await page()
  }
  return Object.freeze({ render, loadSources, search })
})()
