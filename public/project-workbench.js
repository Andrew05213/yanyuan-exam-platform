'use strict'

const ProjectWorkbench = {
  mount(root, project, data, graph, refresh) {
    const materials = data.bench.materials ?? []
    const url = (mode, params = {}) => '?' + new URLSearchParams({ id: project.id, mode, ...params })
    StudyHome.show(root, StudyResearch.Workbench, { project, data, graph })
    const status = root.querySelector('[data-bench-status]')
    let busy = false
    async function operate(element, fn) {
      if (busy) return
      const controls = Array.from(root.querySelectorAll('button:not(:disabled)'))
      busy = true
      controls.forEach((x) => (x.disabled = true))
      status.textContent = '正在处理…'
      try {
        await fn()
        if (status.textContent === '正在处理…') status.textContent = '已读取。'
      } catch (err) {
        status.textContent = err.message
        status.focus()
      } finally {
        busy = false
        controls.forEach((x) => (x.disabled = false))
      }
    }
    function pointer(picker) {
      const option = picker.querySelector('[data-source-id]').selectedOptions[0]
      if (!option?.value) throw Error('请先选择来源。')
      const result = { kind: picker.querySelector('[data-kind]').value, id: option.value }
      if (result.kind === 'text') {
        result.revision = Number(option.dataset.revision)
        result.passage = picker.querySelector('[data-passage]').value.trim()
      }
      return result
    }
    function post(element, values) {
      void operate(element, async () => {
        await ResearchProjects.request('', { ...values, id: project.id, revision: project.revision })
        const sections = [...root.querySelectorAll('.hub-panel > details')]
        await refresh(sections.map((d) => d.open))
      })
    }
    root.querySelectorAll('[data-source]').forEach((picker) => {
      const kind = picker.querySelector('[data-kind]'),
        select = picker.querySelector('[data-source-id]'),
        preview = picker.querySelector('[data-source-preview]')
      function reset() {
        select.replaceChildren(new Option('请先查找', ''))
        preview.replaceChildren()
        picker.querySelector('[data-passage-row]').hidden = kind.value !== 'text'
      }
      kind.onchange = reset
      picker.querySelector('[data-search]').onclick = (ev) =>
        void operate(ev.currentTarget, async () => {
          const chosen = kind.value
          const { items } = await ResearchProjects.request(
            url('bench-search', { kind: chosen, q: picker.querySelector('[data-term]').value }),
          )
          if (chosen !== kind.value) return
          select.replaceChildren(
            new Option(items.length ? '请选择' : '没有匹配资料', ''),
            ...items.map((item) => {
              const option = new Option(item.title + (item.revision ? ' · v' + item.revision : ''), item.id)
              option.dataset.revision = item.revision ?? ''
              return option
            }),
          )
          preview.replaceChildren()
        })
      picker.querySelector('[data-peek]').onclick = (ev) =>
        void operate(ev.currentTarget, async () => {
          const data = await ResearchProjects.request(
            url('bench-source', { source: JSON.stringify(pointer(picker)) }),
          )
          const a = document.createElement('a')
          a.href = data.href
          a.textContent = data.title
          const excerpt = document.createElement('p')
          excerpt.textContent = data.text || data.citation
          preview.replaceChildren(a, excerpt)
        })
    })
    const proofForms = new Map()
    for (const form of root.querySelectorAll('[data-bench="bench-evidence"]')) {
      proofForms.set(form, projectEvidencePicker(form, project, operate, pointer))
    }
    root.querySelectorAll('form[data-bench]').forEach(
      (form) =>
        (form.onsubmit = (ev) => {
          ev.preventDefault()
          try {
            const values = {
              ...Object.fromEntries(new FormData(form)),
              action: form.dataset.bench,
              hypothesis: form.dataset.hypothesis,
            }
            if (form.querySelector('[data-source]'))
              values.source = pointer(form.querySelector('[data-source]'))
            proofForms.get(form)?.(values)
            if (form.elements.confirmed) values.confirmed = form.elements.confirmed.checked
            post(form, values)
          } catch (err) {
            status.textContent = err.message
            status.focus()
          }
        }),
    )
    root
      .querySelectorAll('[data-detach-source]')
      .forEach(
        (el) =>
          (el.onclick = () =>
            post(el, { action: 'bench-detach-source', source: materials[Number(el.dataset.detachSource)] })),
      )
    root
      .querySelectorAll('[data-detach-entity]')
      .forEach(
        (el) =>
          (el.onclick = () => post(el, { action: 'bench-detach-entity', entity: el.dataset.detachEntity })),
      )
    root.querySelectorAll('[data-remove-review]').forEach(
      (el) =>
        (el.onclick = () =>
          post(el, {
            action: 'bench-unlink-review',
            source: bench.review[Number(el.dataset.removeReview)].source,
          })),
    )
    root.querySelectorAll('[data-remove-evidence]').forEach(
      (el) =>
        (el.onclick = () =>
          post(el, {
            action: 'bench-remove-evidence',
            hypothesis: el.dataset.hypothesis,
            evidence: el.dataset.removeEvidence,
          })),
    )
    root.querySelectorAll('[data-drop-hypothesis]').forEach(
      (el) =>
        (el.onclick = () => {
          if (confirm('移除此判断及其研究引用？原始资料会保留。'))
            post(el, { action: 'bench-drop-hypothesis', hypothesis: el.dataset.dropHypothesis })
        }),
    )
    const archive = root.querySelector('[data-archive]')
    if (archive) archive.onclick = () => post(archive, { action: 'bench-archive' })
    root.querySelectorAll('[data-report-check]').forEach(
      (el) =>
        (el.onclick = () =>
          void operate(el, async () => {
            const row = el.closest('li'),
              msg = row.querySelector('[data-check-status]')
            msg.textContent = '正在复核…'
            try {
              const state = await ResearchProjects.request(
                url('bench-report', { report: el.dataset.reportCheck, format: 'check' }),
              )
              msg.textContent = state.legacy
                ? '仅确认了报告归属，须人工核查原始出处。'
                : '已复核 ' + state.sources + ' 份来源。导出时会再次核对。'
              row.querySelectorAll('a').forEach((a) => (a.hidden = false))
            } catch (err) {
              msg.textContent = err.message
              row.querySelectorAll('a').forEach((a) => (a.hidden = true))
            }
            msg.tabIndex = -1
            msg.focus()
          })),
    )
    // Query-only history changes do not fire hashchange. Restore just this
    // panel without discarding unsaved forms elsewhere in the project.
    const body = root.querySelector('[data-report-body]')
    const reports = [...root.querySelectorAll('[data-report]')]
    const projectHash = '#projects/' + project.id
    let serial = 0
    body.tabIndex = -1
    function leaveReport() {
      const current = new URL(location.href)
      if (!current.searchParams.has('openReport')) return
      current.searchParams.delete('openReport')
      history.replaceState(history.state, '', current)
    }
    async function restoreReport() {
      const ticket = ++serial
      if (!root.isConnected || location.hash !== projectHash || !StudySession.current()) return
      const requested = new URL(location.href).searchParams.get('openReport')
      const selected = reports.find((el) => el.dataset.report === requested)
      const previous = reports.find((el) => el.getAttribute('aria-expanded') === 'true')
      for (const el of reports) el.setAttribute('aria-expanded', String(el === selected))
      StudyHome.clear(body)
      body.replaceChildren()
      if (requested === null) {
        previous?.focus()
        return
      }
      if (!selected) {
        leaveReport()
        status.textContent = '这份报告不存在或无权查看。可以继续查阅当前项目。'
        status.focus()
        return
      }
      selected.closest('details').open = true
      body.textContent = '正在读取归档报告…'
      const current = () =>
        ticket === serial &&
        root.isConnected &&
        StudySession.current() &&
        location.hash === projectHash &&
        new URL(location.href).searchParams.get('openReport') === requested
      try {
        const r = await ResearchProjects.request(url('bench-report', { report: requested }))
        if (!current()) return
        if (r.id !== requested) throw Error('报告与所选版本不一致，请重新打开。')
        StudyHome.show(body, StudyResearch.ArchivedReport, { data: r })
        body.focus()
      } catch (error) {
        if (!current()) return
        body.textContent = error.message
        body.focus()
      }
    }
    for (const el of reports) {
      el.onclick = () => {
        if (!root.isConnected || location.hash !== projectHash || !StudySession.current()) return
        const link = new URL(location.href)
        link.searchParams.set('openReport', el.dataset.report)
        if (link.href !== location.href) history.pushState(null, '', link)
        void restoreReport()
      }
    }
    window.addEventListener('popstate', restoreReport)
    const cleanup = new MutationObserver(() => {
      if (root.isConnected) return
      cleanup.disconnect()
      window.removeEventListener('popstate', restoreReport)
      // Hash-only navigation inherits the old query. Do not keep a stale
      // report on the project directory, a different module or a new project.
      if (!location.hash.startsWith('#projects/') && !new URL(location.href).searchParams.has('openProject'))
        leaveReport()
    })
    cleanup.observe(root.parentElement, { childList: true })
    cleanup.observe(document.querySelector('#screen'), { childList: true })
    void restoreReport()
    const ai = root.querySelector('[data-bench-ai]')
    if (ai)
      ai.onclick = () =>
        void operate(ai, async () => {
          if (!project.question.trim()) throw Error('请先保存项目的研究问题。')
          const response = await StudySession.request('/api/deep-research', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              action: 'create',
              projectId: project.id,
              title: project.title,
              question: project.question,
              language: '中文',
              task: root.querySelector('[data-ai-mode]').value,
              plan: bench.plan,
            }),
          })
          const result = await response.json()
          if (!response.ok) throw Error(result.error || '创建任务失败。')
          if (root.isConnected)
            location.assign(new URL('/?openResearch=' + encodeURIComponent(result.id) + '#deep-research', location.origin))
        })
  },
}

