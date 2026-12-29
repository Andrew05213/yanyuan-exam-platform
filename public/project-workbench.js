'use strict'

const ProjectWorkbench = {
  mount(root, project, data, graph, refresh) {
    const e = (value) => escapeHTML(String(value ?? ''))
    const { bench, sources, entities = [], positions = {} } = data,
      active = project.status === 'active'
    const labels = {
      reference: '学术文献',
      note: '私人笔记',
      text: '原文段落',
      analysis: '数字人文成果',
      entity: '文学知识实体',
      ai: 'AI 研究任务',
      report: '既有归档报告',
    }
    const url = (mode, params = {}) => '?' + new URLSearchParams({ id: project.id, mode, ...params })
    const label = (name, title, value, max, required = false) =>
      '<label>' +
      title +
      '<textarea name="' +
      name +
      '" maxlength="' +
      max +
      '" rows="2" ' +
      (required ? 'required' : '') +
      '>' +
      e(value) +
      '</textarea></label>'
    const button = (label, attrs = '') =>
      '<button type="button" class="btn secondary" ' + attrs + '>' + label + '</button>'
    const save = (text = '保存') => '<button class="btn primary">' + text + '</button>'
    const info = (ptr) => sources[JSON.stringify(ptr)]
    const sourceLink = (ptr, location) => {
      const s = info(ptr)
      return s
        ? '<a ' +
            (location?.status === 'exact' ? 'data-evidence-open ' : '') +
            'href="' +
            e(location?.href || s.href) +
            '">' +
            e(s.title) +
            '</a> · ' +
            e(s.citation)
        : '来源已不可用'
    }
    const archiveLink = (report, format) => '/api/research-projects' + url('bench-report', { report, format })
    function sourcePicker(allowAI) {
      return (
        '<fieldset data-source><legend>从已有资料选取来源</legend><label>资料类型<select data-kind>' +
        Object.entries(labels)
          .filter(([key]) => allowAI || !['ai', 'entity'].includes(key))
          .map(([key, name]) => '<option value="' + key + '">' + name + '</option>')
          .join('') +
        '</select></label>' +
        '<label>标题或名称<input data-term maxlength="120" type="search"></label>' +
        button('查找资料', 'data-search') +
        '<label>来源<select data-source-id required><option value="">请先查找</option></select></label>' +
        '<label data-passage-row hidden>原文段落编号<input data-passage placeholder="p1" maxlength="6"></label>' +
        button('核对来源', 'data-peek') +
        '<div data-source-preview aria-live="polite"></div></fieldset>'
      )
    }
    const plan = active
      ? '<form data-bench="bench-plan">' +
        label('theme', '主题', bench.theme, 160) +
        label('purpose', '研究目的', bench.purpose, 1600) +
        label('plan', '研究计划', bench.plan, 2400) +
        label('progress', '进度记录', bench.progress, 1200) +
        save('保存研究计划') +
        '</form>'
      : '<p>' + [bench.theme, bench.purpose, bench.plan, bench.progress].map(e).join('<br>') + '</p>'
    const materials = bench.materials ?? []
    const review =
      '<h4>项目关联资料</h4><ul>' +
      materials
        .map(
          (pointer, i) =>
            '<li>' +
            sourceLink(pointer) +
            ' ' +
            (active ? button('解除资料关联', 'data-detach-source="' + i + '"') : '') +
            '</li>',
        )
        .join('') +
      '</ul><h4>文献综述</h4><ul>' +
      bench.review
        .map(
          (item, index) =>
            '<li><p>' +
            sourceLink(item.source) +
            '</p>' +
            (info(item.source)?.version !== item.version
              ? '<p class="ref-error">综述来源已变化，请重新核对。</p>'
              : '') +
            '<p>' +
            [item.view, item.locator, item.relevance, item.evaluation].filter(Boolean).map(e).join('<br>') +
            '</p>' +
            (active ? button('移除综述记录', 'data-remove-review="' + index + '"') : '') +
            '</li>',
        )
        .join('') +
      '</ul>' +
      (active
        ? '<form data-bench="bench-review">' +
          sourcePicker(true) +
          label('view', '主要观点或待核查建议', '', 1000, true) +
          label('locator', '重要段落或引文位置', '', 240) +
          label('relevance', '与研究问题的关系', '', 700) +
          label('evaluation', '个人评价', '', 700) +
          save('保存综述条目') +
          '</form>'
        : '')

    const sides = { support: '支持证据', counter: '反面证据', background: '背景材料' }
    const counts = bench.hypotheses.flatMap((h) => h.evidence)
    const summary = Object.entries(sides)
      .map(
        ([side, label]) =>
          '<div><dt>' + label + '</dt><dd>' + counts.filter((ev) => ev.side === side).length + '</dd></div>',
      )
      .join('')
    const verified = (h) => h.evidence.every((ev) => positions[ev.id]?.href)
    const hypotheses = bench.hypotheses
      .map(
        (h) =>
          '<article class="ref-item"><h4>' +
          e(h.claim) +
          '</h4><p>' +
          (!verified(h) ? '来源需重新核对' : h.confirmed ? '本人已确认' : '待复核') +
          '</p>' +
          '<ul>' +
          h.evidence
            .map(
              (ev) =>
                '<li><p><strong>' +
                e(sides[ev.side] || '其他资料') +
                '</strong> · ' +
                sourceLink(ev.source, positions[ev.id]) +
                (ev.reading && positions[ev.id]?.href
                  ? ' · <a data-ev-run href="/humanities?run=' +
                    encodeURIComponent(ev.reading.source.id) +
                    '#pr-evidence">对读记录 · 引文 ' +
                    (ev.reading.index + 1) +
                    '</a>'
                  : '') +
                '</p>' +
                '<p data-proof-status class="' +
                (positions[ev.id]?.href ? 'muted' : 'ref-error') +
                '">' +
                e(evidenceStatus(positions[ev.id])) +
                '</p>' +
                '<p>' +
                [ev.locator, ev.quote && '「' + ev.quote + '」', ev.reason]
                  .filter(Boolean)
                  .map(e)
                  .join('<br>') +
                '</p>' +
                (active
                  ? button(
                      '移除此证据',
                      'data-remove-evidence="' + e(ev.id) + '" data-hypothesis="' + e(h.id) + '"',
                    )
                  : '') +
                '</li>',
            )
            .join('') +
          '</ul>' +
          (active
            ? '<details><summary>登记支持、反面或背景材料</summary><form data-bench="bench-evidence" data-hypothesis="' +
              e(h.id) +
              '">' +
              sourcePicker(false) +
              '<label>证据方向<select name="side"><option value="support">支持</option><option value="counter">反面</option><option value="background">背景</option></select></label>' +
              label('locator', '页码、章节或段落', '', 240) +
              label('quote', '逐字引文（原文段落必填）', '', 1200) +
              button('核对引文位置', 'data-check-quote') +
              '<div data-choices aria-live="polite"></div>' +
              label('reason', '这条材料如何影响判断', '', 1000, true) +
              save('登记证据') +
              '</form></details>' +
              '<form data-bench="bench-update-hypothesis" data-hypothesis="' +
              e(h.id) +
              '">' +
              label('judgment', '修正判断', h.revision, 1400) +
              '<label><input type="checkbox" name="confirmed" ' +
              (h.confirmed && verified(h) ? 'checked' : '') +
              '> 我确认此判断可以写入报告</label>' +
              save('保存修正判断') +
              button('删除初步判断', 'data-drop-hypothesis="' + e(h.id) + '"') +
              '</form>'
            : '<p>' + e(h.revision) + '</p>') +
          '</article>',
      )
      .join('')
    root.innerHTML =
      '<section class="hub-panel"><h2>独立研究工作台</h2><p role="status" data-bench-status tabindex="-1"></p><nav class="toolbar" aria-label="研究工作台相关资料">' +
      '<a href="#references">私人文献库</a><a href="/reading-notes">阅读笔记</a><a href="/humanities">数字人文</a><a href="' +
      e(graph) +
      '">私人知识图谱</a></nav>' +
      '<div class="proof-summary"><div><strong>证据记录</strong><p>此处的引文、判断和报告仅本人可见。背景材料不能单独支持判断。</p></div><dl>' +
      summary +
      '</dl></div>' +
      '<details open><summary>研究问题、计划与进度</summary><p>' +
      e(project.question || '请在项目信息中填写研究问题。') +
      '</p>' +
      plan +
      '<ul>' +
      entities
        .map(
          (entity) =>
            '<li><a href="/literature?entity=' +
            encodeURIComponent(entity.id) +
            '#relations">' +
            e(entity.title) +
            '</a> ' +
            (active ? button('解除关联', 'data-detach-entity="' + e(entity.id) + '"') : '') +
            '</li>',
        )
        .join('') +
      '</ul>' +
      '</details>' +
      '<details><summary>文献综述（' +
      bench.review.length +
      '）</summary>' +
      review +
      '</details>' +
      '<details><summary>AI 研究助手</summary><p>用已有材料拆解问题、检索与整理资料、总结文献、比较观点或辅助报告。请求前可核对发送的材料，完成后由你审核。</p>' +
      (active
        ? '<label>AI 任务<select data-ai-mode><option value="questions">拆解问题</option><option value="literature">整理资料</option><option value="summary">总结文献</option><option value="synthesis">比较观点</option><option value="report">辅助撰写报告</option></select></label>' +
          button('用当前问题创建 AI 任务', 'data-bench-ai')
        : '') +
      '<p><a href="#deep-research">打开已有 AI 研究任务</a></p></details>' +
      '<details><summary>假设与证据（' +
      bench.hypotheses.length +
      '）</summary>' +
      hypotheses +
      (active
        ? '<form data-bench="bench-hypothesis">' +
          label('claim', '初步判断', '', 1000, true) +
          save('新增判断') +
          '</form>'
        : '') +
      '</details>' +
      '<details><summary>研究报告与归档（' +
      bench.reports.length +
      '）</summary>' +
      (active
        ? '<form data-bench="bench-draft">' +
          label('background', '研究背景', bench.draft.background, 2400) +
          label('method', '分析过程', bench.draft.method, 2400) +
          label('limitations', '不足与局限', bench.draft.limitations, 1800) +
          label('conclusion', '结论', bench.draft.conclusion, 2400) +
          save('保存报告草稿') +
          '</form>' +
          button('从已确认判断生成并归档报告', 'data-archive')
        : '') +
      '<ul>' +
      bench.reports
        .map(
          (r) =>
            '<li>' +
            e(r.at.slice(0, 10)) +
            ' · ' +
            e(r.report.title) +
            ' · ' +
            (r.sources == null ? '旧版，无完整来源清单' : e(r.sources) + ' 份来源') +
            ' · ' +
            button('查看报告', 'data-report="' + e(r.id) + '"') +
            button('复核来源', 'data-report-check="' + e(r.id) + '"') +
            '<span role="status" data-check-status></span>' +
            ' <a href="/literature?' +
            e(new URLSearchParams({ trainKind: 'report', trainId: r.id, trainVersion: r.at }).toString()) +
            '#training-source">用报告做训练</a> · <a href="' +
            e(archiveLink(r.id, 'docx')) +
            '">DOCX</a> · <a href="' +
            e(archiveLink(r.id, 'markdown')) +
            '">Markdown</a> · <a target="_blank" rel="noopener" href="' +
            e(archiveLink(r.id, 'print')) +
            '">打印或保存 PDF</a></li>',
        )
        .join('') +
      '</ul><div data-report-body></div></details></section>'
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
        body.innerHTML =
          '<h3>' +
          e(r.report.title) +
          '</h3>' +
          r.report.sections
            .map(
              (s) =>
                '<section><h4>' +
                e(s.heading) +
                '</h4>' +
                s.paragraphs.map((p) => '<p>' + e(p).replaceAll('\n', '<br>') + '</p>').join('') +
                '</section>',
            )
            .join('') +
          '<ul>' +
          (r.links || [])
            .map((link) => '<li><a href="' + e(link.href) + '">' + e(link.title) + '</a></li>')
            .join('') +
          '</ul>'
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
function evidenceStatus(p) {
  if (!p) return ''
  if (p.status === 'exact') return '已定位 · UTF-16 [' + p.span.start + ', ' + p.span.end + ')'
  if (p.status === 'linked') return '已核对来源版本'
  return (
    {
      missing: '来源或原句已无法找到。旧引文保留，请查回原件。',
      candidate: '内容已更新，新版有一处候选，请核对后手动重新登记。',
      ambiguous: '有 ' + (p.count || '多') + ' 处可能匹配，须人工重新定位。',
      invalid: '来源版本已变化，须人工核对。',
    }[p.status] || '请核对引文。'
  )
}
