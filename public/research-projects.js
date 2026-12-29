'use strict'

const ResearchProjects = {
  pending: new Map(),
  async request(query = '', body) {
    let slot = ''
    if (body && !body.requestId && body.action !== 'create' && body.action !== 'delete') {
      slot = JSON.stringify(body)
      if (!this.pending.has(slot)) this.pending.set(slot, crypto.randomUUID())
      body = { ...body, requestId: this.pending.get(slot) }
    }
    const r = await StudySession.request('/api/research-projects' + query, {
      cache: 'no-store',
      ...(body
        ? {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
          }
        : {}),
    })
    const data = await r.json()
    if (!r.ok) throw Object.assign(Error(data.error || '研究项目暂不可用。'), { status: r.status })
    if (slot) this.pending.delete(slot)
    return data
  },
  // Back from the directory to a specific archive changes both query and
  // fragment. Browsers can emit popstate alone for that transition. Defer to
  // the regular router first. In-project changes only restore the report panel.
  restoreProjectRoute() {
    const target = location.hash
    const from = WorkTabs.current
    if (from === target) return
    if (
      !new URL(location.href).searchParams.has('openReport') &&
      !document.querySelector('[data-report][aria-expanded=true]')
    )
      return
    setTimeout(() => {
      if (target === location.hash && WorkTabs.current === from && StudySession.current()) route()
    }, 0)
  },
  render(selected = '') {
    if (!PublicApp.session.authenticated) {
      PublicApp.gate('登录后打开研究项目')
      return
    }
    // Only mount browser events after the authenticated view actually opens.
    window.addEventListener('popstate', this.restoreProjectRoute)
    const screen = document.querySelector('#screen')
    screen.innerHTML =
      '<section class="page-heading"><h1>研究项目</h1></section><section class="project-workspace"></section>'
    const page = new URL(location.href)
    const old = page.searchParams.get('openProject') || ''
    const id = selected || (/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(old) ? old : '')
    if (!id || (old && old !== id)) page.searchParams.delete('openReport')
    if (page.searchParams.has('openProject')) {
      page.searchParams.delete('openProject')
      page.hash = id ? '#projects/' + id : '#projects'
    }
    if (page.href !== location.href) {
      history.replaceState(history.state, '', page)
      if (typeof WorkTabs !== 'undefined') WorkTabs.before(page.hash)
    }
    this.open(screen.querySelector('.project-workspace'), id)
  },
  async open(root, id = '', offset = 0, search = '') {
    const ticket = crypto.randomUUID()
    root.dataset.pending = ticket
    root.innerHTML = '<p role="status">正在读取项目…</p>'
    try {
      const query = id
        ? { id, noteOffset: String(offset), noteQuery: search }
        : { offset: String(offset), q: search }
      const data = await this.request('?' + new URLSearchParams(query))
      if (!root.isConnected || root.dataset.pending !== ticket || !StudySession.current()) return
      if (id) this.detail(root, data, offset, search)
      else this.list(root, data, offset, search)
    } catch (error) {
      if (!root.isConnected || root.dataset.pending !== ticket || !StudySession.current()) return
      root.innerHTML = '<p role="alert"></p><button type="button" class="btn secondary">返回项目列表</button>'
      root.querySelector('p').textContent = error.message
      root.querySelector('button').onclick = () => {
        if (id) location.hash = '#projects'
        else this.open(root)
      }
    }
  },
  list(root, data, offset, search) {
    const e = escapeHTML
    root.innerHTML =
      '<form class="hub-panel" data-create><h2>新建项目</h2><label>项目名称<input name="title" required maxlength="120"></label><label>研究问题（可稍后补充）<textarea rows="2" name="question" maxlength="1000"></textarea></label><div class="toolbar"><button class="btn primary">创建项目</button></div>' +
      '<p role="status"></p></form><section class="hub-panel"><h2>我的项目</h2>' +
      '<form data-project-search><label>搜索项目<input name="q" type="search" maxlength="120" value="' +
      e(search) +
      '"></label><button class="btn secondary">搜索</button></form>' +
      (data.collaborationCode ? '<p>我的协作编号 <code>' + e(data.collaborationCode) + '</code></p>' : '') +
      (data.projects.length
        ? '<ul class="project-list">' +
          data.projects
            .map(
              (p) =>
                '<li><button class="text-button" type="button" data-project="' +
                e(p.id) +
                '">' +
                e(p.title) +
                '</button>' +
                (p.question ? '<p>' + e(p.question) + '</p>' : '') +
                '<span>' +
                (p.role === 'invited'
                  ? '待接受邀请'
                  : p.role === 'collaborator'
                    ? '协作项目'
                    : p.status === 'archived'
                      ? '已归档'
                      : '进行中') +
                '</span></li>',
            )
            .join('') +
          '</ul>'
        : '<p>暂无项目。</p>') +
      '<div class="toolbar">' +
      (offset
        ? '<button class="btn secondary" type="button" data-offset="' +
          Math.max(0, offset - 50) +
          '">上一页</button>'
        : '') +
      (data.next === null
        ? ''
        : '<button class="btn secondary" type="button" data-offset="' + data.next + '">下一页</button>') +
      '</div></section>'
    for (const button of root.querySelectorAll('[data-project]'))
      button.onclick = () => {
        location.hash = '#projects/' + button.dataset.project
      }
    for (const button of root.querySelectorAll('[data-offset]'))
      button.onclick = () => this.open(root, '', Number(button.dataset.offset), search)
    root.querySelector('[data-project-search]').onsubmit = (event) => {
      event.preventDefault()
      void this.open(root, '', 0, new FormData(event.currentTarget).get('q'))
    }
    const form = root.querySelector('[data-create]')
    const key = 'hezhi-project:' + encodeURIComponent(PublicApp.session.userId) + ':create'
    const title = form.elements.title,
      question = form.elements.question,
      button = form.querySelector('button')
    const status = form.querySelector('[role=status]')
    let pending,
      blocked = false
    const clear = () => {
      pending = null
      try {
        sessionStorage.removeItem(key)
      } catch {}
      title.readOnly = false
      question.readOnly = false
      button.textContent = '创建项目'
      root.querySelector('[data-release-create]')?.remove()
    }
    const show = () => {
      title.readOnly = true
      question.readOnly = true
      button.textContent = '重试并核对项目'
      status.textContent = '上次创建仍待确认，请核对项目列表后重试。'
      if (!form.querySelector('[data-release-create]')) {
        const edit = document.createElement('button')
        edit.className = 'btn secondary'
        edit.type = 'button'
        edit.dataset.releaseCreate = ''
        edit.textContent = '结束核对并继续编辑'
        edit.onclick = () => {
          if (button.disabled || !confirm('若保存已经成功，重新提交会新建项目。请先核对项目列表。')) return
          clear()
          status.textContent = '原有项目未改动。'
        }
        button.after(edit)
      }
    }
    let raw = ''
    try {
      raw = sessionStorage.getItem(key) || ''
    } catch {}
    if (raw) {
      try {
        const snapshot = JSON.parse(raw)
        if (
          !snapshot ||
          snapshot.action !== 'create' ||
          typeof snapshot.requestId !== 'string' ||
          typeof snapshot.title !== 'string' ||
          typeof snapshot.question !== 'string'
        )
          throw Error()
        pending = {
          action: 'create',
          title: snapshot.title,
          question: snapshot.question,
          requestId: snapshot.requestId,
        }
        title.value = pending.title
        question.value = pending.question
        show()
      } catch {
        blocked = true
        button.disabled = true
        status.textContent = '待确认记录无法读取，请先导出核对。'
        const save = document.createElement('button')
        save.className = 'btn secondary'
        save.type = 'button'
        save.textContent = '导出原始记录'
        save.onclick = () => {
          if (StudySession.current()) Hub.download('项目创建记录.txt', raw, 'text/plain;charset=utf-8')
        }
        const forget = save.cloneNode(false)
        forget.textContent = '放弃本机副本'
        forget.onclick = () => {
          if (StudySession.current() && confirm('清除待确认副本？不会删除已创建的项目。')) {
            clear()
            this.open(root)
          }
        }
        form.append(save, forget)
      }
    }
    form.onsubmit = async (event) => {
      event.preventDefault()
      if (blocked || button.disabled || !StudySession.current()) return
      pending ??= {
        action: 'create',
        title: title.value,
        question: question.value,
        requestId: crypto.randomUUID(),
      }
      show()
      button.disabled = true
      try {
        try {
          sessionStorage.setItem(key, JSON.stringify(pending))
        } catch {
          status.textContent = '无法在本机保留副本，请等待确认。'
        }
        const result = await this.request('', pending)
        if (!StudySession.current()) return
        clear()
        if (root.isConnected && form.isConnected) location.hash = '#projects/' + result.id
      } catch (error) {
        if (error.status === 400 || error.status === 413) clear()
        status.textContent = error.message + (pending ? ' 请核对后重试。' : '')
      } finally {
        button.disabled = false
      }
    }
  },
  detail(root, { project: p, notes, nextNoteOffset, workbench, projectGraph }, offset, search) {
    const e = escapeHTML
    const button = (action, label, props = '') =>
      '<button type="button" class="btn secondary" data-action="' +
      action +
      '" ' +
      props +
      '>' +
      label +
      '</button>'
    const owner = p.role === 'owner'
    const active = p.status === 'active'
    const editor =
      owner && active
        ? '<section class="hub-panel project-brief"><small>进行中 · 修订 ' +
          e(p.revision) +
          '</small><h2>' +
          e(p.title) +
          '</h2><p>' +
          e(p.question || '请先写下待检验的研究问题。') +
          '</p><details><summary>编辑项目信息</summary><p>已加入的协作者可以查看项目名称、问题与简介。个人证据与研究报告仅本人可见。</p><form data-action="update"><label>项目名称<input name="title" maxlength="120" required value="' +
          e(p.title) +
          '"></label><label>研究问题<textarea name="question" maxlength="1000" rows="2">' +
          e(p.question) +
          '</textarea></label><label>项目简介<textarea name="description" maxlength="4000" rows="4">' +
          e(p.description) +
          '</textarea></label><div class="toolbar"><button class="btn primary">保存项目信息</button></div></form></details></section>'
        : '<section class="hub-panel"><h2>' +
          e(p.title) +
          '</h2>' +
          (p.role === 'invited'
            ? '<p>接受后可查看项目与里程碑。</p>'
            : '<p>' + e(p.question || '') + '</p><p>' + e(p.description || '') + '</p>') +
          '</section>'
    const linked = new Set((p.links || []).map((n) => n.id))
    const notePicker = active
      ? '<form data-note-search><label>搜索我的笔记<input type="search" name="q" maxlength="120" value="' +
        e(search) +
        '"></label><button class="btn secondary">搜索笔记</button></form>' +
        '<form data-action="link"><label>选择我的笔记<select name="noteId" required><option value="">请选择</option>' +
        notes
          .filter((n) => !linked.has(n.id))
          .map((n) => '<option value="' + e(n.id) + '">' + e(n.title) + '</option>')
          .join('') +
        '</select></label><button class="btn secondary">关联笔记</button></form>' +
        '<div class="toolbar">' +
        (offset
          ? '<button type="button" class="btn secondary" data-note-offset="' +
            Math.max(0, offset - 50) +
            '">上一页笔记</button>'
          : '') +
        (nextNoteOffset == null
          ? ''
          : '<button type="button" class="btn secondary" data-note-offset="' +
            nextNoteOffset +
            '">下一页笔记</button>') +
        '</div>'
      : ''
    root.innerHTML =
      '<div class="toolbar"><button type="button" class="btn secondary" data-back>返回项目列表</button>' +
      (owner
        ? button(active ? 'archive' : 'restore', active ? '归档' : '恢复项目') + button('delete', '删除项目')
        : p.role === 'collaborator'
          ? button('leave', '退出协作')
          : '') +
      '</div>' +
      (p.role !== 'invited'
        ? '<div data-workspace-kind="project" data-workspace-id="' + e(p.id) + '"></div>'
        : '') +
      editor +
      '<p role="status" aria-live="polite"></p>' +
      (owner && active
        ? '<section class="hub-panel"><h2>数字人文成果</h2><p>可在私人图谱中查看或手动关联比较报告、阅读资料和已确认的解读；不会分享给协作者。</p><a href="/?kgFocus=' +
          encodeURIComponent('project:' + JSON.stringify([p.id])) +
          '#knowledge-graph">查看及关联个人研究成果</a> · <a href="/humanities">数字人文工作台</a></section>'
        : '') +
      (workbench ? '<div data-project-workbench></div>' : '') +
      (p.role === 'invited'
        ? '<div class="toolbar">' +
          button('respond', '接受邀请', 'data-accept="true"') +
          button('respond', '拒绝邀请') +
          '</div>'
        : '<section class="hub-panel"><h2>里程碑</h2><ul class="project-list">' +
          p.milestones
            .map(
              (m) =>
                '<li>' +
                e(m.title) +
                ' <span>' +
                (m.done ? '已完成' : '待完成') +
                '</span>' +
                (owner && active
                  ? button(
                      'milestone-toggle',
                      m.done ? '标为待完成' : '标为完成',
                      'data-key="' + e(m.id) + '" data-done="' + !m.done + '"',
                    )
                  : '') +
                '</li>',
            )
            .join('') +
          '</ul>' +
          (owner && active
            ? '<form data-action="milestone-add"><label>新里程碑<input name="title" required maxlength="120"></label><button class="btn secondary">添加里程碑</button></form>'
            : '') +
          '</section>' +
          '<section class="hub-panel"><h2>我的关联笔记</h2><ul class="project-list">' +
          p.links
            .map(
              (n) =>
                '<li>' +
                (n.folder === 'active'
                  ? '<a href="/reading-notes#note/' + encodeURIComponent(n.id) + '">' + e(n.title) + '</a>'
                  : e(n.title) +
                    ' · ' +
                    e({ archived: '已归档', trash: '回收站', missing: '不可用' }[n.folder])) +
                (active ? button('unlink', '解除关联', 'data-key="' + e(n.id) + '"') : '') +
                '</li>',
            )
            .join('') +
          '</ul>' +
          notePicker +
          '</section>' +
          (owner
            ? '<section class="hub-panel"><h2>协作者</h2><ul class="project-list">' +
              p.members
                .map(
                  (m, i) =>
                    '<li>协作者 ' +
                    (i + 1) +
                    ' <span>' +
                    e(
                      { active: '已接受', pending: '待接受', revoked: '已撤销', declined: '已拒绝' }[m.state],
                    ) +
                    '</span>' +
                    (active && ['pending', 'active'].includes(m.state)
                      ? button('revoke', '撤销', 'data-key="' + e(m.id) + '"')
                      : '') +
                    '</li>',
                )
                .join('') +
              '</ul>' +
              (active
                ? '<form data-action="invite"><label>对方的协作编号<input name="code" required maxlength="36" autocomplete="off"></label><button class="btn secondary">发出邀请</button></form>'
                : '') +
              '</section>'
            : ''))
    if (workbench)
      ProjectWorkbench.mount(
        root.querySelector('[data-project-workbench]'),
        p,
        workbench,
        projectGraph,
        async (states) => {
          if (!root.isConnected) return
          await this.open(root, p.id)
          const dock = root.querySelector('[data-project-workbench]')
          if (dock) {
            const groups = dock.querySelectorAll('.hub-panel > details')
            states.forEach((value, i) => {
              if (groups[i]) groups[i].open = value
            })
            const status = dock.querySelector('[data-bench-status]')
            status.textContent = '已保存。'
            status.focus()
          }
        },
      )
    root.querySelector('[data-back]').onclick = () => {
      location.hash = '#projects'
    }
    const searchForm = root.querySelector('[data-note-search]')
    if (searchForm)
      searchForm.onsubmit = (event) => {
        event.preventDefault()
        void this.open(root, p.id, 0, new FormData(searchForm).get('q'))
      }
    for (const btn of root.querySelectorAll('[data-note-offset]'))
      btn.onclick = () => this.open(root, p.id, Number(btn.dataset.noteOffset), search)
    let busy = false
    const submit = async (action, values) => {
      if (busy) return
      if (action === 'delete' && !window.confirm('删除这份项目记录？已关联的原笔记会保留。')) return
      const message = root.querySelector('[role=status]')
      const controls = [
        ...root.querySelectorAll(
          'button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled)',
        ),
      ]
      busy = true
      controls.forEach((control) => (control.disabled = true))
      try {
        await this.request('', {
          ...values,
          action,
          id: p.id,
          revision: p.revision,
          ...(action === 'delete' ? { confirm: true } : {}),
        })
        if (root.isConnected && StudySession.current()) {
          if (['delete', 'leave'].includes(action) || (action === 'respond' && !values.accept))
            location.hash = '#projects'
          else await this.open(root, p.id)
        }
      } catch (error) {
        message.textContent = error.message
      } finally {
        busy = false
        controls.forEach((control) => (control.disabled = false))
      }
    }
    for (const form of root.querySelectorAll('form[data-action]'))
      form.onsubmit = (event) => {
        event.preventDefault()
        void submit(form.dataset.action, Object.fromEntries(new FormData(form)))
      }
    for (const btn of root.querySelectorAll('button[data-action]'))
      btn.onclick = () =>
        void submit(btn.dataset.action, {
          accept: btn.dataset.accept === 'true',
          done: btn.dataset.done === 'true',
          noteId: btn.dataset.key,
          milestoneId: btn.dataset.key,
          memberId: btn.dataset.key,
        })
  },
}
