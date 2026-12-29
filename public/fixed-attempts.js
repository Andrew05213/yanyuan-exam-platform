'use strict'
// The fixed bank still uses the schema-1 browser backup. A current draft is
// independent from a historical receipt. Old receipts without IDs are left
// unmodified until they need an addressable link.
const FixedAttempts = (() => {
  const validId = (id) => typeof id === 'string' && /^fixed-[a-zA-Z0-9_-]{1,90}$/.test(id)
  function newId() {
    return Hub.id('fixed')
  }
  function empty(paper) {
    return { answers: {}, elapsed: 0, startAt: null, attemptId: newId(), paperVersion: paper.version }
  }
  const sameAnswers = (a, b) =>
    Object.keys(a).length === Object.keys(b).length &&
    Object.entries(a).every(([id, letter]) => b[id] === letter)
  const seconds = (p) => (Number.isFinite(p.duration) && p.duration > 0 ? p.duration * 60 : 3600)
  function elapsed(state, now = Date.now()) {
    return state.elapsed + (state.startAt == null ? 0 : Math.max(0, (now - state.startAt) / 1000))
  }
  function pause(state, paper, now = Date.now()) {
    if (state.startAt == null) return
    // A legacy import can already exceed the limit. Never shorten saved time.
    state.elapsed = Math.max(state.elapsed, Math.min(seconds(paper), elapsed(state, now)))
    state.startAt = null
  }
  function snapshot(value, papers, now = Date.now()) {
    const stopped = structuredClone(value)
    for (const p of papers) {
      const s = stopped.papers[p.id]
      if (s) pause(s, p, now)
    }
    return stopped
  }
  function edit(state, id, letter) {
    if (state.answers[id] === letter) return false
    if (state.submitted) {
      // Editing after marking is an independent attempt, even if the student
      // later chooses exactly the same answers.
      state.attemptId = newId()
      delete state.submitted
    } else state.attemptId ??= newId()
    state.answers[id] = letter
    state.cursor = String(id)
    return true
  }
  function submit(ledger, paper, questions, date = new Date().toISOString()) {
    const state = ledger.papers[paper.id]
    if (!state || !Object.keys(state.answers).length) return null
    pause(state, paper)
    if (state.submitted) return state.submitted
    state.attemptId ??= newId()
    const result = StudyScoring.gradeFixed(questions, state.answers)
    const { answered, correct, score } = result
    const copy = {
      paperId: paper.id,
      paperVersion: paper.version,
      attemptId: state.attemptId,
      date,
      answers: { ...state.answers },
      score,
      correct,
      answered,
      elapsed: state.elapsed,
    }
    const existing = ledger.attempts.find((row) => row.attemptId === state.attemptId)
    if (existing) {
      if (existing.paperId !== paper.id || !sameAnswers(existing.answers, copy.answers))
        throw Error('练习编号冲突，请导出备份。')
    } else ledger.attempts.push(copy)
    state.paperVersion = paper.version
    state.submitted = { score, correct, answered }
    return state.submitted
  }
  function normalize(raw, papers) {
    if (
      !raw ||
      raw.schema !== 1 ||
      !raw.papers ||
      typeof raw.papers !== 'object' ||
      !Array.isArray(raw.attempts)
    )
      throw Error('不支持的记录格式')
    const out = { schema: 1, papers: {}, attempts: [] }
    const bank = new Map(
      papers.map((p) => [
        p.id,
        { paper: p, questions: p.sections.flatMap((s) => s.blocks.flatMap((b) => b.questions)) },
      ]),
    )
    const byId = new Map()
    function decode(item, entry) {
      const { paper, questions } = entry
      if (item.paperVersion !== undefined && item.paperVersion !== paper.version)
        throw Error('试卷版本未匹配')
      if (item.attemptId !== undefined && !validId(item.attemptId)) throw Error('练习编号无效')
      const clean = {
        answers: {},
        elapsed: Number.isFinite(item.elapsed) ? Math.max(0, Math.min(item.elapsed, 360000)) : 0,
      }
      if (item.attemptId) clean.attemptId = item.attemptId
      if (item.paperVersion) clean.paperVersion = item.paperVersion
      for (const q of questions) {
        const a = item.answers?.[q.id]
        if (['A', 'B', 'C', 'D'].includes(a)) clean.answers[q.id] = a
      }
      return clean
    }
    for (const item of raw.attempts) {
      const entry = bank.get(item?.paperId)
      if (!entry || typeof item.date !== 'string' || isNaN(Date.parse(item.date)) || !item.answers) continue
      const data = decode(item, entry)
      const { score, correct, answered } = StudyScoring.gradeFixed(entry.questions, data.answers)
      const row = { ...data, paperId: item.paperId, date: item.date, score, correct, answered }
      if (row.attemptId) {
        if (byId.has(row.attemptId)) throw Error('练习编号重复')
        byId.set(row.attemptId, row)
      }
      out.attempts.push(row)
    }
    const drafts = new Set()
    for (const [id, entry] of bank) {
      const original = raw.papers[id]
      if (!original) continue
      const state = { ...decode(original, entry), startAt: null }
      const validQuestion = (value) => entry.questions.some((q) => String(q.id) === String(value))
      if (original.cursor !== undefined) {
        if (!validQuestion(original.cursor)) throw Error('找不到原来的题目')
        state.cursor = String(original.cursor)
      }
      if (original.flags !== undefined) {
        if (!Array.isArray(original.flags) || !original.flags.every(validQuestion))
          throw Error('题目标记无效')
        state.flags = [...new Set(original.flags.map(String))]
      }
      if (original.view !== undefined) {
        if (!['all', 'one'].includes(original.view)) throw Error('练习模式无效')
        state.view = original.view
      }
      if (state.attemptId) {
        if (drafts.has(state.attemptId)) throw Error('不同草稿的练习编号重复')
        drafts.add(state.attemptId)
        const receipt = byId.get(state.attemptId)
        if (receipt && (receipt.paperId !== id || !sameAnswers(receipt.answers, state.answers)))
          throw Error('作答与提交版本不一致')
        if (original.submitted && !receipt) throw Error('练习记录缺少对应的提交')
        if (receipt)
          state.submitted = { score: receipt.score, correct: receipt.correct, answered: receipt.answered }
      } else if (original.submitted) {
        // Keep the "already marked" state of pre-ID files. Never trust client scores.
        const { score, correct, answered } = StudyScoring.gradeFixed(entry.questions, state.answers)
        state.submitted = { score, correct, answered }
      }
      out.papers[id] = state
    }
    return out
  }
  const fingerprint = (row) =>
    JSON.stringify([
      row.paperId,
      row.date,
      Object.entries(row.answers).sort(([a], [b]) => a.localeCompare(b)),
      row.elapsed,
    ])
  function merge(current, incoming, papers) {
    // Work against a copy. Reject conflicting receipts before any write or UI change.
    const next = structuredClone(current)
    const known = new Map(),
      counts = new Map(),
      seen = new Map()
    for (const r of next.attempts) {
      if (r.attemptId) known.set(r.attemptId, r)
      const key = fingerprint(r)
      counts.set(key, (counts.get(key) || 0) + 1)
    }
    for (const item of incoming.attempts) {
      const key = fingerprint(item)
      const copy = structuredClone(item)
      const old = item.attemptId && known.get(item.attemptId)
      if (old && fingerprint(old) !== key) throw Error('同一练习编号对应了不同的作答，已停止合并。')
      const occurrence = (seen.get(key) || 0) + 1
      seen.set(key, occurrence)
      if (old || (!item.attemptId && occurrence <= (counts.get(key) || 0))) continue
      next.attempts.push(copy)
      if (copy.attemptId) known.set(copy.attemptId, copy)
    }
    for (const p of papers) {
      const imported = incoming.papers[p.id]
      if (!imported) continue
      const local = next.papers[p.id]
      if (
        !local ||
        (!local.submitted && !local.attemptId && !Object.keys(local.answers).length && !local.elapsed)
      ) {
        next.papers[p.id] = structuredClone(imported)
        continue
      }
      const answers = { ...imported.answers, ...local.answers }
      const modified = !sameAnswers(answers, local.answers)
      if (modified || (local.attemptId && known.has(local.attemptId) && !local.submitted)) {
        local.attemptId = newId()
        delete local.submitted
      }
      local.answers = answers
      if (!local.submitted) local.elapsed = Math.max(local.elapsed, imported.elapsed)
    }
    next.attempts.sort((a, b) => Date.parse(a.date) - Date.parse(b.date))
    return normalize(next, papers)
  }
  return Object.freeze({ empty, seconds, elapsed, pause, snapshot, edit, submit, normalize, merge })
})()
