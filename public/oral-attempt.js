'use strict'
// Stable form identity, paused drafts and immutable pending saves for oral
// practice. A later edit must not change the bytes sent by an earlier click.
const OralAttempt = (() => {
  const slots = new WeakMap(),
    states = new WeakMap()
  const copy = (value) => JSON.parse(JSON.stringify(value))
  const auth = () => !!PublicApp.session.userId && !!PublicApp.session.authenticated && StudySession.current()
  const idOk = (x) => typeof x === 'string' && /^[a-zA-Z0-9_-]{1,90}$/.test(x)
  const validAudio = (x) =>
    x === null || x === undefined || (typeof x === 'string' && /^oral-audio-[a-f0-9-]{36}$/.test(x))
  function state(d) {
    if (!states.has(d)) states.set(d, { pending: null, conflict: false })
    return states.get(d)
  }
  function scope(school, language, item, work, run) {
    const base = school + '|' + language + '|' + item + (work ? '|work:' + work : '')
    return run ? base + '|packet:' + run.packetId + '|' + run.index : base
  }
  function storageKey(d) {
    return (
      'yanyuan-oral-draft-v1:' +
      encodeURIComponent(PublicApp.session.userId || '') +
      ':' +
      encodeURIComponent(d.archiveId ? 'archive:' + d.archiveId : d.key)
    )
  }
  function content(d) {
    return {
      answer: d.answer,
      audioId: d.audioId || null,
      answerNeedsReview: !!d.answerNeedsReview,
      audioFormatIssue: d.audioFormatIssue || null,
      reflection: d.reflection,
      nextStep: d.nextStep,
      referenceSeen: !!d.referenceSeen,
      elapsedSeconds: d.elapsedSeconds || 0,
      clock: d.clock || null,
    }
  }
  function snapshot(d) {
    const v = state(d)
    return {
      schema: 2,
      ...content(d),
      meta: d.meta ? { id: d.meta.id, revision: d.meta.revision } : null,
      pending: v.pending,
      conflict: v.conflict,
    }
  }
  function compatibleMeta(m) {
    return m && idOk(m.id) && Number.isSafeInteger(m.revision) && m.revision >= 0
  }
  function decode(v, d) {
    if (!v || typeof v !== 'object' || Array.isArray(v) || (v.schema !== undefined && v.schema !== 2))
      throw Error()
    for (const k of ['answer', 'nextStep', 'reflection'])
      if (v[k] !== undefined && (typeof v[k] !== 'string' || v[k].length > 40000)) throw Error()
    if (!validAudio(v.audioId)) throw Error()
    if (v.meta && (!compatibleMeta(v.meta) || (d.archiveId && d.archiveId !== v.meta.id))) throw Error()
    if (v.pending) {
      const { meta, payload } = v.pending
      if (
        !compatibleMeta(meta) ||
        !payload ||
        payload.schema !== 1 ||
        payload.schoolId !== d.schoolId ||
        typeof payload.answer !== 'string' ||
        payload.item?.id !== d.item.id ||
        !validAudio(payload.audioId) ||
        !Array.isArray(payload.ratings) ||
        (payload.packetId || null) !== (d.packetId || null) ||
        (payload.targetLanguageId || null) !== (d.targetLanguageId || null)
      )
        throw Error()
      if (
        v.meta
          ? meta.id !== v.meta.id || meta.revision !== v.meta.revision
          : meta.revision !== 0 || !meta.id.startsWith('oral-attempt-')
      )
        throw Error()
      if (d.archiveId && d.archiveId !== meta.id) throw Error()
      // Restoring an interrupted write cannot turn an unreviewed answer into
      // a grade. Only an existing saved assessment may accompany an update.
      if (payload.aiAssessment && JSON.stringify(payload.aiAssessment) !== JSON.stringify(d.aiAssessment))
        throw Error()
      if (payload.ratings.some((value, i) => value !== '' && d.ratings?.[i] !== value)) throw Error()
    }
    if (
      v.clock &&
      (!['prepare', 'answer', 'idle', 'finished'].includes(v.clock.phase) ||
        !Number.isFinite(v.clock.remaining))
    )
      throw Error()
    return v
  }
  function slot(d) {
    if (!slots.has(d))
      slots.set(
        d,
        DraftSlot.open(storageKey(d), (v) => decode(v, d)),
      )
    return slots.get(d)
  }
  function restore(d) {
    if (!auth()) return
    const device = slot(d)
    let saved = device.value
    if (!saved && !device.blocked && d.archiveId) {
      const legacy = DraftSlot.open(storageKey({ key: d.key }), (v) => decode(v, d))
      saved = legacy.value
      if (saved || legacy.blocked) slots.set(d, legacy)
    }
    if (!saved) return
    const local = state(d)
    local.pending = saved.pending || null
    local.conflict = !!saved.conflict
    for (const key of ['answer', 'reflection', 'nextStep'])
      if (typeof saved[key] === 'string') d[key] = saved[key]
    if ('audioId' in saved) d.audioId = saved.audioId
    if ('audioFormatIssue' in saved)
      d.audioFormatIssue = typeof saved.audioFormatIssue === 'string' ? saved.audioFormatIssue : null
    d.referenceSeen = !!saved.referenceSeen
    d.answerNeedsReview = saved.answerNeedsReview === true
    if (saved.clock) d.clock = saved.clock
    if (Number.isFinite(saved.elapsedSeconds)) d.elapsedSeconds = Math.max(0, saved.elapsedSeconds)
    if (d.answerNeedsReview || d.aiAssessment?.answer !== d.answer) d.aiAssessment = undefined
    if (saved.meta) {
      if (d.meta && d.meta.revision !== saved.meta.revision && !local.pending) local.conflict = true
      d.meta = { id: saved.meta.id, revision: saved.meta.revision }
    }
    d.dirty = true
    toast('已恢复本设备的口试草稿。')
  }
  function display(d, message = '') {
    if (Hub.draft !== d || !auth()) return
    const v = state(d),
      device = slot(d)
    const warning = device.warning
    const label = $('#hub-draft-state')
    if (label) {
      const saved = d.meta && !v.conflict && !v.pending && !d.dirty
      const title = v.conflict
        ? '存在版本冲突'
        : v.pending
          ? '等待核对回执'
          : saved
            ? '✓ 已保存云端'
            : d.dirty
              ? device.scope === 'local' && !warning
                ? '已存本机，待保存云端'
                : '尚未保存云端'
              : '尚未保存'
      if (label.textContent !== title) label.textContent = title
      label.className = 'hub-cloud-state ' + (saved ? 'saved' : 'unsaved')
    }
    const detail = $('#hub-save-status')
    if (detail) {
      const reason = v.conflict
        ? '另一处已更新此练习。请导出草稿核对，或另存一份。'
        : v.pending
          ? '保留了上次提交。再次保存会先核对该次回执，之后的改动仍在草稿中。'
          : ''
      const text = [message, reason, warning].filter(Boolean).join(' ')
      if (detail.textContent !== text) detail.textContent = text
    }
    const exportRaw = $('[data-hub="export-oral-original"]')
    if (exportRaw) exportRaw.hidden = !device.blocked
    const fork = $('[data-hub="fork-oral"]')
    if (fork) fork.hidden = !v.conflict
    const open = $('#oral-saved-link')
    if (open && d.meta?.id) {
      open.hidden = false
      open.href = '#attempt/' + encodeURIComponent(d.meta.id)
    }
    const again = $('[data-hub="again-oral"]')
    if (again) again.hidden = !d.meta || d.dirty || !!v.pending
  }
  function persist(d) {
    if (!auth()) return false
    if (Hub.draft === d) OralClock.capture(Hub.timer, d)
    const ok = slot(d).write(snapshot(d))
    if (Hub.draft === d) display(d)
    return ok
  }
  function payload(d) {
    return copy({
      schema: 1,
      targetLanguageId: d.targetLanguageId || null,
      literatureWorkId: d.literatureWorkId || null,
      item: d.item,
      schoolId: d.schoolId,
      answer: d.answer,
      answerNeedsReview: !!d.answerNeedsReview,
      audioFormatIssue: d.audioFormatIssue || null,
      aiAssessment: d.aiAssessment || undefined,
      audioId: d.audioId || null,
      reflection: d.reflection,
      nextStep: d.nextStep,
      ratings: [...d.ratings],
      reviewer: d.reviewer,
      total: Hub.totalScore(d.ratings),
      referenceSeen: !!d.referenceSeen,
      elapsedSeconds: d.elapsedSeconds || 0,
      packetId: d.packetId || null,
    })
  }
  function clear(d) {
    if (auth()) return slot(d).clear()
  }
  async function save() {
    if (!auth()) {
      toast('请登录后保存云端档案。')
      return
    }
    if (Hub.busy) return
    if (typeof OralCapture !== 'undefined' && OralCapture.pending(Hub.draft)) {
      toast('请先上传或放弃本页试听片段。')
      return
    }
    if (Hub.oralPermissionPending || Hub.oralRecordingDraft || Hub.oralUploading || Hub.oralDeleting) {
      toast('请先结束录音并等待上传完成，再保存练习。')
      return
    }
    const d = Hub.draft
    if (!d) return
    const v = state(d),
      device = slot(d)
    if (v.conflict) {
      display(d)
      return
    }
    if (!v.pending) {
      if (!d.answer.trim() && !d.audioId) {
        toast('请填写作答要点或上传录音，再保存练习记录。')
        return
      }
      if (
        d.ratings.some(
          (n, i) =>
            n !== '' &&
            (!Number.isInteger(Number(n)) || Number(n) < 0 || Number(n) > Hub.data.rubric[i]?.max),
        )
      ) {
        toast('请核对历史评分。')
        return
      }
      if (d.meta && !d.dirty && !Hub.timer?.running) {
        display(d, '当前版本已经保存。')
        return
      }
    }
    Hub.pauseTimer()
    OralClock.capture(Hub.timer, d)
    if (!v.pending) {
      v.pending = {
        meta: d.meta
          ? { id: d.meta.id, revision: d.meta.revision }
          : { id: Hub.id('oral-attempt'), revision: 0 },
        payload: { ...payload(d), completedAt: new Date().toISOString() },
      }
    }
    const token = Hub.routeToken
    const active = () => device.current() && Hub.draft === d && Hub.routeToken === token
    const button = $('#hub-save-attempt')
    const request = v.pending
    d.dirty = true
    Hub.busy = true
    if (button) button.disabled = true
    try {
      persist(d)
      display(d, '正在保存…')
      const receipt = await Hub.store(
        'oral-attempt',
        d.schoolId,
        request.payload.item.title,
        request.payload,
        request.meta,
      )
      if (!device.current()) return
      d.meta = receipt
      v.pending = null
      const original = { ...request.payload }
      delete original.completedAt
      const changed = JSON.stringify(payload(d)) !== JSON.stringify(original)
      d.dirty = changed
      if (changed) persist(d)
      else clear(d)
      if (active()) {
        display(
          d,
          changed
            ? '已保存提交时的内容，之后的修改仍为草稿，请再次保存。'
            : '作答与复盘已保存，可从学习档案重新打开。',
        )
        toast(changed ? '提交后仍有新修改，请再次保存。' : '作答与复盘已保存。')
      }
    } catch (error) {
      if (!device.current()) return
      if ([400, 403, 404, 409, 413].includes(error.status)) v.pending = null
      if ([404, 409].includes(error.status)) v.conflict = true
      d.dirty = true
      persist(d)
      if (active()) {
        display(d, error.message)
        toast('保存未确认，请核对提示或导出当前练习。')
      }
    } finally {
      Hub.busy = false
      if (button) button.disabled = false
    }
  }
  function exportFile(original = false) {
    const d = Hub.draft
    if (!d || !StudySession.current()) return
    if (original) {
      if (auth() && slot(d).original !== null) Hub.download('口试草稿原件.json', slot(d).original)
      return
    }
    OralClock.capture(Hub.timer, d)
    Hub.download(
      '口试练习_' + Hub.activeTask.id + '.json',
      JSON.stringify(
        {
          format: 'yanyuan-oral-attempt-v1',
          ...payload(d),
          clock: d.clock,
          meta: d.meta,
          waitingForReceipt: !!state(d).pending,
        },
        null,
        2,
      ),
    )
  }
  async function separate() {
    const d = Hub.draft
    if (
      Hub.busy ||
      !auth() ||
      !d ||
      !state(d).conflict ||
      Hub.oralRecordingDraft ||
      Hub.oralUploading ||
      Hub.oralDeleting ||
      OralCapture.pending(d)
    )
      return
    if (!d.answer.trim() && !d.audioId) {
      toast('请先填写作答要点或上传录音。')
      return
    }
    Hub.pauseTimer()
    Hub.busy = true
    const token = Hub.routeToken
    try {
      const before = JSON.stringify(payload(d))
      const input = payload(d)
      delete input.aiAssessment
      Object.assign(input, { ratings: Hub.data.rubric.map(() => ''), reviewer: 'ai-pending', total: null })
      const intent = await ArchiveIntent.open('oral-attempt', input)
      if (!intent.current() || token !== Hub.routeToken) return
      const meta = await Hub.store(
        'oral-attempt',
        d.schoolId,
        d.item.title,
        { ...intent.value, completedAt: intent.createdAt },
        intent.meta,
      )
      intent.finish()
      if (!intent.current()) return
      const same = before === JSON.stringify(payload(d))
      if (same) {
        clear(d)
        Hub.drafts.delete(d.key)
      }
      if (Hub.draft === d && token === Hub.routeToken) {
        if (same) navigate('attempt/' + meta.id)
        else display(d, '已另存一份，之后的修改仍为草稿。')
      }
    } catch (e) {
      if (token === Hub.routeToken) display(d, e.message)
    } finally {
      Hub.busy = false
    }
  }
  function again() {
    const d = Hub.draft
    if (
      !auth() ||
      Hub.busy ||
      !d?.meta ||
      d.dirty ||
      Hub.oralRecordingDraft ||
      Hub.oralUploading ||
      Hub.oralDeleting ||
      OralCapture.pending(d)
    )
      return
    if (d.archiveId) {
      // Do not erase another standalone open draft when leaving an archive.
      if (
        !HubEngine.oralPool(Hub.data, d.schoolId, d.targetLanguageId || Hub.languageFor(d.schoolId)).some(
          (q) => q.id === d.item.id,
        )
      ) {
        toast('这份历史材料暂时没有可重新打开的独立任务。')
        return
      }
      navigate('task/' + d.schoolId + '/' + d.item.id + (d.targetLanguageId ? '/' + d.targetLanguageId : ''))
      return
    }
    Hub.drafts.delete(d.key)
    Hub.timer = null
    Hub.renderTask(d.item, d.schoolId, Hub.activeRun, null, {
      languageId: d.targetLanguageId,
      workId: d.literatureWorkId,
    })
    $('#hub-answer')?.focus()
  }
  return Object.freeze({
    separate,
    again,
    scope,
    storageKey,
    restore,
    persist,
    display,
    clear,
    save,
    exportFile,
    state,
    slot,
  })
})()
