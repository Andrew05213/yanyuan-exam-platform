'use strict'
// A saved query is scoped to one screen and one account. Titles, free text
// and cursors are never embedded in a bookmark.
const StudyArchive = (() => {
  const e = (s) => StudyFlow.e(s)
  const limit = 24
  const names = () => StudyFlow.kindNames()
  let run = null
  const here = (s) =>
    s &&
    s === run &&
    s.owner === PublicApp.session.userId &&
    s.token === Hub.routeToken &&
    StudySession.current() &&
    s.box === $('#flow-archive-results')
  const kindOf = (r) => (Object.hasOwn(names(), r.kind) ? names()[r.kind] : '其他记录')
  const schoolOf = (r) =>
    Hub.schoolById(r.schoolId)?.short || (r.schoolId === 'legacy' ? '旧版三科' : '未标注学校')
  const valid = (r) => r && typeof r.id === 'string' && /^[A-Za-z0-9_-]{1,90}$/.test(r.id)
  const read = () => ({
    kind: $('#flow-archive-kind').value,
    school: $('#flow-archive-school').value,
    q: $('#flow-archive-query').value.trim(),
  })
  const signature = () => JSON.stringify(read())
  const path = (kind, school) =>
    '#saved' + (kind === 'all' && school === 'all' ? '' : '/' + kind + (school === 'all' ? '' : '/' + school))
  function query(filters, next) {
    const params = new URLSearchParams()
    if (filters.kind !== 'all') params.set('kind', filters.kind)
    if (filters.school !== 'all') params.set('schoolId', filters.school)
    if (filters.q) {
      params.set('q', filters.q)
      params.set('literal', '1')
    }
    if (next) {
      params.set('beforeTime', next.time)
      params.set('beforeId', next.id)
    }
    return params.size ? '?' + params.toString() : ''
  }
  function row(r, i) {
    const linked = valid(r) && !r.unreadable && Object.hasOwn(names(), r.kind)
    const title = e(r.title || '未命名档案')
    const href = linked ? e(StudyFlow.recordLink(r)) : ''
    return `<article class="archive-row">
      <span class="archive-type">${e(kindOf(r))}</span>
      <div><h3>${linked ? `<a href="${href}">${title}</a>` : title}</h3>
       <p>${e(schoolOf(r))} · 更新于 ${e(Hub.dateText(r.updatedAt, true))} · 版本 ${e(r.revision)}</p>
       ${linked ? '' : '<p class="archive-warning">格式需要核对，原件已保留。</p>'}</div>
      <div class="archive-row-tools">
       ${linked ? `<a class="text-link" href="${href}">打开<span class="visually-hidden"> ${title}</span></a>` : ''}
       ${valid(r) ? `<button type="button" class="text-link" data-export-saved="${i}">导出<span class="visually-hidden"> ${title}</span></button>` : ''}
       ${linked && r.kind === 'error-set' ? `<a class="text-link" href="#mistake/${e(r.id)}/redo">重练</a>` : ''}
      </div>
   </article>`
  }
  async function download(s, button) {
    if (!here(s) || button.disabled) return
    const r = s.rows[Number(button.dataset.exportSaved)]
    if (!valid(r)) return
    const current = () => here(s) && button.isConnected
    button.disabled = true
    try {
      const data = await Hub.api('?id=' + encodeURIComponent(r.id) + '&format=original')
      if (!current()) return
      if (data.id !== r.id || data.revision !== r.revision || data.kind !== r.kind)
        throw Error('档案已更新，请刷新后核对版本。')
      const raw = data.unreadable === true
      if (raw && typeof data.original !== 'string') throw Error('未能读取旧格式原件。')
      Hub.download(
        '学习档案_' + r.id + '_v' + r.revision + (raw ? '.txt' : '.json'),
        raw ? data.original : JSON.stringify(data, null, 2),
        raw ? 'text/plain;charset=utf-8' : 'application/json',
      )
      s.status.textContent = raw
        ? '已导出未经解析的原始内容。'
        : '已导出当前版本的档案。照片与录音保持独立授权。'
    } catch (error) {
      if (current()) s.status.textContent = error.message
    } finally {
      if (current()) button.disabled = false
    }
  }
  function show(s) {
    if (!here(s)) return
    const chunk = s.rows.slice(s.count, s.count + limit)
    if (!s.count) s.box.replaceChildren()
    if (chunk.length) s.box.insertAdjacentHTML('beforeend', chunk.map((r, i) => row(r, s.count + i)).join(''))
    s.count += chunk.length
    s.more.hidden = s.count === s.rows.length && !s.next
    s.more.textContent = '显示更多档案'
    s.status.textContent = s.count
      ? '已显示 ' + s.count + ' 份' + (s.more.hidden ? '，当前检索已全部列出。' : '，最近更新的在前。')
      : '暂无匹配档案。可调整条件或开始新的练习。'
    s.box.setAttribute('aria-busy', 'false')
  }
  async function load(reset = false) {
    const s = run
    if (!here(s) || (!reset && s.busy)) return
    if (reset || s.stamp !== signature()) {
      s.stamp = signature()
      s.next = null
      s.count = 0
      s.rows = []
      s.ids = new Set()
      s.box.replaceChildren()
      s.more.hidden = true
      const { kind, school } = read()
      $('#archive-scope-link').href = path(kind, school)
    } else if (s.count < s.rows.length) {
      show(s)
      return
    } else if (!s.next && s.rows.length) return
    const serial = ++s.serial
    const current = () => here(s) && serial === s.serial && signature() === s.stamp
    s.busy = true
    s.more.disabled = true
    s.status.textContent = '正在读取学习档案…'
    s.box.setAttribute('aria-busy', 'true')
    try {
      const result = await Hub.api(query(read(), s.next))
      if (!current()) return
      for (const record of result.records) {
        if (s.ids.has(record.id)) continue
        s.ids.add(record.id)
        s.rows.push(record)
      }
      s.next = result.next
      show(s)
    } catch (error) {
      if (current()) {
        s.status.textContent = '档案暂时无法读取。' + error.message
        s.more.hidden = false
        s.more.textContent = '重试读取'
      }
    } finally {
      if (here(s) && s.serial === serial) {
        s.more.disabled = false
        s.busy = false
        s.box.setAttribute('aria-busy', 'false')
      }
    }
  }
  function open(kind = 'all', school = 'all') {
    if (!StudySession.current() || !PublicApp.session.authenticated) return
    if (
      (kind !== 'all' && !Object.hasOwn(names(), kind)) ||
      (school !== 'all' && school !== 'legacy' && !Hub.schoolById(school))
    ) {
      Hub.errorPage('请核对档案类型或学校。')
      return
    }
    const token = ++Hub.routeToken
    clearTimeout(StudyFlow.archiveSearchTimer)
    $('#screen').innerHTML = `<section class="saved-library">
     <header class="page-heading page-heading--split"><div><h1>学习档案</h1><p>按学校、练习类型和关键词找回作答与批改。</p></div>
        <div class="archive-jumps"><a class="btn primary" href="#studio">新建训练</a><a class="btn secondary" href="#report">学习报告</a></div></header>
     <nav class="archive-jumps" aria-label="常用档案">
       <a href="#saved/written-attempt" class="text-link">笔试作答</a>
       <a href="#saved/oral-attempt" class="text-link">口试复盘</a>
       <a href="#saved/essay" class="text-link">作文与翻译</a>
       <a href="#reviews" class="text-link">复习队列</a>
       <a href="#feedback" class="text-link">我的反馈</a>
     </nav>
     <form id="archive-filters" class="hub-panel">
       <label>学校<select id="flow-archive-school"><option value="all">全部学校</option>${Hub.schoolOptions('none')}<option value="legacy">旧版三科</option></select></label>
       <label>类型<select id="flow-archive-kind"><option value="all">全部档案</option>${Object.entries(
         names(),
       )
         .map(([key, v]) => `<option value="${key}">${e(v)}</option>`)
         .join('')}</select></label>
       <label><span class="visually-hidden">检索档案</span><input id="flow-archive-query" type="search" maxlength="200" placeholder="标题或内容"></label>
       <button class="btn secondary" type="submit">检索</button>
       <div class="archive-jumps"><button type="button" class="text-link" id="archive-reset">重置</button>
         <a id="archive-scope-link" class="text-link" href="${path(kind, school)}">筛选链接</a></div>
     </form>
     <div class="archive-tools-secondary"><details><summary>导入和备份</summary>
       <div class="archive-jumps"><button class="text-link" data-hub="import-packet">导入训练卷</button>
       <button class="text-link" data-hub="backup-legacy">备份本机旧练习</button>
       <a href="#records" class="text-link">本机练习记录</a></div>
       <p>旧版三科作答保留在本机。备份另存到当前账户，原件保留。</p></details>
       <button type="button" class="text-link" id="archive-refresh">刷新</button></div>
     <p id="archive-summary" tabindex="-1" role="status"></p>
     <div id="flow-archive-results"></div><button class="btn secondary flow-space" data-flow="archive-more" id="flow-archive-more" hidden>显示更多档案</button>
    </section>`
    const set = (k, school) => {
      $('#flow-archive-school').value = school
      $('#flow-archive-kind').value = k
      $('#flow-archive-query').value = ''
    }
    set(kind, school)
    const s = (run = {
      owner: PublicApp.session.userId,
      token,
      serial: 0,
      count: 0,
      busy: false,
      box: $('#flow-archive-results'),
      more: $('#flow-archive-more'),
      status: $('#archive-summary'),
    })
    s.box.onclick = (event) => {
      const button = event.target.closest('button[data-export-saved]')
      if (button) void download(s, button)
    }
    const refresh = () => {
      clearTimeout(StudyFlow.archiveSearchTimer)
      return load(true)
    }
    $('#archive-filters').onsubmit = (event) => {
      event.preventDefault()
      const pending = refresh(),
        serial = s.serial
      void pending.then(() => {
        if (here(s) && s.serial === serial) s.status.focus()
      })
    }
    $('#archive-refresh').onclick = refresh
    $('#archive-reset').onclick = () => {
      set('all', 'all')
      void refresh()
      $('#flow-archive-query').focus()
    }
    $('#flow-archive-query').oninput = () => {
      clearTimeout(StudyFlow.archiveSearchTimer)
      s.status.textContent = '正在更新检索条件…'
      s.serial++
      s.more.hidden = true
      StudyFlow.archiveSearchTimer = setTimeout(() => {
        if (here(s)) void refresh()
      }, 300)
    }
    return refresh()
  }
  return Object.freeze({ path, query, open, load, download })
})()
