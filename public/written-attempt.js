// The packet identifies a paper. Each independent try has its own archive ID.
// A request freezes that try *before* the network call. Retries never change
// the timestamp, timer, marking or paper, including after a page reload.
'use strict'
const WrittenAttempt = (() => {
  const sessions = new WeakMap()
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
  const active = () => PublicApp.session.authenticated && StudySession.current()
  const knownId = (id) => typeof id === 'string' && /^[a-zA-Z0-9_-]{1,90}$/.test(id)
  const isMap = (data) => data && typeof data === 'object' && !Array.isArray(data)
  const draftKey = (packet) => StudyFlow.draftKey(packet.id)
  const initial = () => ({
    id: Hub.id('written-attempt'),
    raw: null,
    flags: new Set(),
    cloudRevision: 0,
    pending: null,
    issue: '',
    committed: null,
  })
  function current(packet = Hub.packet) {
    let state = sessions.get(packet)
    if (!state) {
      state = initial()
      sessions.set(packet, state)
    }
    return state
  }

  // A malformed or newer format must remain available for manual recovery.
  // Never write over it or replay an operation for another paper.
  function decode(packet, raw) {
    const draft = JSON.parse(raw)
    if (
      !isMap(draft?.answers) ||
      (draft.format !== undefined && draft.format !== 2) ||
      (draft.attemptId !== undefined && !knownId(draft.attemptId)) ||
      (draft.paperDate !== undefined && draft.paperDate !== packet.createdAt) ||
      (draft.packetRevision &&
        Hub.packetMeta?.revision &&
        draft.packetRevision !== Hub.packetMeta.revision) ||
      (draft.manualScores !== undefined && !isMap(draft.manualScores)) ||
      (draft.elapsedSeconds !== undefined &&
        (!Number.isFinite(draft.elapsedSeconds) || draft.elapsedSeconds < 0))
    )
      throw Error('未知或不匹配的草稿')
    const practice = Hub.backupPractice(packet, draft)
    const ids = new Set(packet.blocks.flatMap((block) => block.questions.map((q) => String(q.id))))
    if (draft.flags !== undefined && (!Array.isArray(draft.flags) || draft.flags.some((id) => !ids.has(id))))
      throw Error('草稿标记与题号不符')
    if (
      draft.cloudRevision !== undefined &&
      (!Number.isSafeInteger(draft.cloudRevision) || draft.cloudRevision < 0)
    )
      throw Error('草稿保存版本不完整')
    const mark = draft.mark
    if (
      mark &&
      (!knownId(draft.attemptId) ||
        !Number.isSafeInteger(mark.revision) ||
        mark.revision < 1 ||
        !Number.isFinite(Date.parse(mark.completedAt)) ||
        !Number.isFinite(mark.elapsedSeconds) ||
        !isMap(mark.aiGrades))
    )
      throw Error('自评版本不完整')
    const op = draft.pending
    if (
      op &&
      (!same(op.payload?.packet, packet) ||
        !same(op.payload?.answers, practice.answers) ||
        !same(op.payload?.manualScores || {}, draft.manualScores || {}) ||
        op.payload.submission?.version !== 1 ||
        op.payload.submission?.attemptId !== draft.attemptId ||
        !knownId(op.payload.submission?.requestId) ||
        op.meta?.id !== draft.attemptId ||
        !Number.isSafeInteger(op.meta?.revision) ||
        op.meta.revision < 0 ||
        !Number.isFinite(Date.parse(op.payload?.completedAt)) ||
        (op.payload?.aiGrades !== undefined && !isMap(op.payload.aiGrades)))
    )
      throw Error('交卷快照与草稿不一致')
    return { ...draft, ...practice }
  }

  function restore(packet) {
    if (sessions.has(packet)) return
    const state = current(packet)
    if (packet.schema !== 2) {
      StudyFlow.mixedSaveError = ''
      StudyFlow.writtenDirty = false
      StudyFlow.manualScores = {}
      StudyFlow.aiGrades = {}
    }
    if (Hub.writtenMeta) {
      state.id = Hub.writtenMeta.id
      state.committed = structuredClone(Hub.writtenMeta.payload || null)
      return
    }
    if (!active()) return
    try {
      const key = draftKey(packet)
      const raw = localStorage.getItem(key)
      let fork = null
      try {
        fork = sessionStorage.getItem(key + ':conflict')
      } catch {}
      if (raw === null && fork === null) return
      const data = decode(packet, fork ?? raw)
      state.position = data.position
      state.flags = new Set(data.flags || [])
      state.cloudRevision = data.cloudRevision || 0
      if (fork) state.issue = 'changed'
      else state.raw = raw
      state.id = data.attemptId || state.id
      state.pending = data.pending || null
      Hub.answers = data.answers
      StudyFlow.manualScores = data.manualScores
      const elapsed = data.elapsedSeconds
      Hub.writtenTimer = { id: packet.id, remaining: packet.minutes * 60 - elapsed, elapsed, running: false }
      Hub.writtenReferenceSeen = !!data.referenceSeen
      if (data.mark) {
        Hub.writtenMeta = { id: state.id, revision: data.mark.revision }
        state.committed = data.mark
        StudyFlow.writtenDirty = true
        StudyFlow.aiGrades = data.mark.aiGrades
        Hub.review = true
      }
      if (state.pending) {
        Hub.review = true
        const p = state.pending.payload
        StudyFlow.aiGrades = p.aiGrades || {}
        if (packet.schema === 2)
          StudyFlow.mixedResult = WorkflowEngine.grade(
            packet,
            Hub.answers,
            StudyFlow.manualScores,
            StudyFlow.aiGrades,
          )
        StudyFlow.mixedSaveError = '上次交卷尚未收到确认。可以用原请求重试，或先查看学习档案。'
      } else
        toast(fork ? '已恢复当前标签页的冲突副本，另一份草稿仍在本机。' : '已恢复本设备未提交的作答草稿。')
    } catch {
      state.issue = 'unreadable'
      toast('本机草稿与试卷不符或无法读取，原记录已保留。请先导出。')
    }
  }

  function elapsed(packet = Hub.packet, now = Date.now()) {
    const w = Hub.writtenTimer
    if (w?.id !== packet.id) return 0
    const delta = w.running ? Math.max(0, (now - w.lastStart) / 1000) : 0
    return Math.min(packet.minutes * 60, Math.max(0, (w.elapsed || 0) + delta))
  }
  function snapshot(packet, state) {
    const position =
      typeof ExamWorkspace !== 'undefined' && ExamWorkspace.active()
        ? ExamWorkspace.items(packet)[ExamWorkspace.index]?.id
        : undefined
    const mark =
      Hub.writtenMeta && StudyFlow.writtenDirty && state.committed
        ? {
            revision: Hub.writtenMeta.revision,
            completedAt: state.committed.completedAt,
            elapsedSeconds: state.committed.elapsedSeconds,
            referenceSeen: !!state.committed.referenceSeen,
            aiGrades: state.committed.aiGrades || {},
          }
        : undefined
    return JSON.stringify({
      format: 2,
      flags: [...state.flags],
      cloudRevision: state.cloudRevision,
      mark,
      attemptId: state.id,
      pending: state.pending,
      answers: Hub.answers,
      manualScores: packet.schema === 2 ? StudyFlow.manualScores : {},
      paperDate: packet.createdAt,
      packetRevision: Hub.packetMeta?.revision || 0,
      referenceSeen: !!Hub.writtenReferenceSeen,
      title: packet.title,
      count: packet.count,
      cloudSaved: !!Hub.packetMeta?.revision,
      updatedAt: Date.now(),
      position,
      elapsedSeconds: elapsed(packet),
    })
  }
  function persist() {
    const packet = Hub.packet
    if (!packet?.id || packet.kind !== 'written' || !active()) return false
    const state = current(packet)
    if (Hub.writtenMeta && !StudyFlow.writtenDirty && !state.pending) return true
    const key = draftKey(packet)
    let saved = false
    try {
      const next = snapshot(packet, state)
      if (state.issue || state.raw !== localStorage.getItem(key)) {
        if (!state.issue) state.issue = 'changed'
        // The second tab keeps its own recovery copy, never the other tab's slot.
        sessionStorage.setItem(key + ':conflict', next)
      } else {
        localStorage.setItem(key, next)
        state.raw = next
        saved = true
      }
      state.full = false
    } catch {
      state.full = true
    }
    if (typeof ExamWorkspace !== 'undefined') ExamWorkspace.draftSaved(saved)
    if (!saved && !state.warned) {
      state.warned = true
      toast(message())
    }
    return saved
  }

  function clear(packet) {
    if (!active()) return
    const state = sessions.get(packet)
    if (!state) return
    const key = draftKey(packet)
    try {
      if (state.raw !== null && state.raw === localStorage.getItem(key)) localStorage.removeItem(key)
      if (
        state.issue &&
        JSON.parse(sessionStorage.getItem(key + ':conflict') || 'null')?.attemptId === state.id
      )
        sessionStorage.removeItem(key + ':conflict')
    } catch {
      /* A failed cleanup is safe. Replaying a receipt has no side effects. */
    }
    state.raw = null
  }
  function redo(packet = Hub.packet) {
    const previous = current(packet)
    clear(packet)
    const next = initial()
    if (previous.committed) next.cloudRevision = previous.cloudRevision
    sessions.set(packet, next)
  }
  function edited(packet = Hub.packet) {
    const state = current(packet)
    if (state.committed || state.pending || Hub.writtenMeta) {
      state.id = Hub.id('written-attempt')
      state.cloudRevision = 0
      state.pending = null
      state.committed = null
      // Server grades remain attached to the original answers in the archive.
      StudyFlow.aiGrades = {}
      Hub.writtenReferenceSeen = true
    }
    Hub.writtenMeta = null
    StudyFlow.writtenDirty = false
    StudyFlow.mixedSaveError = ''
  }
  function markChanged() {
    const state = current()
    if (state.pending) {
      // A response may already have been committed. A pending self-mark
      // must be acknowledged before we can issue a new revision.
      throw Error('请先重试并确认上一次保存。')
    }
    StudyFlow.writtenDirty = true
  }
  function matches(packet, payload) {
    return (
      Hub.packet === packet &&
      same(Hub.answers, payload.answers) &&
      (packet.schema !== 2 || same(StudyFlow.manualScores, payload.manualScores))
    )
  }
  async function submit(payload) {
    const packet = Hub.packet
    const state = current(packet)
    if (Hub.writtenMeta && !StudyFlow.writtenDirty && state.committed && matches(packet, state.committed))
      return Hub.writtenMeta
    if (!state.pending) {
      if (Hub.writtenMeta) {
        state.id = Hub.writtenMeta.id
        const original = state.committed || Hub.writtenMeta.payload
        if (original) {
          payload.completedAt = original.completedAt
          payload.elapsedSeconds = original.elapsedSeconds
          payload.referenceSeen = !!original.referenceSeen
        }
      }
      const submission = {
        version: 1,
        attemptId: state.id,
        requestId: Hub.id('request-' + (Hub.writtenMeta?.revision || 0)),
      }
      state.pending = {
        payload: structuredClone({ ...payload, scoringVersion: StudyScoring.scoringVersion, submission }),
        meta: { id: state.id, revision: Hub.writtenMeta?.revision || 0 },
      }
    }
    const op = state.pending
    if (!matches(packet, op.payload)) throw Error('作答已变化，请先导出备份并重新核对。')
    persist()
    const meta = await Hub.store(
      'written-attempt',
      packet.schoolId,
      packet.title + ' · 作答',
      op.payload,
      op.meta,
    )
    if (state.pending !== op || current(packet) !== state || !active() || !matches(packet, op.payload))
      return null
    state.committed = op.payload
    state.pending = null
    Hub.writtenMeta = meta
    StudyFlow.writtenDirty = false
    StudyFlow.mixedSaveError = ''
    clear(packet)
    return meta
  }

  function message() {
    const state = current()
    if (Hub.writtenMeta && !StudyFlow.writtenDirty && !state.pending) return '本次作答已保存云端'
    if (state.full) return '本机空间不足或不可用。当前修改仅在本页，请及时导出。'
    if (state.issue)
      return (
        (state.issue === 'changed' ? '其他标签页已更改本机草稿。' : '原草稿无法核对。') +
        '原记录已保留。请导出当前作答，核对后再交卷。'
      )
    if (state.pending) return Hub.busy ? '正在提交这份答卷…' : '尚未收到交卷确认，可按原请求重试。'
    if (!PublicApp.session.authenticated) return '访客作答仅在当前页面保留，可导出备份。'
    return state.raw ? '本机草稿已保存，尚未提交云端。' : '作答草稿仅保存于本设备，交卷后保存云端。'
  }
  function renderStatus(node) {
    const state = current()
    const next = message()
    if (node.dataset.message === next) return
    node.dataset.message = next
    node.textContent = next
    if (state.issue && active()) {
      const download = document.createElement('button')
      download.className = 'text-link'
      download.type = 'button'
      download.textContent = '导出本机原始草稿'
      download.onclick = () => {
        if (!active()) return
        try {
          const raw = localStorage.getItem(draftKey(Hub.packet))
          if (raw !== null)
            return Hub.download('原始草稿_' + Hub.packet.id + '.json', raw, 'application/json')
        } catch {}
        toast('未找到可导出的原始草稿。当前作答仍可从试卷工具中导出。')
      }
      node.append(' ', download)
    }
  }
  return {
    current,
    restore,
    persist,
    clear,
    edited,
    markChanged,
    submit,
    redo,
    message,
    renderStatus,
    elapsed,
  }
})()