// Private excerpts use a POST body. Do not put the text into a URL, an
// account-independent cache or the links copied by the researcher.
function projectEvidencePicker(form, project, operate, pointer) {
  const picker = form.querySelector('[data-source]'),
    quote = form.elements.quote
  const target = form.querySelector('[data-choices]')
  const context = () => ({ source: pointer(picker), quote: quote.value })
  let token = 0,
    chosen = null
  const invalidate = () => {
    token++
    chosen = null
    target.replaceChildren()
  }
  for (const control of [quote, ...picker.querySelectorAll('select,input')]) {
    control.addEventListener('input', invalidate)
    control.addEventListener('change', invalidate)
  }
  picker.querySelector('[data-search]').addEventListener('click', invalidate)
  function inspect(el, page = 0) {
    void operate(el, async () => {
      invalidate()
      const key = token,
        query = context(),
        when = JSON.stringify(query)
      target.textContent = '正在核对整段或整篇笔记…'
      const data = await ResearchProjects.request('', {
        action: 'inspect-evidence',
        id: project.id,
        revision: project.revision,
        ...query,
        page,
      })
      if (token !== key || !form.isConnected || !StudySession.current() || JSON.stringify(context()) !== when)
        return
      const status = document.createElement('p')
      status.tabIndex = -1
      status.textContent = data.count
        ? '找到 ' +
          data.count +
          ' 处，' +
          (data.count === 1 ? '已定位到唯一一处。' : '请选择本次引用的位置。')
        : '未找到这段文字，请检查所选版本、原字形和标点。'
      target.replaceChildren(status)
      for (const [i, m] of data.choices.entries()) {
        const label = document.createElement('label'),
          input = document.createElement('input')
        input.type = 'radio'
        input.name = 'proofMark'
        input.value = String(m.start)
        input.addEventListener('change', () => {
          if (input.checked) chosen = { start: m.start, sourceVersion: data.version, when }
        })
        const text = document.createElement('span'),
          mark = document.createElement('mark')
        mark.textContent = data.quote
        text.append('第 ' + (page + i + 1) + ' 处 · 偏移 ' + m.start + '　' + m.prefix, mark, m.suffix)
        label.append(input, text)
        target.append(label)
        if (data.count === 1) {
          input.checked = true
          chosen = { start: m.start, sourceVersion: data.version, when }
        }
      }
      for (const [n, title] of [
        [page > 0 ? page - 12 : null, '前 12 处'],
        [data.next, '后 12 处'],
      ]) {
        if (n === null) continue
        const btn = document.createElement('button')
        btn.type = 'button'
        btn.className = 'btn secondary'
        btn.textContent = title
        btn.onclick = () => inspect(btn, n)
        target.append(btn)
      }
      status.focus()
    })
  }
  form.querySelector('[data-check-quote]').onclick = (ev) => inspect(ev.currentTarget)
  return (values) => {
    delete values.proofMark
    if (chosen) {
      if (chosen.when !== JSON.stringify(context())) throw Error('所选材料或文字已变化，请重新核对。')
      values.start = chosen.start
      values.sourceVersion = chosen.sourceVersion
    } else if (target.querySelector('input')) throw Error('请选定本次引用的位置。')
  }
}
