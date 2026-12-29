'use strict'

// One visible exam owns one synchronization panel. A restored draft does not
// authorize a submission, a background retry of another attempt, or a fee.
const ExamSync = (() => {
  let lifetime
  function detach() {
    lifetime?.abort()
    lifetime = null
  }
  function element(tag, text, cls) {
    const node = document.createElement(tag)
    if (text !== undefined) node.textContent = text
    if (cls) node.className = cls
    return node
  }
  function action(text, handler) {
    const b = element('button', text, 'btn secondary')
    b.type = 'button'
    b.onclick = handler
    return b
  }
  function capture(packet, state) {
    const index = ExamWorkspace.index
    return {
      answers: { ...Hub.answers },
      elapsedSeconds: WrittenAttempt.elapsed(packet),
      index,
      position: ExamWorkspace.items(packet)[index]?.id,
      attemptId: state.id,
      flags: [...state.flags],
      referenceSeen: !!Hub.writtenReferenceSeen,
      manualScores: packet.schema === 2 ? { ...StudyFlow.manualScores } : {},
      paperDate: packet.createdAt,
    }
  }
  function changed(a, b) {
    return (
      JSON.stringify([a.attemptId, a.answers, a.manualScores, a.flags, a.index, a.referenceSeen]) !==
      JSON.stringify([b.attemptId, b.answers, b.manualScores, b.flags, b.index, b.referenceSeen])
    )
  }
  function difference(a, b) {
    const keys = new Set([...Object.keys(a.answers), ...Object.keys(b.answers)])
    return [...keys].filter((id) => (a.answers[id] || '') !== (b.answers[id] || ''))
  }
  function decode(packet, draft) {
    if (
      !draft ||
      typeof draft.answers !== 'object' ||
      !draft.answers ||
      Array.isArray(draft.answers) ||
      (draft.paperDate && draft.paperDate !== packet.createdAt)
    )
      throw Error('草稿对应另一版试卷，本页作答已保留。')
    const practice = Hub.backupPractice(packet, draft)
    const items = ExamWorkspace.items(packet)
    const byId = draft.position ? items.findIndex((q) => q.id === draft.position) : draft.index
    if (
      !Number.isSafeInteger(byId) ||
      byId < 0 ||
      byId >= items.length ||
      (draft.flags || []).some((id) => !items.some((q) => q.id === id))
    )
      throw Error('草稿题号与试卷不符，本页作答已保留。')
    return { ...draft, ...practice, index: byId, flags: draft.flags || [] }
  }
  function attach(tools, packet) {
    detach()
    if (!PublicApp.session.authenticated || !Hub.packetMeta?.revision || Hub.review || Hub.writtenMeta) return
    lifetime = new AbortController()
    const signal = lifetime.signal
    const owner = PublicApp.session.userId
    const state = WrittenAttempt.current(packet)
    const url = '/api/exam-draft?packet=' + encodeURIComponent(packet.id)
    const pending = () => OfflineWorkspace.read(packet.id)
    const panel = element('section', undefined, 'exam-cloud')
    panel.setAttribute('aria-label', '跨设备草稿')
    const current = () =>
      !signal.aborted &&
      panel.isConnected &&
      Hub.packet === packet &&
      !Hub.review &&
      !Hub.writtenMeta &&
      OfflineWorkspace.owner === owner &&
      StudySession.current() &&
      state === WrittenAttempt.current(packet)
    const actions = element('div', undefined, 'exam-mode-row')
    const save = action('保存跨设备草稿', () => sync('save'))
    const load = action('读取跨设备草稿', () => sync('read'))
    const opt = element('input')
    opt.type = 'checkbox'
    opt.checked = !!pending()
    const permission = element('label')
    permission.append(opt, ' 离线时保留这次待同步快照（共用设备请勿选）')
    const status = element('p')
    status.setAttribute('role', 'status')
    const review = element('div', undefined, 'exam-cloud-compare')
    const retry = action('重试待同步', () => sync('retry'))
    const discard = action('取消待同步', cancel)
    const backup = action('导出待同步快照', () => {
      const op = pending()
      if (current() && op) download(op.draft, '待同步')
    })
    const queue = element('div', undefined, 'exam-mode-row')
    actions.append(save, load, permission)
    queue.append(retry, backup, discard)
    panel.append(actions, queue, status, review)
    tools.append(panel)
    let busy = false,
      conflicted = !!pending()?.blocked
    function display() {
      const op = pending()
      queue.hidden = !op
      retry.disabled = busy || !op || op.blocked
      backup.disabled = discard.disabled = busy || !op
      save.disabled = busy || !!op || conflicted
      opt.disabled = load.disabled = busy
    }
    function cancel() {
      const op = pending()
      if (!op || busy || !current()) return
      if (confirm('取消这次待同步快照？不会删除本机作答。')) {
        OfflineWorkspace.remove(packet.id, op.requestId)
        conflicted = false
        status.textContent = '已取消待同步。'
      }
      opt.checked = !!pending()
      display()
    }
    opt.onchange = () => {
      if (!opt.checked && pending()) cancel()
    }
    if (pending())
      status.textContent = conflicted
        ? '待同步快照与云端冲突，请导出或读取云端对照。'
        : '存在待同步快照，核对后重试或取消。'
    display()
    function download(draft, label) {
      const bundle = { format: 'yanyuan-packet-v1', packet, practice: draft }
      Hub.download(label + '_' + packet.id + '.json', JSON.stringify(bundle, null, 2), 'application/json')
    }
    function restore(data, revision) {
      if (!current() || busy) return
      const op = pending()
      if (op && !confirm('另有待同步快照。请先导出留底，继续会取消这次待同步。')) return
      if (!confirm('用云端草稿替换当前页面的作答、标记、题号与计时？')) return
      if (op) OfflineWorkspace.remove(packet.id, op.requestId)
      Hub.pauseTimer()
      state.id = data.attemptId || Hub.id('written-attempt')
      state.flags = new Set(data.flags)
      state.cloudRevision = revision
      state.position = ExamWorkspace.items(packet)[data.index].id
      Hub.answers = data.answers
      Hub.writtenReferenceSeen = !!data.referenceSeen
      const elapsed = data.elapsedSeconds
      Hub.writtenTimer = { id: packet.id, elapsed, remaining: packet.minutes * 60 - elapsed, running: false }
      ExamWorkspace.index = data.index
      StudyFlow.manualScores = data.manualScores
      StudyFlow.aiGrades = {}
      StudyFlow.writtenDirty = false
      StudyFlow.mixedResult = null
      StudyFlow.mixedSaveError = ''
      const saved = WrittenAttempt.persist()
      Hub.renderPacket()
      toast(saved ? '已恢复跨设备草稿。' : '云端作答已显示，请核对本机保存状态。')
    }
    function compare(data, revision) {
      review.replaceChildren()
      const local = capture(packet, state)
      const ids = difference(local, data)
      const summary = element('h3', '云端版本 ' + revision + ' · ' + ids.length + ' 道答案不同')
      const describe = (d) =>
        '第 ' +
        (d.index + 1) +
        ' 题，已答 ' +
        Object.values(d.answers).filter((x) => x.trim()).length +
        ' 题，标记 ' +
        (d.flags || []).length +
        ' 题，用时 ' +
        Hub.fmt(Math.floor(d.elapsedSeconds))
      review.append(
        summary,
        element('p', '本机 · ' + describe(local)),
        element('p', '云端 · ' + describe(data)),
      )
      if (ids.length) {
        const detail = element('details')
        detail.append(element('summary', '逐题对照答案'))
        for (const id of ids) {
          const group = element('article')
          group.append(
            element('strong', '第 ' + id + ' 题'),
            element('p', '本机 · ' + (local.answers[id] || '未答')),
            element('p', '云端 · ' + (data.answers[id] || '未答')),
          )
          detail.append(group)
        }
        review.append(detail)
      }
      const controls = element('div', undefined, 'exam-mode-row')
      controls.append(
        action('使用云端版本', () => restore(data, revision)),
        action('导出云端副本', () => {
          if (current()) download(data, '云端')
        }),
        action('导出本机作答', () => {
          if (current()) download(capture(packet, state), '本机')
        }),
        action('保留本机并更新云端', () => {
          if (!current() || busy) return
          if (pending()) {
            status.textContent = '请先导出并取消待同步快照。'
            return
          }
          if (confirm('用当前本机作答更新这份云端草稿？建议先导出云端副本。'))
            sync('replace', { revision, attemptId: data.attemptId })
        }),
      )
      review.append(controls)
      status.textContent = '请对照两个版本，再选择如何继续。'
    }
    async function sync(mode, replacement) {
      if (busy || !current()) return
      const writing = mode !== 'read'
      const before = capture(packet, state)
      const queued = pending()
      if (writing && mode !== 'retry' && queued) return
      busy = true
      display()
      let operation
      const controller = new AbortController()
      const timer = setTimeout(() => controller.abort(), 20000)
      const cancelRequest = () => controller.abort()
      signal.addEventListener('abort', cancelRequest, { once: true })
      status.textContent = writing ? '正在保存…' : '正在读取…'
      try {
        if (writing) {
          operation =
            mode === 'retry'
              ? queued
              : {
                  packet: packet.id,
                  expectedOwner: owner,
                  requestId: Hub.id('sync').slice(5),
                  revision: replacement?.revision ?? state.cloudRevision ?? 0,
                  draft: before,
                  replaceAttemptId: replacement?.attemptId,
                }
          if (!operation || operation.blocked) return
          if (
            mode === 'retry' &&
            operation.draft.attemptId !== state.id &&
            !confirm('待同步快照属于另一次练习，请核对后确认同步。')
          )
            return
          if (mode !== 'retry' && opt.checked && !OfflineWorkspace.write(packet.id, operation))
            throw Error('本机空间不足，未建立待同步队列。请取消勾选后在线保存。')
        }
        const headers = { 'X-Exam-Draft-Owner': encodeURIComponent(owner) }
        const response = await StudySession.request(url, {
          cache: 'no-store',
          signal: controller.signal,
          ...(writing
            ? {
                method: 'POST',
                headers: { ...headers, 'Content-Type': 'application/json' },
                body: JSON.stringify(operation),
              }
            : { headers }),
        })
        const result = await response.json()
        if (!current()) return
        if (!response.ok) {
          if (response.status === 409) {
            conflicted = true
            if (operation && pending()?.requestId === operation.requestId)
              OfflineWorkspace.write(packet.id, { ...operation, blocked: true })
          }
          throw Error(result.error || '同步失败，请重试。')
        }
        if (writing) {
          OfflineWorkspace.remove(packet.id, operation.requestId)
          conflicted = false
          review.replaceChildren()
          if (operation.draft.attemptId === state.id) {
            state.cloudRevision = result.revision
            WrittenAttempt.persist()
          }
          status.textContent = changed(operation.draft, capture(packet, state))
            ? '已保存点击时的副本。后续修改尚未同步。'
            : '已保存本次点击时的作答。'
          return
        }
        if (!result.draft) {
          state.cloudRevision = result.revision
          conflicted = false
          review.replaceChildren()
          if (result.submitted) {
            const link = element('a', '打开已交答卷', 'text-link')
            link.href = '#attempt/' + encodeURIComponent(result.submitted.id)
            review.append(link)
            status.textContent = '这份云端草稿已交卷，未替换本机作答。'
          } else status.textContent = '此卷尚无跨设备草稿。'
          return
        }
        const data = decode(packet, result.draft)
        const now = capture(packet, state)
        const different =
          changed(before, now) ||
          (Object.values(now.answers).some((x) => x.trim()) &&
            (data.attemptId !== state.id ||
              difference(now, data).length ||
              JSON.stringify(now.flags) !== JSON.stringify(data.flags) ||
              JSON.stringify(now.manualScores) !== JSON.stringify(data.manualScores)))
        if (conflicted || pending() || different) compare(data, result.revision)
        else {
          busy = false
          restore(data, result.revision)
          if (current()) status.textContent = '已保留当前作答。'
        }
      } catch (error) {
        if (current())
          status.textContent =
            (error.name === 'AbortError' ? '同步超时，请重试。' : error.message || '网络暂不可用。') +
            (pending()
              ? ' 待同步快照仍保留。' + (conflicted ? '请读取云端对照。' : '可手动重试。')
              : ' 当前页面内容已保留。')
      } finally {
        clearTimeout(timer)
        signal.removeEventListener('abort', cancelRequest)
        busy = false
        if (current()) display()
      }
    }
    window.addEventListener(
      'online',
      () => {
        if (!current()) return
        const op = pending()
        if (op && !op.blocked && op.draft.attemptId === state.id && opt.checked && !conflicted && !busy)
          void sync('retry')
      },
      { signal },
    )
  }
  return { attach, detach, difference, decode, changed, capture }
})()
