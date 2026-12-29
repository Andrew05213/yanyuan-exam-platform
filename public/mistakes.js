'use strict'
const MistakeUI = {
  packet: null,
  sourceKey: '',
  sourceEpoch: 0,
  record: null,
  currentAnalysis: null,
  redo: false,
  redoAnswers: {},
  reviewMeta: null,
  entries: [],
  init() {},
  fromLegacy(p) {
    return {
      schema: 1,
      kind: 'written',
      id: 'base-' + p.id,
      sourceVersion: p.version,
      schoolId: 'pku',
      schoolName: '北京大学 · 原有模拟卷A',
      subject: p.subject,
      title: p.title,
      count: p.count,
      totalPoints: 100,
      minutes: 60,
      blocks: p.sections.flatMap((s) =>
        s.blocks.map((b) => ({
          ...WorkflowEngine.clone(b),
          questions: b.questions.map((q) => ({
            ...WorkflowEngine.clone(q),
            kind: 'mc',
            sourceId: p.id + ':' + q.id,
          })),
        })),
      ),
      note: '原有三科卷快录，参考答案随原卷版本保留。',
    }
  },
  renderHome() {
    const selected = this.sourceKey || 'base:' + bank.papers[0].id
    MistakeLibrary.render(this, selected)
    const corrections = StudyFlow.corrections()
    if (corrections.length) {
      const recent = document.createElement('section')
      recent.className = 'hub-panel flow-space'
      recent.innerHTML =
        '<h2>本机近期订正</h2>' +
        corrections
          .map(
            (row) =>
              `<p><a class="text-link" href="#attempt/${StudyFlow.e(row.attempt)}/q/${row.question}">${StudyFlow.e(row.title)} · 第 ${row.question} 题</a> · ${row.correct ? '本次答对' : '待再练'}</p>`,
          )
          .join('')
      $('#screen').querySelector('.page-heading').after(recent)
    }
    this.subjective = []
    this.loadSources(selected)
    this.search()
    this.loadSubjective()
  },
  async loadSubjective() {
    const box = $('#subjective-review-list'),
      owner = PublicApp.session.userId,
      token = Hub.routeToken
    if (!box) return
    box.textContent = '正在读取复习建议…'
    try {
      const r = await StudySession.request('/api/subjective-review', {
          credentials: 'same-origin',
          cache: 'no-store',
        }),
        data = await r.json()
      if (!r.ok) throw Error(data.error || '读取失败')
      if (
        $('#subjective-review-list') !== box ||
        Hub.routeToken !== token ||
        PublicApp.session.userId !== owner
      )
        return
      this.subjective = data.items
      box.innerHTML =
        (data.items.length
          ? data.items
              .map(
                (item, index) =>
                  `<article class="flow-paragraph-note"><strong>${StudyFlow.e(item.kind === 'essay' ? '作文' : '口语')} · ${StudyFlow.e(item.title)}</strong><p>${StudyFlow.e(item.focus)}</p><div class="toolbar"><a class="text-link" href="#${item.kind === 'essay' ? 'essay' : 'attempt'}/${StudyFlow.e(item.id)}">查看原始档案</a><button type="button" class="btn secondary" data-flow="subjective-plan" data-index="${index}">加入今日任务草稿</button>${item.kind === 'essay' || item.language === 'English' ? `<button type="button" class="btn secondary" data-flow="subjective-practice" data-index="${index}">准备专项题</button>` : ''}</div></article>`,
              )
              .join('')
          : '<p>尚无已保存的改进建议；可先保存作文批改或口语复盘。</p>') +
        (data.truncated
          ? '<p class="hub-form-note">仅检查最近 100 份作文及口语档案，其余请在原模块查看。</p>'
          : '')
    } catch (e) {
      if (
        $('#subjective-review-list') === box &&
        Hub.routeToken === token &&
        PublicApp.session.userId === owner
      )
        box.textContent = '读取失败：' + e.message
    }
  },
  async loadSources(selected) {
    return MistakeLibrary.loadSources(this, selected)
  },
  async selectSource(key) {
    const token = Hub.routeToken,
      owner = PublicApp.session.userId,
      live = () => token === Hub.routeToken && owner === PublicApp.session.userId && StudySession.current()
    const epoch = ++this.sourceEpoch,
      current = this.packet
    this.packet = null
    this.sourceKey = key
    try {
      let packet
      if (key.startsWith('base:')) {
        const p = bank.papers.find((p) => p.id === key.slice(5))
        if (!p) throw Error('原卷不存在')
        packet = this.fromLegacy(p)
      } else if (key.startsWith('cloud:')) {
        const r = await Hub.api('?id=' + encodeURIComponent(key.slice(6)))
        if (epoch !== this.sourceEpoch || !live()) return
        if (r.id !== key.slice(6) || r.kind !== 'packet') throw Error('请选择自己的训练卷。')
        Hub.validatePacket(r.payload)
        if (r.payload.kind !== 'written') throw Error('请选择笔试训练卷。')
        packet = r.payload
      } else if (key.startsWith('current:') && current) packet = current
      else throw Error('无效的试卷来源')
      if (epoch !== this.sourceEpoch || !live()) return
      this.packet = packet
      if ($('#mistake-source-note'))
        $('#mistake-source-note').textContent = packet.title + ' · ' + packet.count + '题'
    } catch (e) {
      if (epoch !== this.sourceEpoch || !live()) return
      this.packet = null
      if ($('#mistake-source-note')) $('#mistake-source-note').textContent = e.message
    }
  },
  fromPacket(packet) {
    this.packet = WorkflowEngine.clone(packet)
    this.sourceKey = 'current:' + packet.id
    navigate('mistakes')
  },
  fingerprint(text) {
    let a = 2166136261,
      b = 2246822507
    for (let i = 0; i < text.length; i++) {
      a = Math.imul(a ^ text.charCodeAt(i), 16777619)
      b = Math.imul(b ^ text.charCodeAt(i), 3266489909)
    }
    return (a >>> 0).toString(16).padStart(8, '0') + (b >>> 0).toString(16).padStart(8, '0')
  },

  context() {
    const owner = PublicApp.session.userId,
      token = Hub.routeToken
    return {
      owner,
      live: () =>
        !!owner &&
        owner === PublicApp.session.userId &&
        token === Hub.routeToken &&
        PublicApp.session.authenticated &&
        StudySession.current(),
    }
  },
  identity(p) {
    const { packet, entries } = p
    return JSON.stringify([
      p.fingerprint,
      packet.id,
      packet.sourceVersion,
      packet.schoolId,
      packet.subject,
      p.sourceAttemptId || null,
      entries.map((e) => [e.qid, e.sourceId, e.selected, e.correct, e.question, e.context || null]),
    ])
  },
  async persistGroup(payload, title, { owner, live }) {
    const key = this.identity(payload)
    const same = (record) =>
      record?.kind === 'error-set' &&
      record.schoolId === payload.packet.schoolId &&
      record.payload.fingerprint === payload.fingerprint &&
      this.identity(record.payload) === key
    const read = async (id) => {
      if (!live()) return
      try {
        const result = await Hub.api('?id=' + encodeURIComponent(id))
        if (live() && result?.id === id) return result
      } catch (error) {
        if (error.status !== 404 && error.message !== '档案不存在') throw error
      }
    }
    // Earlier clients used a site-wide key. Never replace another user's group,
    // silently attach a different edition, or migrate legacy records by rewriting.
    const legacy = await read('error-' + this.fingerprint(payload.fingerprint))
    if (same(legacy)) return { record: legacy, reused: true }
    if (!live()) return
    const digest = await crypto.subtle.digest(
      'SHA-256',
      new TextEncoder().encode(JSON.stringify([owner, key])),
    )
    const id =
      'error-v2-' + Array.from(new Uint8Array(digest), (n) => n.toString(16).padStart(2, '0')).join('')
    const previous = await read(id)
    if (!live()) return
    if (same(previous)) return { record: previous, reused: true }
    if (previous) throw Error('云端编号与题目快照不一致。请先核对原记录。')
    try {
      const receipt = await Hub.store('error-set', payload.packet.schoolId, title, payload, {
        id,
        revision: 0,
      })
      if (receipt.id !== id) throw Error('错题回执不一致。')
      return { record: { ...receipt, payload }, reused: false }
    } catch (error) {
      if (live() && (!error.status || [409, 502, 503, 504].includes(error.status))) {
        const saved = await read(id)
        if (same(saved)) return { record: saved, reused: true }
      }
      throw error
    }
  },
  async fromAttempt(record) {
    if (Hub.busy || !record || record.kind !== 'written-attempt' || record.payload?.packet?.schema !== 2)
      return
    const p = record.payload,
      packet = p.packet,
      score = WorkflowEngine.grade(packet, p.answers || {}, p.manualScores || {}, p.aiGrades || {}),
      wrong = new Set(score.details.filter((d) => d.status === '待订正').map((d) => Number(d.id)))
    const entries = []
    for (const block of packet.blocks)
      for (const q of block.questions) {
        if (!['mc', 'multiple', 'indefinite', 'fill', 'order'].includes(q.kind) || !wrong.has(Number(q.id)))
          continue
        entries.push({
          qid: q.id,
          sourceId: q.sourceId || packet.id + ':' + q.id,
          question: WorkflowEngine.clone(q),
          selected: String(p.answers[q.id] || ''),
          correct: ['mc', 'multiple', 'indefinite'].includes(q.kind)
            ? q.answer
            : (q.accepted || []).join(' / '),
          context: block.text
            ? {
                title: block.title,
                text: block.text,
                source: block.source,
                sourceUrl: block.sourceUrl,
                paragraphs: block.paragraphs,
              }
            : null,
        })
      }
    if (!entries.length) {
      toast('这次作答没有可归档的已答错客观题；未答和主观题可在原卷继续订正。')
      return
    }
    const parsed = {
        entries,
        reported: entries.length,
        consistent: [],
        unreported: packet.count - entries.length,
      },
      fingerprint =
        'attempt:' + record.id + '|' + JSON.stringify(entries.map((e) => [e.sourceId, e.selected]))
    const context = this.context()
    if (!context.live() || packet.schoolId !== record.schoolId) return
    const payload = {
      schema: 1,
      fingerprint,
      sourceAttemptId: record.id,
      packet: WorkflowEngine.clone(packet),
      entries: parsed.entries,
      reported: parsed.reported,
      consistent: parsed.consistent,
      unreported: parsed.unreported,
      reportedAt: new Date().toISOString(),
      reflection: '',
    }
    Hub.busy = true
    try {
      const saved = await this.persistGroup(payload, (packet.title + ' · 错题复习').slice(0, 170), context)
      if (!saved || !context.live()) return
      toast(saved.reused ? '已打开此前归档的错题。' : '已归档已答错的客观题。')
      location.hash = 'mistake/' + saved.record.id
    } catch (error) {
      if (context.live()) toast('错题未归档。' + error.message)
    } finally {
      Hub.busy = false
    }
  },

  async analyse() {
    if (Hub.busy) return
    if (!this.packet) {
      toast('请先选择试卷。')
      return
    }
    const context = this.context(),
      input = $('#mistake-input'),
      status = $('#mistake-status'),
      target = $('#mistake-quick-results'),
      button = $('#mistake-analyse')
    if (!context.live() || !input || !status || !target || !button) return
    const epoch = this.sourceEpoch,
      raw = input.value,
      packet = this.packet
    const live = () =>
      context.live() && input === $('#mistake-input') && epoch === this.sourceEpoch && raw === input.value
    let parsed
    target.innerHTML = ''
    try {
      parsed = WorkflowEngine.parseErrors(raw, packet)
    } catch (error) {
      status.textContent = error.message
      return
    }
    if (!parsed.entries.length) {
      status.textContent =
        '所报 ' +
        parsed.reported +
        ' 题与参考答案一致，未建立错题记录。其他 ' +
        parsed.unreported +
        ' 题未记录。'
      return
    }
    const fingerprint = packet.id + '|' + JSON.stringify(parsed.entries.map((e) => [e.sourceId, e.selected]))
    const payload = {
      schema: 1,
      fingerprint,
      packet: WorkflowEngine.clone(packet),
      entries: parsed.entries,
      reported: parsed.reported,
      consistent: parsed.consistent,
      unreported: parsed.unreported,
      reportedAt: new Date().toISOString(),
      reflection: '',
    }
    const tags = [...new Set(parsed.entries.map((e) => e.question.tag).filter(Boolean))].join(' / ')
    const title = [packet.title, tags, '错题 ' + parsed.entries.map((e) => e.qid).join(',')]
      .filter(Boolean)
      .join(' · ')
      .slice(0, 170)
    Hub.busy = true
    button.disabled = true
    status.textContent = '正在核对历史记录并保存题目快照…'
    try {
      const saved = await this.persistGroup(payload, title, context)
      if (!saved || !context.live() || input !== $('#mistake-input')) return
      if (!live()) {
        status.textContent = '上一组已归档，当前输入已保留。'
        this.search()
        return
      }
      this.record = saved.record
      toast(saved.reused ? '已打开同一组错题，首次记录保留。' : '错题分析与原卷快照已归档。')
      location.hash = 'mistake/' + this.record.id
    } catch (error) {
      if (!context.live() || input !== $('#mistake-input')) return
      status.textContent = '上一组未确认。' + error.message
      if (!live()) return
      target.innerHTML =
        '<button class="btn secondary" id="error-local-file">导出未确认的题目与解析</button>' +
        this.analysisHTML(payload, false)
      $('#error-local-file').onclick = () => {
        if (context.live())
          Hub.download('未确认的错题.json', JSON.stringify(payload, null, 2), 'application/json')
      }
    } finally {
      Hub.busy = false
      if (context.live() && button === $('#mistake-analyse')) button.disabled = false
    }
  },
  async search() {
    return MistakeLibrary.search(this)
  },
  async load(id, retry = false) {
    const token = ++Hub.routeToken,
      owner = PublicApp.session.userId
    const here = () =>
      token === Hub.routeToken && owner === PublicApp.session.userId && StudySession.current()
    $('#screen').innerHTML = '<div class="loading">正在读取错题与原卷快照…</div>'
    let r
    try {
      r = await Hub.api('?id=' + encodeURIComponent(id))
      if (!here()) return
      if (r.id !== id || !MistakeReview.attach(this, r, retry)) throw Error('未找到这组错题。')
      this.renderRecord()
    } catch (error) {
      if (!here()) return
      if (r?.id === id && r.kind === 'error-set') {
        $('#screen').innerHTML =
          '<a class="back-link" href="#mistakes">← 错题库</a><h1>请核对旧档案格式</h1><p>此记录暂时无法重新计分，已保留原卷和首次记录。</p><button type="button" class="btn secondary" id="review-source">导出档案原件</button>'
        $('#review-source').onclick = () => {
          if (here()) Hub.download('错题档案原件.json', JSON.stringify(r, null, 2), 'application/json')
        }
        return
      }
      Hub.errorPage(error.message)
    }
  },
  renderRecord() {
    const r = this.record,
      p = r.payload
    this.entries = p.entries
    $('#screen').innerHTML =
      `<a class="back-link" href="#mistakes">← 返回错题快录</a><header class="exam-header"><div><h1>错题分析与复习</h1><div class="meta">${StudyFlow.e(p.packet.title)} · 已报${StudyFlow.e(p.reported ?? p.entries.length)}题 · 错题${p.entries.length}题 · ${StudyFlow.e(p.unreported ?? '未知')}题未记录</div></div><span class="hub-cloud-state saved">✓ 首次报错已归档</span></header><div class="toolbar no-print"><a class="btn secondary" href="/?reviewError=${encodeURIComponent(r.id)}#today">安排下一次复习</a><button class="btn primary" data-flow="toggle-redo" aria-pressed="${this.redo}">${this.redo ? '返回首次选项与解析' : '遮住答案重做'}</button><button class="btn secondary" data-flow="export-errors">导出原题与分析</button><button class="btn secondary" data-flow="print-errors">打印 / 存为PDF</button></div>${p.consistent?.length ? `<div class="hub-form-note">第 ${StudyFlow.e(p.consistent.join('、'))} 题的所填选项与当前参考答案一致，未列入错题。</div>` : ''}${MistakeReview.tools()}${this.redo ? this.redoHTML(p) : this.analysisHTML(p, true)}<section class="hub-panel flow-space no-print"><h2>补充自己的错因与改进</h2><textarea class="flow-full-textarea" id="mistake-reflection" aria-label="个人复盘" maxlength="40000" rows="4">${StudyFlow.e(MistakeReview.reflection())}</textarea><button class="btn secondary flow-space" data-flow="save-error-reflection">保存复盘补充</button><span id="mistake-reflection-status" class="hub-form-note" role="status"></span></section>`
    MistakeReview.display()
  },
  analysisHTML(p, variants) {
    return p.entries
      .map((entry, index) => {
        const q = entry.question,
          attempt =
            typeof p.sourceAttemptId === 'string' && /^[A-Za-z0-9_-]{1,100}$/.test(p.sourceAttemptId)
              ? p.sourceAttemptId
              : '',
          qid = String(entry.qid),
          original =
            attempt && /^\d{1,6}$/.test(qid)
              ? `<a class="text-link no-print" href="#attempt/${encodeURIComponent(attempt)}/q/${qid}">返回原始作答中的这道题 ↗</a>`
              : ''
        if (['fill', 'order'].includes(q.kind))
          return `<article class="hub-panel flow-error-card flow-space"><div class="flow-error-heading"><span class="question-num">${StudyFlow.e(entry.qid)}</span><h2>${StudyFlow.e(q.tag || '知识点')}</h2></div>${original}<p>${Hub.safeRich(q.stemHtml || StudyFlow.e(q.stem))}</p>${entry.context ? `<details><summary>查看原材料</summary>${Hub.paragraphs(entry.context.text)}</details>` : ''}${
            q.paragraphs
              ? Object.entries(q.paragraphs)
                  .map(([k, v]) => `<p>${StudyFlow.e(k)} · ${StudyFlow.e(v)}</p>`)
                  .join('')
              : ''
          }<p>首次作答：${StudyFlow.e(entry.selected)}</p><p>参考答案：${StudyFlow.e(entry.correct)}</p><p>${StudyFlow.e(q.analysis || '')}</p></article>`
        const f = WorkflowEngine.feedback(entry, StudyFlow.data)
        return `<article class="hub-panel flow-error-card flow-space"><div class="flow-error-heading"><span class="question-num">${StudyFlow.e(entry.qid)}</span><h2>${StudyFlow.e(q.tag || '知识点')}</h2><span class="flow-error-choice">首次所填 ${StudyFlow.e(entry.selected)} → 参考 ${StudyFlow.e(entry.correct)}</span></div>${original}<div class="flow-question-source">${Hub.safeRich(q.stemHtml || StudyFlow.e(q.stem))}</div>${entry.context ? `<details class="flow-context"><summary>必要原文 · ${StudyFlow.e(entry.context.title)}</summary><div class="english-copy">${(entry.context.paragraphs || entry.context.text.split('\n\n')).map((t) => `<p>${Hub.safeRich(t)}</p>`).join('')}</div><div class="hub-source-note">${StudyFlow.e(entry.context.source || '')}${Hub.safeUrl(entry.context.sourceUrl) ? ` <a href="${StudyFlow.e(entry.context.sourceUrl)}" target="_blank" rel="noopener">原文 ↗</a>` : ''}</div></details>` : ''}<div class="flow-error-options">${q.options.map((o, i) => `<div class="${entry.correct.includes('ABCD'[i]) ? 'is-correct' : entry.selected.includes('ABCD'[i]) ? 'is-selected' : ''}"><b>${'ABCD'[i]}</b><span>${Hub.safeRich(q.optionsHtml?.[i] || StudyFlow.e(o))}</span><small>${entry.correct.includes('ABCD'[i]) ? '参考答案' : entry.selected.includes('ABCD'[i]) ? '首次所填' : ''}</small></div>`).join('')}</div><div class="flow-feedback-grid"><section><h3>定位 / 规则依据</h3><div>${Hub.safeRich(q.analysisHtml || StudyFlow.e(q.analysis))}</div><h3>所填项的差别</h3><p>${StudyFlow.e(f.optionAnalysis)}</p></section><section><h3>下一次怎样判断</h3><ol>${f.method.map((m) => `<li>${StudyFlow.e(m)}</li>`).join('')}</ol><h3>本题知识点 / 语料</h3><ul>${f.learningPoints.map((m) => `<li>${StudyFlow.e(m)}</li>`).join('')}</ul></section></div>${variants ? `<button class="btn secondary no-print" data-flow="error-variant" data-entry="${index}">生成同知识点练习 ↗</button>` : ''}</article>`
      })
      .join('')
  },
  redoHTML(p) {
    return `<div class="notice">本轮为复习，首次作答与记录会保留。只核对这组已报告题。</div>${p.entries
      .map(
        (e) =>
          `<article class="question" aria-label="第 ${StudyFlow.e(e.qid)} 题"><div class="question-head"><span class="question-num">${StudyFlow.e(e.qid)}</span><div class="question-stem">${Hub.safeRich(e.question.stemHtml || StudyFlow.e(e.question.stem))}</div></div>${e.context ? `<details class="flow-context"><summary>查看原文</summary><div class="english-copy">${Hub.paragraphs(e.context.text)}</div></details>` : ''}${
            ['fill', 'order'].includes(e.question.kind)
              ? `${
                  e.question.paragraphs
                    ? Object.entries(e.question.paragraphs)
                        .map(([k, v]) => `<p>${StudyFlow.e(k)} · ${StudyFlow.e(v)}</p>`)
                        .join('')
                    : ''
                }<label>本次答案<input maxlength="40000" type="text" data-redo-answer="${StudyFlow.e(e.qid)}" value="${StudyFlow.e(this.redoAnswers[e.qid] || '')}"></label>`
              : `<div class="options">${e.question.options.map((o, i) => `<label class="option"><input type="${['multiple', 'indefinite'].includes(e.question.kind) ? 'checkbox' : 'radio'}" name="redo-${StudyFlow.e(e.qid)}" data-redo-answer="${StudyFlow.e(e.qid)}" value="${'ABCD'[i]}" ${(this.redoAnswers[e.qid] || '').includes('ABCD'[i]) ? 'checked' : ''}><span class="option-letter">${'ABCD'[i]}</span>${Hub.safeRich(e.question.optionsHtml?.[i] || StudyFlow.e(o))}</label>`).join('')}</div>`
          }</article>`,
      )
      .join(
        '',
      )}<button class="btn primary no-print" data-flow="submit-redo">核对并另存本轮复习</button><div id="mistake-redo-result" class="hub-form-note" role="status"></div>`
  },
  async submitRedo() {
    return MistakeReview.submit()
  },
  markdown(p) {
    let out = `# ${p.packet.title} · 错题整理\n\n首次报错 ${p.entries.length} 题；其他未报告题不推定成绩。\n\n`
    for (const e of p.entries) {
      const f = ['fill', 'order'].includes(e.question.kind)
        ? { optionAnalysis: '请核对答案与解析。', method: [], learningPoints: [] }
        : WorkflowEngine.feedback(e, StudyFlow.data)
      out += `## 第${e.qid}题 · ${e.question.tag}\n\n${e.question.stem}\n\n${(e.question.options || []).map((o, i) => 'ABCD'[i] + '. ' + o).join('\n\n')}\n\n首次作答：${e.selected}\n\n参考答案：${e.correct}\n\n依据：${e.question.analysis}\n\n选项分析：${f.optionAnalysis}\n\n方法：${f.method.join('；')}\n\n语料：${f.learningPoints.join('；')}\n\n`
      if (e.context) out += `原文：${e.context.source || ''}\n\n${e.context.text}\n\n`
    }
    out += '\n## 个人复盘\n\n' + (p.reflection || '')
    return out
  },
  async makeVariant(index) {
    const entry = this.record.payload.entries[index]
    if (!entry) return
    let question = WorkflowEngine.variant(entry),
      label = '规则编制的同知识点变式'
    if (!question) {
      const candidates = HubEngine.writtenUnits(bank, Hub.data)
        .filter((b) => !b.text)
        .flatMap((b) => b.questions)
        .filter((q) => q.tag === entry.question.tag && q.sourceId !== entry.sourceId)
      if (!candidates.length) {
        toast('当前尚无这一知识点的可用变式，首次题目与解析已保留。')
        return
      }
      question = { ...WorkflowEngine.clone(HubEngine.sample(candidates, 1)[0]), kind: 'mc' }
      label = '从题库抽取的同标签巩固题'
    }
    question = { ...question, id: 1, points: 100 }
    const p = this.record.payload.packet
    const packet = {
      schema: 1,
      kind: 'written',
      schoolId: this.record.schoolId,
      schoolName: p.schoolName,
      subject: p.subject,
      title: Hub.schoolById(this.record.schoolId).short + ' · ' + entry.question.tag + '巩固练习',
      count: 1,
      minutes: 10,
      totalPoints: 100,
      createdAt: new Date().toISOString(),
      blocks: [
        {
          type: p.subject === '数学' ? 'math' : 'grammar',
          title: '同知识点训练',
          source: label,
          text: '',
          paragraphs: [],
          questions: [question],
        },
      ],
      note: label + '。非官方真题；本练习单题折合100分，复习成绩单列。',
    }
    await Hub.createPacket(packet)
  },
  async click(action, button) {
    if (action === 'refresh-subjective') await this.loadSubjective()
    if (action === 'subjective-plan' || action === 'subjective-practice') {
      const item = this.subjective?.[Number(button.dataset.index)]
      if (!item) return
      if (action === 'subjective-plan') {
        ReportPractice.suggestion = {
          title: ((item.kind === 'essay' ? '作文复习 · ' : '口语训练 · ') + item.focus).slice(0, 200),
          minutes: 15,
        }
        navigate('today')
      } else
        AIStudio.prepareReview({
          focus: item.focus,
          topic: item.kind === 'essay' ? '英语写作表达训练' : '英语口语相关书面表达',
          type: item.kind === 'essay' ? 'writing' : 'correction',
        })
    }
    if (action === 'analyse-errors') await this.analyse()
    if (action === 'search-errors') await this.search()
    if (action === 'toggle-redo') {
      this.redo = !this.redo
      history.replaceState(
        null,
        '',
        location.pathname + location.search + '#mistake/' + this.record.id + (this.redo ? '/redo' : ''),
      )
      MistakeReview.checkpoint()
      this.renderRecord()
      const focus = $('[data-flow="toggle-redo"]')
      focus?.focus({ preventScroll: true })
    }
    if (action === 'submit-redo') await this.submitRedo()
    if (action === 'error-variant') await this.makeVariant(Number(button.dataset.entry))
    if (action === 'export-errors')
      Hub.download(
        '错题整理_' + this.record.id + '.md',
        this.markdown({ ...this.record.payload, reflection: MistakeReview.reflection() }),
        'text/markdown;charset=utf-8',
      )
    if (action === 'print-errors') window.print()
    if (action === 'save-error-reflection') await MistakeReview.reflect()
    if (action === 'review-local' || action === 'review-original')
      MistakeReview.exportDraft(action === 'review-original')
    if (action === 'review-compare') MistakeReview.reconcile()
  },
  change(event) {
    if (event.target.id === 'mistake-source') this.selectSource(event.target.value)
    if (event.target.hasAttribute('data-redo-answer')) {
      const el = event.target,
        id = el.dataset.redoAnswer
      const value =
        el.type === 'checkbox'
          ? Array.from(el.closest('.options').querySelectorAll('input:checked'), (box) => box.value)
              .sort()
              .join('')
          : el.value
      if (value) this.redoAnswers[id] = value
      else delete this.redoAnswers[id]
      MistakeReview.checkpoint()
    }
  },
  input(event) {
    if (event.target.id === 'mistake-reflection') MistakeReview.note(event.target.value)
    if (event.target.hasAttribute('data-redo-answer') && event.target.type === 'text') this.change(event)
  },
}
