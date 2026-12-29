'use strict'
const MistakeReview = (() => {
  const e = (value) => Hub.e(value)
  const clone = (x) => JSON.parse(JSON.stringify(x))
  const idOk = (id) => typeof id === 'string' && /^[a-zA-Z0-9_-]{1,90}$/.test(id)
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
  let active = null
  const current = (s) =>
    !!s &&
    s === active &&
    s.user === PublicApp.session.userId &&
    s.token === Hub.routeToken &&
    StudySession.current() &&
    s.slot.current()
  function evaluate(p, answers) {
    return StudyScoring.reviewScore(p.entries, answers, p.packet?.subject)
  }
  function packet(p) {
    return { subject: p.packet.subject, blocks: [{ questions: p.entries.map((entry) => entry.question) }] }
  }
  function decode(value, record) {
    if (
      !value ||
      value.version !== 1 ||
      value.parentId !== record.id ||
      typeof value.reflection !== 'string' ||
      value.reflection.length > 40000 ||
      !Number.isSafeInteger(value.revision) ||
      value.revision < 1
    )
      throw Error()
    evaluate(record.payload, value.answers)
    if (value.pending) {
      const intent = value.pending,
        body = intent.payload
      if (
        !idOk(intent.id) ||
        body.scoringVersion !== StudyScoring.scoringVersion ||
        body.schema !== 1 ||
        !Number.isFinite(Date.parse(body.reviewedAt)) ||
        !intent.id.startsWith('review-attempt-') ||
        intent.schoolId !== record.schoolId ||
        typeof intent.title !== 'string' ||
        body.parentId !== record.id ||
        body.reviewVersion !== 1 ||
        !same(body.packet, packet(record.payload))
      )
        throw Error()
      const stats = evaluate(record.payload, body.answers)
      if (
        !stats.answered ||
        stats.answered !== body.answered ||
        stats.correct !== body.correct ||
        stats.total !== body.total
      )
        throw Error()
    }
    return value
  }
  function attach(ui, record, retry) {
    const user = PublicApp.session.userId,
      token = Hub.routeToken
    if (!user || !StudySession.current() || !record || record.kind !== 'error-set' || !idOk(record.id))
      return false
    const p = record.payload
    evaluate(p, {})
    if (!p.packet || (p.reflection !== undefined && typeof p.reflection !== 'string'))
      throw Error('旧记录格式需要核对。')
    const slot = DraftSlot.open('hz-review-v1:' + encodeURIComponent(user) + ':' + record.id, (v) =>
      decode(v, record),
    )
    const old = slot.value
    active = {
      ui,
      user,
      token,
      slot,
      record,
      reflection: old?.reflection ?? p.reflection ?? '',
      revision: old && old.reflection !== (p.reflection || '') ? old.revision : record.revision,
      pending: old?.pending || null,
      latest: null,
    }
    ui.record = record
    ui.reviewMeta = null
    ui.redoAnswers = old?.answers || {}
    ui.redo = !!(retry || active.pending || old?.redo)
    return true
  }
  function checkpoint() {
    const s = active
    if (!current(s)) return
    const answers = s.ui.redoAnswers
    if (!s.pending && !Object.keys(answers).length && s.reflection === (s.record.payload.reflection || ''))
      s.slot.clear()
    else
      s.slot.write({
        version: 1,
        parentId: s.record.id,
        revision: s.revision,
        reflection: s.reflection,
        answers,
        pending: s.pending,
        redo: s.ui.redo,
      })
    display()
  }
  function display() {
    const s = active
    if (!current(s)) return
    const label = $('#review-warning')
    if (label)
      label.textContent = [
        s.slot.warning,
        s.pending ? '上次交卷尚未确认。重试只发送当时的答案，后续修改保留。' : '',
        s.revision !== s.record.revision ? '云端复盘有更新，本机内容可导出。' : '',
      ]
        .filter(Boolean)
        .join(' ')
    const submit = $('[data-flow="submit-redo"]')
    if (submit) {
      submit.disabled = !!s.sending
      submit.textContent = s.sending ? '正在确认…' : s.pending ? '重试上次提交' : '核对并另存本轮复习'
    }
    const conflict = $('#review-compare')
    if (conflict) {
      conflict.hidden = s.revision === s.record.revision
      if (!conflict.hidden)
        conflict.querySelector('blockquote').textContent = s.record.payload.reflection || '云端暂无复盘。'
    }
    const count = $('#review-progress')
    if (count)
      count.textContent =
        Object.values(s.ui.redoAnswers).filter((v) => v.trim()).length +
        ' / ' +
        s.record.payload.entries.length +
        ' 题已答'
  }
  async function submit() {
    const s = active
    if (!current(s) || Hub.busy || s.sending) return
    const r = s.record,
      p = r.payload,
      ui = s.ui
    const message = (text) => {
      if (current(s)) {
        const status = $('#mistake-redo-result')
        if (status) status.textContent = text
        else toast(text)
      }
    }
    if (!s.pending) {
      try {
        const answers = clone(ui.redoAnswers)
        const score = evaluate(p, answers)
        if (!score.answered) throw Error('请先完成至少一道复习题。')
        const payload = {
          schema: 1,
          reviewVersion: 1,
          scoringVersion: StudyScoring.scoringVersion,
          parentId: r.id,
          packet: packet(p),
          answers,
          correct: score.correct,
          total: score.total,
          answered: score.answered,
          reviewedAt: new Date().toISOString(),
        }
        s.pending = {
          id: Hub.id('review-attempt'),
          schoolId: r.schoolId,
          title: (p.packet.title === '错题复习' ? p.packet.title : p.packet.title + ' · 错题复习').slice(
            0,
            175,
          ),
          payload,
        }
      } catch (error) {
        message(error.message)
        return
      }
    }
    const intent = s.pending
    s.sending = true
    Hub.busy = true
    checkpoint()
    try {
      const meta = await Hub.store('review-attempt', intent.schoolId, intent.title, intent.payload, {
        id: intent.id,
        revision: 0,
      })
      if (!current(s)) return
      if (meta.id !== intent.id || meta.revision !== 1) throw Error('本轮回执不匹配，请核对云端档案。')
      s.pending = null
      const fresh = same(ui.redoAnswers, intent.payload.answers)
      if (fresh) ui.redoAnswers = {}
      s.latest = meta
      checkpoint()
      if (fresh && ui.redo) navigate('attempt/' + meta.id)
      else {
        message('上一轮已保存。本页新作答会另存一轮。')
        const link = $('#review-latest')
        if (link) {
          link.href = '#attempt/' + meta.id
          link.hidden = false
        }
      }
    } catch (error) {
      if (current(s)) {
        if ([400, 404, 409, 413].includes(error.status)) s.pending = null
        message('本轮尚未确认。' + error.message)
      }
    } finally {
      Hub.busy = false
      s.sending = false
      checkpointIfActive(s)
    }
  }
  function checkpointIfActive(s) {
    if (current(s)) checkpoint()
  }
  async function reflect() {
    const s = active
    if (!current(s) || s.saving || Hub.busy) return
    const label = $('#mistake-reflection-status'),
      draft = $('#mistake-reflection')
    if (!label || !draft) return
    s.reflection = draft.value
    const original = s.record
    const payload = { ...original.payload, reflection: s.reflection }
    const here = () => current(s) && label === $('#mistake-reflection-status')
    if (s.reflection === (original.payload.reflection || '')) s.revision = original.revision
    if (s.revision !== original.revision) {
      label.textContent = '云端版本已变化。保留本机复盘，请先导出并对照。'
      return
    }
    if (s.reflection === (original.payload.reflection || '')) {
      label.textContent = '当前复盘已保存。'
      return
    }
    checkpoint()
    s.saving = true
    label.textContent = '正在保存复盘…'
    try {
      const meta = await Hub.store('error-set', original.schoolId, original.title, payload, original)
      if (!current(s)) return
      s.revision = meta.revision
      s.ui.record = s.record = { ...original, ...meta, payload }
      if (here())
        label.textContent =
          s.reflection === payload.reflection
            ? '复盘已保存，初答未变。'
            : '已保存上一版，最近修改保留在本机。'
    } catch (error) {
      if (here() && error.status === 409) {
        try {
          const latest = await Hub.api('?id=' + encodeURIComponent(original.id))
          if (
            current(s) &&
            latest.kind === 'error-set' &&
            latest.id === original.id &&
            same(latest.payload.entries, original.payload.entries)
          ) {
            s.ui.record = s.record = latest
            if (s.reflection === (latest.payload.reflection || '')) s.revision = latest.revision
          }
        } catch {}
      }
      if (here())
        label.textContent =
          s.revision === s.record.revision && s.reflection === (s.record.payload.reflection || '')
            ? '当前复盘已保存。'
            : error.message
    } finally {
      s.saving = false
      checkpointIfActive(s)
    }
  }

  function reconcile() {
    const s = active
    if (!current(s) || s.saving || s.revision === s.record.revision) return
    s.revision = s.record.revision
    checkpoint()
    const label = $('#mistake-reflection-status')
    if (label) label.textContent = '已核对当前云端版本，编辑后点保存复盘。'
  }
  function answerPage(record) {
    const p = record.payload
    if (!idOk(p.parentId)) throw Error('原错题档案编号不完整。')
    const questions = p.packet?.blocks?.flatMap((block) => block.questions || []) || []
    const head = `<header class="exam-header"><div><h1>本轮复习记录</h1><div class="meta">${e(record.title)} · ${e(Hub.dateText(record.createdAt, true))}</div></div></header>`
    const links = `<div class="toolbar"><a class="btn primary" href="#mistake/${e(p.parentId)}/redo">再练一轮</a><a class="btn secondary" href="#mistake/${e(p.parentId)}">首次记录与解析</a><a class="text-link" href="/?reviewError=${encodeURIComponent(p.parentId)}#today">安排复习</a></div>`
    let body = ''
    try {
      const score = StudyScoring.reviewScore(
        questions.map((q) => ({ qid: q.id, question: q })),
        p.answers,
        p.packet.subject,
      )
      const legacy = p.reviewVersion === undefined
      const excluded =
        legacy && !p.packet.subject && questions.some((q) => ['fill', 'order'].includes(q.kind))
      const summary = excluded
        ? '旧复习快照缺少科目。原始作答可查，请返回原题核实填空或排序结果。'
        : '答对 ' + score.correct + ' · 答错 ' + score.wrong + ' · 未答 ' + score.unanswered
      body = `<p class="review-summary">${e(summary)}</p><p class="hub-form-note">已交卷，以下为本轮保存的题目和答案。再次练习会另建记录。</p>
      ${questions
        .map((q, index) => {
          const row = score.details[index],
            answer = String(p.answers[row.id] || '').trim()
          const choices = Array.isArray(q.options)
            ? q.options
                .map(
                  (option, i) =>
                    `<li>${e('ABCD'[i])} · ${Hub.safeRich(q.optionsHtml?.[i] || e(option))}</li>`,
                )
                .join('')
            : q.paragraphs
              ? Object.entries(q.paragraphs)
                  .map(([k, v]) => '<li>' + e(k) + ' · ' + e(v) + '</li>')
                  .join('')
              : ''
          return `<article class="hub-panel flow-space"><div class="review-head"><h2>第 ${e(row.id)} 题</h2><strong>${!answer ? '未答' : excluded ? '待核对' : row.result ? '正确' : '待订正'}</strong></div><p>${Hub.safeRich(q.stemHtml || e(q.stem))}</p>
            ${choices ? '<ul>' + choices + '</ul>' : ''}
            <p>本轮作答 · ${e(answer || '未答')}</p>
            <p>参考答案 · ${e(Array.isArray(q.accepted) ? q.accepted.join(' / ') : q.answer)}</p>
            <p>${Hub.safeRich(q.analysisHtml || e(q.analysis))}</p></article>`
        })
        .join('')}`
    } catch {
      body = '<p class="notice">旧快照结构不足以重新核对，已保留原件。可导出档案或返回原错题组。</p>'
    }
    $('#screen').innerHTML =
      `<div class="review-sheet"><a class="back-link" href="#saved">← 学习档案</a>${head}${links}<button class="text-link" id="review-file">导出本轮原件</button>${body}</div>`
    const owner = PublicApp.session.userId,
      token = Hub.routeToken
    $('#review-file').onclick = () => {
      if (token === Hub.routeToken && owner === PublicApp.session.userId && StudySession.current())
        Hub.download('复习记录.json', JSON.stringify(record, null, 2), 'application/json')
    }
    Hub.attemptContext(record.id)
  }
  function tools() {
    const s = active
    if (!current(s)) return ''
    return `<div class="review-head"><span id="review-progress"></span>
      <button class="text-link" data-flow="review-local">导出本机复习草稿</button>
      ${s.slot.blocked ? '<button class="text-link" data-flow="review-original">导出本机原件</button>' : ''}
      <a id="review-latest" class="text-link" ${s.latest ? 'href="#attempt/' + e(s.latest.id) + '"' : 'hidden'}>打开已保存的上一轮</a>
     </div><div id="review-warning" role="status"></div><aside id="review-compare" hidden><b>云端复盘</b><blockquote></blockquote><button type="button" class="btn secondary" data-flow="review-compare">已对照，用当前云端版本作为保存基准</button></aside>`
  }
  function exportDraft(raw) {
    const s = active
    if (!current(s)) return
    const data = raw
      ? s.slot.original
      : JSON.stringify(
          { parentId: s.record.id, answers: s.ui.redoAnswers, reflection: s.reflection, pending: s.pending },
          null,
          2,
        )
    if (data)
      Hub.download('复习草稿.' + (raw ? 'txt' : 'json'), data, raw ? 'text/plain' : 'application/json')
  }
  function note(text) {
    if (current(active)) {
      active.reflection = text
      checkpoint()
    }
  }
  function reflection() {
    return current(active) ? active.reflection : ''
  }
  return Object.freeze({
    reconcile,
    answerPage,
    tools,
    exportDraft,
    attach,
    submit,
    reflect,
    checkpoint,
    note,
    reflection,
    display,
  })
})()
