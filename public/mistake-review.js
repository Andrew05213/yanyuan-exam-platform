'use strict'
const MistakeReview = (() => {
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
      mounted: false,
      result: '',
      reflectionStatus: '',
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
  function mount() {
    if (!current(active)) return
    active.mounted = true
    display()
  }
  function display() {
    const s = active
    if (!current(s) || !s.mounted) return
    const { ui, record } = s
    const conflict = s.revision !== record.revision
    const warning = [
      s.slot.warning,
      s.pending ? '上次交卷尚未确认。重试只发送当时的答案，后续修改保留。' : '',
      conflict ? '云端复盘有更新，本机内容可导出。' : '',
    ].filter(Boolean).join(' ')
    StudyHome.show($('#screen'), StudyProgress.MistakeRecord, {
      key: s.token + ':' + record.id,
      id: record.id,
      snapshot: record.payload,
      feedback: entry => WorkflowEngine.feedback(entry, StudyFlow.data),
      redo: ui.redo,
      answers: { ...ui.redoAnswers },
      warning,
      cloud: conflict ? record.payload.reflection || '云端暂无复盘。' : undefined,
      blocked: s.slot.blocked,
      sending: !!s.sending,
      pending: !!s.pending,
      latest: s.latest?.id,
      result: s.result,
      reflection: s.reflection,
      reflectionStatus: s.reflectionStatus,
      saving: !!s.saving,
      onAction: (action, index) => current(s) && ui.act(action, index),
      onAnswer: (id, value) => current(s) && ui.answer(id, value),
      onNote: value => current(s) && note(value),
    })
  }
  async function submit() {
    const s = active
    if (!current(s) || Hub.busy || s.sending) return
    const r = s.record,
      p = r.payload,
      ui = s.ui
    const message = (text) => {
      if (!current(s)) return
      s.result = text
      if (ui.redo) display()
      else toast(text)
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
    const draft = $('#mistake-reflection')
    if (!draft) return
    s.reflection = draft.value
    const original = s.record
    const payload = { ...original.payload, reflection: s.reflection }
    const here = () => current(s) && draft === $('#mistake-reflection')
    const status = text => {
      s.reflectionStatus = text
      if (here()) display()
    }
    if (s.reflection === (original.payload.reflection || '')) s.revision = original.revision
    if (s.revision !== original.revision) {
      status('云端版本已变化。保留本机复盘，请先导出并对照。')
      return
    }
    if (s.reflection === (original.payload.reflection || '')) {
      status('当前复盘已保存。')
      return
    }
    checkpoint()
    s.saving = true
    status('正在保存复盘…')
    try {
      const meta = await Hub.store('error-set', original.schoolId, original.title, payload, original)
      if (!current(s)) return
      s.revision = meta.revision
      s.ui.record = s.record = { ...original, ...meta, payload }
      if (here())
        s.reflectionStatus =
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
        s.reflectionStatus =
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
    s.reflectionStatus = '已核对当前云端版本，编辑后点保存复盘。'
    checkpoint()
  }
  function answerPage(record) {
    const p = record.payload
    if (!idOk(p.parentId)) throw Error('原错题档案编号不完整。')
    const owner = PublicApp.session.userId,
      token = Hub.routeToken
    const props = {
      title: record.title,
      date: Hub.dateText(record.createdAt, true),
      parent: p.parentId,
      questions: [],
      onDownload: () => {
        if (token === Hub.routeToken && owner === PublicApp.session.userId && StudySession.current())
          Hub.download('复习记录.json', JSON.stringify(record, null, 2), 'application/json')
      },
    }
    try {
      const questions = p.packet?.blocks?.flatMap(block => block.questions || []) || []
      const score = StudyScoring.reviewScore(
        questions.map(q => ({ qid: q.id, question: q })), p.answers, p.packet.subject,
      )
      const excluded = p.reviewVersion === undefined && !p.packet.subject &&
        questions.some(q => ['fill', 'order'].includes(q.kind))
      props.questions = questions.map((q, index) => {
        const row = score.details[index], answer = String(p.answers[row.id] || '').trim()
        const outcome = !answer ? '未答' : excluded ? '待核对' : row.result ? '正确' : '待订正'
        return { q, id: row.id, answer, outcome }
      })
      props.summary = excluded
        ? '旧复习快照缺少科目。原始作答可查，请返回原题核实填空或排序结果。'
        : '答对 ' + score.correct + ' · 答错 ' + score.wrong + ' · 未答 ' + score.unanswered
    } catch {
      // An incompatible old record is still downloadable without attempting to score it.
      props.questions = []
    }
    StudyHome.show($('#screen'), StudyProgress.ReviewReceipt, props)
    Hub.attemptContext(record.id)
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
    mount,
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
