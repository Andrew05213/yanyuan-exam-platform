'use strict'
// A review is tied to a saved version. Retrying an unknown response uses
// the same request ID, source hash, revision and review.
const EssayReview = (() => {
  const pending = new Map()
  const loadKey = (r) => 'hz-essay-review:' + encodeURIComponent(PublicApp.session.userId) + ':' + r.id
  const current = (ui, r, token) =>
    StudySession.current() && ui.record === r && token === Hub.routeToken && !!$('#essay-review-json')
  let importing = false
  function remember(r, body) {
    const key = loadKey(r)
    if (body) pending.set(key, body)
    else pending.delete(key)
    try {
      if (body) sessionStorage.setItem(key, JSON.stringify(body))
      else sessionStorage.removeItem(key)
    } catch {
      if (body) toast('无法保存导入回执。请保留批改文件，刷新前确认档案状态。')
    }
  }
  function restore(ui) {
    const r = ui.record,
      box = $('#essay-review-json')
    if (!r || !box || !StudySession.current()) return
    const key = loadKey(r)
    let prior = pending.get(key)
    if (!prior) {
      try {
        prior = JSON.parse(sessionStorage.getItem(key) || 'null')
      } catch {}
    }
    if (
      !prior ||
      prior.essayId !== r.id ||
      !prior.review ||
      typeof prior.requestId !== 'string' ||
      !/^essay-review-[a-zA-Z0-9_-]{12,72}$/.test(prior.requestId)
    )
      return
    const status = $('#essay-review-status')
    if (r.payload.reviews?.some((row) => row?.delivery?.requestId === prior.requestId)) {
      remember(r, null)
      status.textContent = '已从云端核对上次批改回执，无需再次导入。'
      return
    }
    pending.set(key, prior)
    box.value = JSON.stringify(prior, null, 2)
    status.textContent = '上次导入尚未确认。请先核对云端记录，可重试原批改。'
    for (const block of document.querySelectorAll('.essay-review-import,.essay-review-import details'))
      block.open = true
  }
  function file(ui, input) {
    const r = ui.record,
      f = input.files[0],
      token = Hub.routeToken
    input.value = ''
    if (!f || !r) return
    if (f.size > 750000) {
      toast('批改文件过大。')
      return
    }
    const box = $('#essay-review-json')
    if (!box) return
    const old = box.value
    f.text().then(
      (text) => {
        if (current(ui, r, token) && box === $('#essay-review-json') && box.value === old) box.value = text
      },
      () => {
        if (current(ui, r, token) && box === $('#essay-review-json')) toast('无法读取批改文件。')
      },
    )
  }
  async function send(ui) {
    if (importing || Hub.busy) return
    const r = ui.record,
      token = Hub.routeToken
    if (!r || ui.dirty || !r.sourceHash) {
      toast('请先保存并刷新当前原稿，再导入批改。')
      return
    }
    const node = $('#essay-review-status'),
      box = $('#essay-review-json'),
      button = $('[data-flow="import-essay-review"]')
    if (!node || !box || !current(ui, r, token)) return
    importing = true
    button.disabled = true
    const raw = box.value
    try {
      const input = JSON.parse(
        raw
          .trim()
          .replace(/^\x60{3}(?:json)?\s*/i, '')
          .replace(/\s*\x60{3}$/, ''),
      )
      if (input.essayId !== r.id || input.sourceHash !== r.sourceHash)
        throw Error('该批改与当前档案或原稿指纹不一致，请重新核对。')
      if (input.expectedRevision !== undefined && input.expectedRevision !== r.revision)
        throw Error('该批改对应另一版原稿。请对照题目和原稿后重新导出批改请求。')
      const old = pending.get(loadKey(r))
      const same =
        old &&
        old.expectedRevision === r.revision &&
        old.sourceHash === r.sourceHash &&
        JSON.stringify(old.review) === JSON.stringify(input.review)
      if (
        old &&
        !same &&
        !confirm('另有一条待确认批改。请先核对档案。确认改为提交现在的内容并替换本标签页的待确认记录？')
      )
        return
      if (
        !same &&
        input.expectedRevision === undefined &&
        !confirm('旧版批改只有原稿指纹，请核对题目和字数要求也未改变。确认导入？')
      )
        return
      const body = same
        ? old
        : {
            essayId: r.id,
            sourceHash: r.sourceHash,
            expectedRevision: r.revision,
            requestId: Hub.id('essay-review'),
            review: input.review,
          }
      remember(r, body)
      node.textContent = '正在核对原稿并保存批改…'
      const { record } = await StudyFlow.request('/api/essays/review', body)
      if (!StudySession.current()) return
      if (record?.id !== r.id || record.revision !== r.revision + 1)
        throw Error('回执版本不符，请刷新云端记录核对。')
      remember(r, null)
      if (!current(ui, r, token) || box !== $('#essay-review-json')) return
      if (ui.uploading || ui.ocrRunning || (typeof EssayPhotos !== 'undefined' && EssayPhotos.blocked())) {
        node.textContent = '原批改已保存。照片与识别结果还在本页，请核对后另存为修改稿。'
        return
      }
      if (ui.dirty || box.value !== raw) {
        node.textContent = '原批改已保存。当前修改仍保留，请导出后再刷新。'
        return
      }
      await ui.load(r.id)
      if (ui.record?.id === r.id && StudySession.current()) toast('逐句批改已归档，首次批改保留。')
    } catch (e) {
      if (!current(ui, r, token) || box !== $('#essay-review-json')) return
      if ([400, 404, 409, 413].includes(e.status)) remember(r, null)
      node.textContent = e instanceof SyntaxError ? 'JSON 格式不完整，请核对完整代码块。' : e.message
    } finally {
      importing = false
      button.disabled = false
    }
  }
  return Object.freeze({ send, restore, file })
})()
