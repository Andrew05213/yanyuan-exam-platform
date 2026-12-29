'use strict'
// Photos and OCR suggestions belong to one editor in one live account.
// No selection, preview, or automatic retry submits a file.
const EssayPhotos = (() => {
  let batch = null,
    run = null
  const undo = new WeakMap()
  function active(draft) {
    return (
      !!draft &&
      draft === WritingUI.draft &&
      PublicApp.session.authenticated &&
      !!PublicApp.session.userId &&
      StudySession.current() &&
      !!$('#essay-original')
    )
  }
  function staged() {
    return !!batch && batch.draft === WritingUI.draft && batch.owner === PublicApp.session.userId
  }
  function notice(value) {
    const node = $('#essay-photo-note')
    if (node) node.textContent = value
  }
  function dispose() {
    if (batch) {
      batch.controller?.abort()
      for (const item of batch.items) URL.revokeObjectURL(item.src)
      batch = null
    }
  }
  function beforeUnload(event) {
    if (batch || run?.preview) {
      event.preventDefault()
      event.returnValue = ''
    }
  }
  function leave() {
    dispose()
    stop()
    run = null
  }
  function allow() {
    if (!batch && !run) return true
    return confirm(
      '离开会停止识别，并清除未提交的照片和未应用的识别结果。已录入的原稿文字与已确认的照片保持不变。继续离开？',
    )
  }
  function shell() {
    return '<div id="essay-local-photos" hidden></div><p class="hub-form-note" id="essay-photo-note" role="status"></p>'
  }
  function refresh() {
    const d = WritingUI.draft
    if (!active(d)) return
    const ui = WritingUI
    const holder = $('#essay-local-photos')
    const busy = ui.ocrRunning || ui.uploading || Hub.busy
    const controls = document.querySelectorAll(
      '[data-flow="essay-gallery"],[data-flow="essay-camera"],[data-flow="essay-crop"],[data-flow="essay-crop-select"],[data-flow="essay-rotate"],[data-flow="remove-essay-image"]',
    )
    for (const b of controls) b.disabled = busy || staged() || !!d.firstReview || !!run?.preview
    if (holder) {
      holder.hidden = !staged()
      holder.innerHTML = staged()
        ? '<h3>本机预览</h3><div class="essay-film">' +
          batch.items
            .map(
              (item) =>
                '<figure><img src="' +
                Hub.e(item.src) +
                '" alt=""><figcaption>' +
                Hub.e(item.name) +
                '</figcaption></figure>',
            )
            .join('') +
          '</div><p>只向本账号上传所选照片。上传后请保存原稿，完成档案关联。</p><div class="toolbar"><button data-flow="essay-send" class="btn primary" ' +
          (busy ? 'disabled' : '') +
          '>' +
          (ui.uploading
            ? '保存中…'
            : batch.retry
              ? '重试未确认的照片'
              : batch.original
                ? '上传并替换本页'
                : '确认上传 ' + batch.items.length + ' 张') +
          '</button><button data-flow="essay-discard" class="btn secondary" ' +
          (busy ? 'disabled' : '') +
          '>取消</button></div>'
        : ''
    }
    const button = $('#essay-ocr-button')
    if (button) button.disabled = !!d.firstReview || busy || staged() || !d.images.length || !!run?.preview
    const link = $('[data-flow="undo-photo"]')
    if (link) {
      link.hidden = !undo.has(d)
      link.disabled = staged() || busy || !!run?.preview
    }
    EssayDraft.display(ui)
  }
  function showImages() {
    const ui = WritingUI
    if (!active(ui.draft)) return
    $('#essay-photos').innerHTML = ui.imagesHTML()
    const history = undo.has(ui.draft)
    if (history)
      $('#essay-photos').insertAdjacentHTML(
        'beforeend',
        '<button class="text-link" type="button" data-flow="undo-photo">撤销上次照片改动</button>',
      )
    refresh()
  }
  function prepare(files, replace = null) {
    const ui = WritingUI,
      draft = ui.draft
    if (
      !active(draft) ||
      !files.length ||
      draft.firstReview ||
      staged() ||
      run ||
      Hub.busy ||
      (ui.uploading && !replace)
    )
      return
    if (!replace && files.length + draft.images.length > 12) {
      notice('最多可关联 12 张照片，请减少张数。')
      return
    }
    if (
      files.some(
        (f) =>
          !['image/jpeg', 'image/png', 'image/webp'].includes(f.type) || !f.size || f.size > 8 * 1024 * 1024,
      )
    ) {
      notice('请选择 JPEG、PNG 或 WebP 照片，单张不超过 8 MB。当前批次没有上传。')
      return
    }
    if (replace && draft.images[replace.index] !== replace.original) return
    const items = files.map((file) => ({
      file,
      name: file.name,
      id: Hub.id('asset'),
      src: URL.createObjectURL(file),
    }))
    batch = { draft, items, hash: location.hash, owner: PublicApp.session.userId, ...replace }
    refresh()
    notice('尚未上传。请先核对本机预览。')
    $('#essay-local-photos')?.scrollIntoView({ block: 'nearest' })
  }
  function invalidate(ui) {
    ui.draft.textConfirmed = false
    ui.draft.verification = '等待核对'
    $('#essay-confirm').checked = false
    EssayDraft.changed(ui)
    showImages()
  }
  function modify(transform) {
    const ui = WritingUI,
      d = ui.draft
    if (!active(d) || d.firstReview || ui.uploading || ui.ocrRunning || Hub.busy || staged() || run?.preview)
      return
    ui.readDraft()
    undo.set(d, { images: [...d.images], page: ui.photoPage })
    transform(d.images)
    invalidate(ui)
  }
  function revert() {
    const ui = WritingUI,
      d = ui.draft,
      saved = undo.get(d)
    if (
      !saved ||
      !active(d) ||
      d.firstReview ||
      ui.uploading ||
      ui.ocrRunning ||
      Hub.busy ||
      staged() ||
      run?.preview
    )
      return
    undo.delete(d)
    d.images = saved.images
    ui.photoPage = saved.page
    invalidate(ui)
  }
  async function send() {
    const ui = WritingUI,
      d = ui.draft,
      current = batch
    if (!staged() || !active(d) || ui.uploading || ui.ocrRunning || d.firstReview || Hub.busy) return
    const here = () => active(d) && batch === current && staged()
    ui.readDraft()
    ui.uploading = true
    refresh()
    try {
      while (here() && current.items.length) {
        const file = current.items[0]
        const controller = new AbortController()
        current.controller = controller
        const limit = setTimeout(() => controller.abort(), 45000)
        let data
        try {
          const res = await StudySession.request('/api/attachments', {
            method: 'POST',
            credentials: 'same-origin',
            headers: {
              'Content-Type': file.file.type,
              'X-File-Name': encodeURIComponent(file.name),
              'X-Hezhi-Upload-Id': file.id,
            },
            body: file.file,
            signal: controller.signal,
          })
          data = await res.json()
          if (!res.ok) throw Error(data.error || '未能保存照片')
          if (data.id !== file.id || data.size !== file.file.size) throw Error('照片回执与请求不一致')
        } finally {
          clearTimeout(limit)
        }
        if (!here()) return
        if (current.original && d.images[current.index] !== current.original)
          throw Error('原图已变化，请重新选择')
        if (!current.undo) {
          undo.set(d, { images: [...d.images], page: ui.photoPage })
          current.undo = true
        }
        if (current.original) d.images[current.index] = data
        else d.images.push(data)
        ui.photoPage = current.original ? current.index : d.images.length - 1
        current.items.shift()
        URL.revokeObjectURL(file.src)
        invalidate(ui)
      }
      if (here()) {
        dispose()
        notice('照片已上传，请核对文字并保存档案。')
      }
    } catch (error) {
      if (here()) {
        current.retry = true
        notice((error.name === 'AbortError' ? '上传超时' : error.message) + '。仅需重试尚未确认的照片。')
      }
    } finally {
      ui.uploading = false
      if (active(d)) refresh()
    }
  }
  function previewHTML() {
    return '<section id="essay-ocr-preview" hidden><h3>待核对的识别结果</h3><p>识别结果尚未写入原稿。应用后请逐字确认。手写和混排文字可能出现识别错误。</p><textarea id="essay-ocr-output" aria-label="识别建议" rows="8" readonly></textarea><div class="toolbar"><button type="button" class="btn primary" data-flow="essay-ocr-use">应用到原稿</button><button type="button" class="btn secondary" data-flow="essay-ocr-drop">保留手动原稿</button></div></section>'
  }
  function stop() {
    if (!run) return
    const job = run
    job.cancelled = true
    job.abort?.()
    job.ui.ocrController?.abort()
    job.ui.cancelled = true
    if (job.preview) run = null
    if (active(job.draft)) {
      if ($('#essay-ocr-preview')) $('#essay-ocr-preview').hidden = true
      if ($('#essay-ocr-progress')) $('#essay-ocr-progress').textContent = '已保留当前手动原稿。'
      refresh()
    }
  }
  function workerActive(id) {
    return !!run && run === id && !run.cancelled && active(run.draft) && run.token === Hub.routeToken
  }
  function apply() {
    const job = run
    if (!job?.preview || !workerActive(job)) return
    const ui = job.ui,
      d = job.draft
    ui.readDraft()
    if (d.images.length !== job.images.length || d.images.some((p, i) => p !== job.images[i])) {
      stop()
      return
    }
    if (d.originalText && !confirm('应用识别结果会替换当前文字。可以恢复替换前的手动原稿。继续？')) return
    d.previousTranscription = d.originalText
    d.originalText = job.preview.text
    d.images = job.preview.images
    d.status = 'transcription-check'
    $('#essay-original').value = d.originalText
    $('#essay-wordcount').textContent = WorkflowEngine.countWords(d.originalText) + ' words'
    $('#essay-ocr-preview').hidden = true
    $('#essay-ocr-progress').textContent = '已应用识别结果，请对照原图核对。'
    run = null
    const undoText = $('[data-flow="restore-transcription"]')
    if (undoText) undoText.hidden = !d.previousTranscription
    invalidate(ui)
    $('#essay-original').focus()
  }
  async function recognize() {
    const ui = WritingUI,
      d = ui.draft
    if (!active(d) || staged() || run || !d.images.length || d.firstReview || ui.uploading || Hub.busy) return
    ui.readDraft()
    const job = { ui, draft: d, token: Hub.routeToken, hash: location.hash, images: [...d.images] }
    run = job
    const cancellation = new Promise((_, reject) => {
      job.abort = () => reject(Error('已停止识别'))
    })
    const step = async (promise) => {
      const result = await Promise.race([promise, cancellation])
      if (!workerActive(job)) throw Error('识别已停止。')
      return result
    }
    const timeout = setTimeout(() => {
      job.expired = true
      job.abort()
      ui.ocrController?.abort()
    }, 150000)
    const label = $('#essay-ocr-progress')
    const output = []
    ui.ocrRunning = true
    ui.cancelled = false
    $('#essay-ocr-cancel').hidden = false
    refresh()
    let worker
    try {
      label.textContent = '准备本机识别…'
      const language = $('#essay-language').value === 'both' ? 'eng+chi_sim' : 'eng'
      await step(ui.loadOCR())
      worker = await step(ui.createOCRWorker(language, job))
      for (const [i, p] of job.images.entries()) {
        const controller = new AbortController()
        ui.ocrController = controller
        const response = await step(
          StudySession.request(ui.imageUrl(p), { credentials: 'same-origin', signal: controller.signal }),
        )
        if (!response.ok) throw Error('原稿照片读取失败，请重试。')
        const bytes = await step(response.arrayBuffer())
        const { data } = await step(worker.recognize(new Uint8Array(bytes), {}, { text: true, blocks: true }))
        const lines = (data.blocks || []).flatMap((block) =>
          (block.paragraphs || []).flatMap((para) => para.lines || []),
        )
        const recognized = lines
          .filter(
            (line) =>
              typeof line.text === 'string' &&
              line.text.trim() &&
              line.bbox &&
              ['x0', 'y0', 'x1', 'y1'].every((k) => Number.isFinite(line.bbox[k])) &&
              line.bbox.x1 > line.bbox.x0 &&
              line.bbox.y1 > line.bbox.y0,
          )
          .slice(0, 150)
          .map((line) => ({ text: line.text.trim().slice(0, 400), bbox: line.bbox }))
        const text = String(data.text || '').trim()
        if (!text) throw Error('第 ' + (i + 1) + ' 页没有识别到文字，请核对照片或手动录入。')
        output.push({ ...p, ocrText: text, ocrConfidence: data.confidence, ocrLines: recognized })
      }
      const text = output.map((p) => p.ocrText).join('\n\n')
      if (text.length > 40000) throw Error('识别文本超过 4 万字符，请分开处理。')
      if (!workerActive(job)) return
      job.preview = { text, images: output }
      $('#essay-ocr-output').value = text
      $('#essay-ocr-preview').hidden = false
      label.textContent = '已识别 ' + output.length + ' 页。原稿未改动，应用前请先核对下方文本。'
    } catch (error) {
      if (workerActive(job))
        label.textContent =
          (job.expired ? '本次识别超时。' : '识别未完成。' + error.message) +
          ' 仍可手动录入，已有原稿保持不变。'
    } finally {
      clearTimeout(timeout)
      job.finished = true
      if (worker)
        try {
          await worker.terminate()
        } catch {}
      if (run === job && !job.preview) run = null
      ui.ocrRunning = false
      ui.ocrController = null
      if (active(d)) {
        $('#essay-ocr-cancel').hidden = true
        refresh()
      }
    }
  }
  function action(name, button) {
    if (name === 'essay-send') return send()
    if (name === 'essay-discard' && staged() && !WritingUI.uploading) {
      dispose()
      notice('本批照片未继续上传。')
      refresh()
    }
    if (name === 'undo-photo') revert()
    if (name === 'remove-essay-image') modify((images) => images.splice(Number(button.dataset.index), 1))
    if (name === 'essay-ocr-use') apply()
    if (name === 'essay-ocr-drop' || name === 'cancel-ocr') stop()
    if (name === 'ocr-essay') return recognize()
  }
  function blocked() {
    return !!batch || !!run
  }
  function route(push) {
    if (!allow()) {
      const hash = batch?.hash || run?.hash
      if (!push && hash) history.replaceState(history.state, '', hash)
      return false
    }
    leave()
    return true
  }
  return Object.freeze({
    prepare,
    refresh,
    showImages,
    leave,
    workerActive,
    shell,
    previewHTML,
    action,
    route,
    blocked,
    beforeUnload,
  })
})()
