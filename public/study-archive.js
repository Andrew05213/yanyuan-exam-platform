'use strict'
// A saved query is scoped to one screen and one account. Titles, free text
// and cursors are never embedded in a bookmark.
const StudyArchive = (() => {
  const limit = 24
  const names = () => StudyFlow.kindNames()
  let run = null
  const here = (s) =>
    s &&
    s === run &&
    s.owner === PublicApp.session.userId &&
    s.token === Hub.routeToken &&
    StudySession.current() &&
    s.host === $('#screen')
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
  function row(s, r) {
    const linked = valid(r) && !r.unreadable && Object.hasOwn(names(), r.kind)
    return {
      id: r.id, kind: r.kind, title: r.title || '未命名档案', label: kindOf(r),
      href: linked ? StudyFlow.recordLink(r) : '', school: schoolOf(r),
      revision: r.revision, date: Hub.dateText(r.updatedAt, true),
      downloadable: valid(r), downloading: s.downloading.has(r),
    }
  }
  function update(s, changes) {
    if (!here(s)) return
    s.props = { ...s.props, ...changes }
    StudyHome.show(s.host, StudyProgress.StudyArchive, {
      ...s.props, busy: s.busy, rows: s.rows.slice(0, s.count).map(r => row(s, r)),
    })
  }
  async function download(s, index) {
    const r = s.rows[index]
    if (!here(s) || !valid(r) || s.downloading.has(r)) return
    const current = () => here(s) && s.rows[index] === r
    s.downloading.add(r)
    update(s, {})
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
      update(s, { status: raw ? '已导出未经解析的原始内容。' : '已导出当前版本的档案。照片与录音保持独立授权。' })
    } catch (error) {
      if (current()) update(s, { status: error.message })
    } finally {
      s.downloading.delete(r)
      if (current()) update(s, {})
    }
  }
  function show(s) {
    if (!here(s)) return
    s.count = Math.min(s.count + limit, s.rows.length)
    const more = s.count < s.rows.length || !!s.next
    update(s, {
      more, retry: false,
      status: s.count ? '已显示 ' + s.count + ' 份' + (more ? '，最近更新的在前。' : '，当前检索已全部列出。')
        : '暂无匹配档案。可调整条件或开始新的练习。',
    })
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
      const { kind, school } = read()
      s.props = { ...s.props, more: false, link: path(kind, school) }
    } else if (s.count < s.rows.length) {
      show(s)
      return
    } else if (!s.next && s.rows.length) return
    const serial = ++s.serial
    const current = () => here(s) && serial === s.serial && signature() === s.stamp
    s.busy = true
    update(s, { status: '正在读取学习档案…' })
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
      if (current()) update(s, { status: '档案暂时无法读取。' + error.message, more: true, retry: true })
    } finally {
      if (here(s) && s.serial === serial) {
        s.busy = false
        update(s, {})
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
    const s = run = {
      owner: PublicApp.session.userId,
      token, host: $('#screen'), serial: 0, count: 0, busy: false, rows: [], downloading: new Set(),
    }
    const refresh = () => {
      if (!here(s)) return
      clearTimeout(StudyFlow.archiveSearchTimer)
      return load(true)
    }
    update(s, {
      key: token,
      initial: { kind, school },
      kinds: names(),
      schools: Hub.data.schools.map(item => ({ id: item.id, label: Hub.schoolLabel(item) })),
      link: path(kind, school), status: '', retry: false, more: false,
      onDownload: index => download(s, index),
      onRefresh: refresh,
      onSubmit: async () => {
        const pending = refresh(), serial = s.serial
        await pending
        if (here(s) && s.serial === serial) $('#archive-summary').focus()
      },
      onQuery: () => {
        if (!here(s)) return
        clearTimeout(StudyFlow.archiveSearchTimer)
        s.serial++
        s.busy = false
        update(s, { status: '正在更新检索条件…', more: false })
        StudyFlow.archiveSearchTimer = setTimeout(refresh, 300)
      },
    })
    return refresh()
  }
  return Object.freeze({ path, query, open, load, download })
})()
