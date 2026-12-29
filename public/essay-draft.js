'use strict'
// One local slot per account and archived essay, plus one for a new draft.
// A lost receipt freezes the outgoing snapshot, never the editable text.
const EssayDraft = (() => {
  const states = new WeakMap()
  const clone = (x) => JSON.parse(JSON.stringify(x))
  const same = (x, y) => JSON.stringify(x) === JSON.stringify(y)
  const active = () => PublicApp.session.authenticated && !!PublicApp.session.userId && StudySession.current()
  const validId = (id) => typeof id === 'string' && /^[a-zA-Z0-9_-]{1,90}$/.test(id)
  const known = (school) => typeof school === 'string' && (school === 'legacy' || !!Hub.schoolById(school))
  function validate(d) {
    if (
      !d ||
      typeof d !== 'object' ||
      Array.isArray(d) ||
      (d.schema != null && d.schema !== 1) ||
      typeof d.originalText !== 'string' ||
      d.originalText.length > 40000 ||
      !Array.isArray(d.images) ||
      d.images.length > 12 ||
      d.images.some((p) => !p || typeof p.id !== 'string' || !/^asset-[a-f0-9-]{36}$/.test(p.id))
    )
      throw Error('原稿内容或照片信息不完整，请先导出原件。')
    if (d.kind != null && !['translation', 'writing'].includes(d.kind)) throw Error('请先核对原稿类型。')
    if (d.textConfirmed != null && typeof d.textConfirmed !== 'boolean') throw Error('核对状态不完整。')
    for (const key of ['schoolId', 'title', 'prompt', 'wordLimit', 'previousTranscription'])
      if (d[key] != null && typeof d[key] !== 'string') throw Error('原稿信息不完整。')
    for (const key of ['reviews', 'transcriptionHistory'])
      if (d[key] != null && !Array.isArray(d[key])) throw Error('历史记录格式不完整，请先导出原件。')
    return d
  }
  function decode(value, id) {
    const v = value
    if (
      !v ||
      v.version !== 1 ||
      v.id !== id ||
      !Number.isSafeInteger(v.revision) ||
      v.revision < (id ? 1 : 0) ||
      (!id && v.revision !== 0) ||
      !known(validate(v.draft).schoolId)
    )
      throw Error()
    const intent = v.pending
    if (intent) {
      if (
        !known(validate(intent.editor).schoolId) ||
        !validId(intent.id) ||
        (id ? id !== intent.id : !intent.id.startsWith('essay-')) ||
        intent.revision !== v.revision ||
        typeof intent.title !== 'string' ||
        !intent.title.trim() ||
        intent.title.length > 180 ||
        !known(validate(intent.payload).schoolId)
      )
        throw Error()
    }
    return v
  }
  function open(id) {
    const key =
      'hezhi-essay-v1:' + encodeURIComponent(PublicApp.session.userId) + ':' + (id ? 'archive:' + id : 'new')
    return DraftSlot.open(key, (value) => decode(value, id))
  }
  function attach(ui, record = null, draft = null, allowRestore = true) {
    if (!active()) return false
    const id = record?.id || null
    if (
      record &&
      (!validId(id) ||
        record.kind !== 'essay' ||
        !Number.isSafeInteger(record.revision) ||
        record.revision < 1 ||
        !known(record.schoolId))
    )
      throw Error('原稿档案元数据不完整，请导出原件。')
    const slot = open(id)
    if (!allowRestore && (slot.value || slot.blocked)) {
      toast('本机已有一份新原稿。请先打开作文与翻译，保存或导出后再新建。')
      return false
    }
    const local = slot.value
    const original = record
      ? { ...validate(clone(record.payload)), schoolId: record.schoolId, title: record.title }
      : draft || ui.blank()
    const visible = local?.draft || original
    const changed = !!local && local.revision !== (record?.revision || 0)
    const replay =
      changed &&
      local.pending &&
      local.revision + 1 === record?.revision &&
      local.pending.id === record.id &&
      local.pending.title === record.title &&
      same(local.pending.payload, record.payload)
    states.set(visible, {
      slot,
      id,
      revision: local?.revision ?? record?.revision ?? 0,
      pending: local?.pending || null,
      conflict: changed && !replay,
      cloud: changed && !replay ? record : null,
    })
    ui.draft = visible
    ui.record = record
    ui.photoPage = 0
    ui.dirty = !!local || !!draft
    if (draft && !local) persist(ui)
    return true
  }
  function state(ui) {
    if (!ui.draft || !active()) return
    const s = states.get(ui.draft)
    if (s) return s.slot.current() ? s : undefined
    // Old controllers can open an editor directly. Never overwrite a slot
    // that has not been read and restored by this page.
    const id = ui.record?.id || null,
      slot = open(id)
    if (slot.value) return
    const value = {
      slot,
      id,
      revision: ui.record?.revision || 0,
      pending: null,
      conflict: false,
      cloud: null,
    }
    states.set(ui.draft, value)
    return value
  }
  function detail(ui) {
    const s = state(ui)
    if (!s) return ''
    if (s.conflict) return '云端已有另一版本。本机修改已保留，可对照后另存。'
    if (s.pending) return '上次提交尚未确认。重试只发送当时的版本，当前修改会保留。'
    if (ui.dirty)
      return s.slot.scope === 'local' && !s.slot.warning ? '本机草稿 · 待保存到档案' : '有未保存的修改'
    return ui.record ? '已确认版本 ' + ui.record.revision : '尚未保存'
  }
  function display(ui) {
    const s = state(ui)
    if (!s || !$('#essay-original')) return
    if (s.pending && $('#essay-school')) $('#essay-school').disabled = true
    const status = $('#essay-draft-status')
    if (status) status.textContent = [detail(ui), s.slot.warning].filter(Boolean).join(' ')
    const abandon=$('[data-flow="reset-essay-draft"]')
    if(abandon)abandon.hidden=!ui.dirty||s.saving||s.slot.blocked||!!s.pending&&!s.conflict
    const label = $('#essay-save-button')
    if (label) {
      label.disabled = !!(
        s.conflict ||
        s.saving ||
        ui.uploading ||
        ui.ocrRunning ||
        (typeof EssayPhotos !== 'undefined' && EssayPhotos.blocked())
      )
      label.textContent = s.saving
        ? '正在保存…'
        : s.pending
          ? '重试上次保存'
          : s.conflict
            ? '请先处理版本差异'
            : ui.record
              ? '保存档案'
              : '保存原稿与照片'
    }
    const copy = $('[data-flow="fork-essay"]'),
      original = $('[data-flow="raw-essay"]')
    if (copy) copy.hidden = !s.conflict
    if (original) original.hidden = !s.slot.blocked
    const comparison = $('#essay-diff')
    if (comparison) {
      comparison.hidden = !s.conflict
      const text = comparison.querySelector('pre')
      if (text)
        text.textContent = s.cloud
          ? [
              '云端版本 ' + s.cloud.revision,
              s.cloud.title,
              s.cloud.payload.prompt,
              s.cloud.payload.originalText,
            ]
              .filter(Boolean)
              .join('\n\n')
          : '云端版本暂不可用，可以先导出本机作答。'
    }
  }
  function persist(ui) {
    const s = state(ui)
    if (!s) return false
    const saved = s.slot.write({
      version: 1,
      id: s.id,
      revision: s.revision,
      draft: ui.draft,
      pending: s.pending,
    })
    display(ui)
    return saved
  }
  function changed(ui) {
    ui.dirty = true
    persist(ui)
  }
  function snapshot(d, old) {
    const p = clone(d)
    if (old?.firstReview?.total === null && !old.textConfirmed && p.originalText !== old.originalText) {
      p.transcriptionHistory = [
        ...(old.transcriptionHistory || []),
        {
          originalText: old.originalText,
          firstReview: old.firstReview,
          latestReview: old.latestReview || null,
          reviews: old.reviews || [],
          images: old.images,
        },
      ]
      delete p.firstReview
      delete p.latestReview
      p.reviews = []
      p.textConfirmed = false
      p.verification = '等待核对'
    }
    p.status = p.firstReview ? 'reviewed' : p.textConfirmed ? 'ready' : 'transcription-check'
    return p
  }
  function exported(ui, raw = false) {
    const s = state(ui)
    if (!s) return
    const bytes = raw
      ? s.slot.original
      : JSON.stringify(
          { version: 1, id: s.id, revision: s.revision, draft: ui.draft, pending: s.pending },
          null,
          2,
        )
    if (bytes)
      Hub.download(
        raw ? '原稿本机原件.txt' : '写作原稿与保存状态.json',
        bytes,
        raw ? 'text/plain;charset=utf-8' : 'application/json',
      )
  }
  function separate(ui) {
    if (!active() || ui.uploading || ui.ocrRunning || Hub.busy) return
    ui.readDraft()
    const old = ui.draft,
      s = state(ui)
    if (!s || (!s.id && !s.conflict) || (s.pending && !s.conflict)) return
    const next = {
      ...ui.blank(),
      kind: old.kind || 'writing',
      schoolId: old.schoolId,
      title: ((old.title || '原稿') + ' · 修改稿').slice(0, 160),
      prompt: old.prompt || '',
      wordLimit: old.wordLimit || '',
      originalText: old.originalText,
      images: clone(old.images),
      previousEssayId: s.id || s.pending?.id,
    }
    if (!s.id) {
      if (!s.slot.current() || s.slot.blocked) return
      states.set(next, { slot: s.slot, id: null, revision: 0, pending: null, conflict: false, cloud: null })
      ui.record = null
      ui.draft = next
      changed(ui)
    } else if (!attach(ui, null, next, false)) return
    history.replaceState(null, '', '#writing')
    ui.renderEditor()
    $('#essay-original')?.focus()
  }
  async function save(ui) {
    if (!active() || Hub.busy) return
    if (typeof EssayPhotos !== 'undefined' && EssayPhotos.blocked()) {
      toast('请先确认或取消照片和识别结果。')
      return
    }
    if (ui.uploading || ui.ocrRunning) {
      toast('请等待照片保存或识别结束。')
      return
    }
    ui.readDraft()
    const d = ui.draft,
      s = state(ui),
      token = Hub.routeToken
    if (!s || s.conflict || s.saving) return
    const here = () => active() && ui.draft === d && Hub.routeToken === token && !!$('#essay-original')
    const report = (message) => {
      if (here()) {
        const label = $('#essay-status')
        if (label) label.textContent = message
        toast(message)
      }
    }
    if (!s.pending) {
      if (!d.originalText.trim() && !d.images.length) {
        report('请填写原稿或上传照片。')
        return
      }
      if (s.id && !ui.dirty && ui.record) {
        report('当前版本已保存。')
        return
      }
      const payload = snapshot(d, ui.record?.payload)
      const title =
        d.title ||
        (Hub.schoolById(d.schoolId)?.short || '练习') +
          ' · 主观题原稿 ' +
          new Date().toLocaleDateString('zh-CN')
      s.pending = { id: s.id || Hub.id('essay'), revision: s.revision, title, payload, editor: clone(d) }
    }
    const intent = s.pending
    const previousSchool = $('#essay-school')
    if (previousSchool) previousSchool.disabled = true
    s.saving = true
    Hub.busy = true
    changed(ui)
    try {
      const meta = await Hub.store('essay', intent.payload.schoolId, intent.title, intent.payload, {
        id: intent.id,
        revision: intent.revision,
      })
      if (!active() || ui.draft !== d) return
      if (meta.id !== intent.id || meta.revision !== intent.revision + 1)
        throw Error('保存回执与本次请求不符，请核对档案。')
      const confirmed = {
        ...meta,
        kind: 'essay',
        title: intent.title,
        schoolId: intent.payload.schoolId,
        payload: clone(intent.payload),
      }
      let record = confirmed
      try {
        const cloud = await Hub.api('?id=' + encodeURIComponent(meta.id))
        if (cloud?.id === meta.id && cloud.kind === 'essay' && cloud.revision >= meta.revision) {
          validate(cloud.payload)
          if (cloud.revision > meta.revision || same(cloud.payload, intent.payload)) record = cloud
        }
      } catch {
        // A follow-up read is optional. The acknowledged revision has already
        // committed and must never turn into another new essay.
      }
      if (!active() || ui.draft !== d) return
      const edited = !same(d, intent.editor)
      const oldSlot = s.slot
      if (!s.id && edited) {
        const destination = open(meta.id)
        if (destination.value || destination.blocked) {
          report('云端已确认，但目标档案还有本机草稿。请先导出当前文字，再打开档案核对。')
          return
        }
        s.slot = destination
      }
      ui.record = record
      s.pending = null
      s.id = meta.id
      s.revision = meta.revision
      if (here()) history.replaceState(null, '', '#essay/' + meta.id)
      if (edited) {
        // Carry a provisional transcription correction forward exactly once.
        if (intent.payload.transcriptionHistory?.length > (intent.editor.transcriptionHistory?.length || 0)) {
          d.transcriptionHistory = clone(intent.payload.transcriptionHistory)
          delete d.firstReview
          delete d.latestReview
          d.reviews = []
        }
        if (record.revision !== meta.revision) {
          s.conflict = true
          s.cloud = record
        }
        ui.dirty = true
        if (persist(ui) && oldSlot !== s.slot) oldSlot.clear()
        report('先前版本已保存，刚才的修改仍未保存。')
        return
      }
      oldSlot.clear()
      const currentPage = here()
      attach(ui, record)
      if (currentPage) {
        ui.renderEditor()
        toast(record.sourceHash ? '原稿已保存。' : '已保存。请刷新批改结果获取原稿指纹。')
      }
    } catch (error) {
      if (!active() || ui.draft !== d) return
      if (error.status === 409 || error.status === 404) {
        s.conflict = true
        try {
          const remote = await Hub.api('?id=' + encodeURIComponent(intent.id))
          if (remote.kind === 'essay' && remote.id === intent.id) s.cloud = remote
        } catch {}
      } else if ([400, 413, 415, 422].includes(error.status)) {
        s.pending = null
        if (here() && previousSchool && !s.id) previousSchool.disabled = false
      }
      if (!active() || ui.draft !== d) return
      changed(ui)
      report('保存未完成。' + error.message)
    } finally {
      Hub.busy = false
      s.saving = false
      if (here()) display(ui)
    }
  }
  function unreadable(record) {
    if (!active()) return
    const token = Hub.routeToken
    $('#screen').innerHTML =
      '<section class="hub-panel"><h1>这份原稿需要核对</h1><p>暂时无法安全读取原稿、照片或批改结构。云端内容已保留。</p><button type="button" class="btn secondary" id="download-unreadable-essay">导出原始档案</button> <a class="text-link" href="#writing">返回写作练习</a></section>'
    $('#download-unreadable-essay').onclick = () => {
      if (active() && Hub.routeToken === token)
        Hub.download('写作原档案.json', JSON.stringify(record, null, 2), 'application/json')
    }
  }
  function reset(ui){
    const s=state(ui)
    if(!s||!ui.dirty||s.saving||s.slot.blocked||s.pending&&!s.conflict||EssayPhotos.blocked())return
    if(!confirm('只放弃这份未保存的本机修改？云端档案和已上传的文件会保留。需要副本时请先取消并导出。'))return
    if(!s.slot.clear()){toast('本机草稿已变化，已停止清除。请先导出。');return}
    ui.draft=null
    ui.record=null
    ui.dirty=false
    navigate(s.id?'essay/'+s.id:'writing')
  }
  function tools() {
    return '<div class="essay-checkpoint"><p id="essay-draft-status" role="status"></p><div class="toolbar"><button class="text-link" data-flow="download-essay">导出当前原稿</button><button class="text-link" data-flow="reset-essay-draft" hidden>放弃本机修改</button><button class="text-link" data-flow="raw-essay" hidden>导出本机原件</button><button class="btn secondary" data-flow="fork-essay" hidden>另存修改稿，保留原档案</button></div><details id="essay-diff" hidden><summary>查看云端原稿，和下方本机版本对照</summary><pre style="white-space:pre-wrap;overflow-wrap:anywhere"></pre></details></div>'
  }
  return Object.freeze({
    attach,
    persist,
    display,
    save,
    changed,
    state,
    separate,
    exported,
    tools,
    validate,
    decode,
    unreadable,
    reset,
  })
})()
