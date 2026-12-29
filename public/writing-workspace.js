'use strict'
const WritingWorkspace = (() => {
  const e = (value) => Hub.e(value)
  function catalogue() {
    return [...(StudyFlow.data.writings || []), ...(StudyFlow.data.translations || [])]
  }
  function topic(id, member) {
    const row = catalogue().find((item) => item.materialId === id)
    if (!row) return false
    const ui = WritingUI,
      q = row.questions[0],
      kind = q.kind === 'writing' ? 'writing' : 'translation'
    Hub.page('writing', kind === 'writing' ? '英语作文' : '双向翻译')
    if (!member) {
      ui.guestKind = kind
      ui.guestIndex = StudyFlow.data[kind === 'writing' ? 'writings' : 'translations'].indexOf(row)
      ui.renderGuest()
      return true
    }
    ui.init()
    if (!ui.draft || ui.record) EssayDraft.attach(ui)
    if (ui.draft.materialId !== id) {
      const old = ui.draft
      if (
        ui.dirty &&
        (old.originalText ||
          old.images.length ||
          old.selfReview ||
          !old.materialId ||
          EssayDraft.state(ui)?.pending)
      ) {
        history.replaceState(null, '', '#writing')
        ui.renderEditor()
        toast('已恢复另一份未保存原稿。请先保存，再打开新题目。')
        return true
      }
      const school = row.schoolIds?.includes(Hub.school)
        ? Hub.school
        : row.schoolIds?.find((id) => Hub.schoolById(id)) || Hub.school
      const draft = {
        ...ui.blank(),
        materialId: id,
        kind,
        schoolId: school,
        title: label(row).slice(0, 160),
        prompt: [q.stem, q.text].filter(Boolean).join('\n\n'),
        wordLimit: q.wordLimit ? (q.limitMode === 'approx' ? '约 ' : '') + q.wordLimit + ' 词' : '',
      }
      // Reuse the open slot to preserve its original version guard.
      Object.assign(old, draft)
      EssayDraft.changed(ui)
    }
    ui.renderEditor()
    if (!ui.record) ui.search()
    return true
  }
  function label(row) {
    const q = row.questions[0]
    return q.prompt ? (Hub.schoolById(row.schoolIds?.[0])?.short || '写作') + ' · ' + q.prompt : row.title
  }
  function picker(p) {
    const group = (title, rows) =>
      `<optgroup label="${e(title)}">${rows.map((row) => `<option value="${e(row.materialId)}" ${p.materialId === row.materialId ? 'selected' : ''}>${e(label(row))}</option>`).join('')}</optgroup>`
    return `<div class="writing-topics">
     <label>公开题库<select id="essay-topic"><option value="">选择作文或双向翻译题</option>${group('英语作文', StudyFlow.data.writings)}${group('双向翻译', StudyFlow.data.translations)}</select></label>
     <button class="btn secondary" data-flow="essay-topic-open">打开题目</button>
   </div>`
  }
  function reference(d) {
    const m = catalogue().find((row) => row.materialId === d.materialId)
    if (!m) return ''
    const q = m.questions[0]
    return `<article class="writing-material"><div class="writing-section"><h2>本题要求</h2><a class="text-link" href="#writing/${e(m.materialId)}">公开原题 ↗</a></div>
    ${Hub.paragraphs(d.prompt)}
    <p class="hub-source-note">${e(m.source)}</p>
    <details class="hub-reference"><summary>${q.kind === 'writing' ? '展开原题提纲和分析' : '展开参考译文和分析'}</summary>
    ${q.reference ? Hub.paragraphs(q.reference) : ''}
    ${q.guide?.length ? '<ol>' + q.guide.map((text) => '<li>' + e(text) + '</li>').join('') + '</ol>' : ''}
    ${q.learningPoints?.length ? '<ul>' + q.learningPoints.map((text) => '<li>' + e(text) + '</li>').join('') + '</ul>' : ''}
    ${Hub.paragraphs(q.analysis)}
    </details></article>`
  }
  function schoolOptions(id) {
    const legacy = Hub.schoolById(id) ? '' : '<option selected value="' + e(id) + '">历史学校</option>'
    return legacy + Hub.schoolOptions(id)
  }
  function metadata(ui, d, locked) {
    return `<details class="writing-details"><summary>题目与档案信息 · ${e(Hub.schoolById(d.schoolId)?.short || '历史练习')} · ${e(d.kind === 'translation' ? '翻译' : '作文')}</summary>
    <div class="hub-form-pair">
     <label>学校<select id="essay-school" ${ui.record ? 'disabled' : ''}>${schoolOptions(d.schoolId)}</select></label>
     <label>训练类型<select id="essay-kind" ${locked ? 'disabled' : ''}>
       <option value="writing" ${d.kind !== 'translation' ? 'selected' : ''}>英语作文</option>
       <option value="translation" ${d.kind === 'translation' ? 'selected' : ''}>翻译或其他主观题</option></select></label>
    </div>
    <label>档案名称<input id="essay-title" maxlength="180" value="${e(d.title)}" placeholder="如 巴院观点作文 · 第一次原稿"></label>
    <label>题目与任务要求<textarea id="essay-prompt" rows="5" ${locked ? 'readonly' : ''} placeholder="粘贴完整题目。缺少题目时审题项只能暂评。">${e(d.prompt)}</textarea></label>
    <label>字数要求<input id="essay-wordlimit" maxlength="100" value="${e(d.wordLimit)}" ${locked ? 'readonly' : ''} placeholder="如 200—250 词"></label>
   </details>`
  }
  function self(d) {
    const prior = d.selfReview || {}
    return `<details class="writing-details writing-self" ${prior.notes || prior.next ? 'open' : ''}><summary>自己复盘</summary>
      <p>只记入这份原稿，不改变客观分、初评或复评。</p>
      <label>这次最想修正的一处<textarea id="essay-self-note" rows="3" maxlength="3000" placeholder="例如，主张和论据之间漏了一步，或原文的限定词没有译出。">${e(prior.notes)}</textarea></label>
      <label>下次要做什么<textarea id="essay-self-next" rows="2" maxlength="600" placeholder="写下一条可复查的行动">${e(prior.next)}</textarea></label>
    </details>`
  }
  function readSelf(d) {
    const note = $('#essay-self-note'),
      next = $('#essay-self-next')
    if (!note || !next) return
    if (note.value || next.value) d.selfReview = { version: 1, notes: note.value, next: next.value }
    else if (d.selfReview?.version === 1) delete d.selfReview
  }
  function count(text) {
    const han = (String(text).match(/[\p{Script=Han}]/gu) || []).length
    const words = WorkflowEngine.countWords(text)
    return (han ? han + ' 个汉字 · ' : '') + words + ' 个英文词'
  }
  function photos(ui, d, locked) {
    return `<details id="essay-pictures" class="flow-photo-panel writing-details" ${d.images.length ? 'open' : ''}><summary>照片与文字识别 · ${d.images.length} / 12 页</summary>
      <p>单张不超过 8 MB。确认后保存至个人账号，识别在当前浏览器完成。</p>
      <div class="toolbar no-print">
        <button class="btn secondary" data-flow="essay-gallery" ${locked ? 'disabled' : ''}>选择照片</button>
        <button class="btn secondary" data-flow="essay-camera" ${locked ? 'disabled' : ''}>拍照</button>
      </div>
      <input id="essay-photo-files" type="file" accept="image/jpeg,image/png,image/webp" multiple hidden>
      <input id="essay-camera-file" type="file" accept="image/*" capture="environment" hidden>
      ${EssayPhotos.shell()}
      <div class="flow-photo-list" id="essay-photos">${d.images.length ? ui.imagesHTML() : ''}</div>
      <div class="flow-ocr-controls no-print">
       <label>文字类型<select id="essay-language"><option value="eng">英语</option><option value="both">中文与英语</option></select></label>
       <button class="btn primary" data-flow="ocr-essay" id="essay-ocr-button" ${locked || !d.images.length ? 'disabled' : ''}>识别照片文字</button>
       <button class="btn ghost" data-flow="cancel-ocr" id="essay-ocr-cancel" hidden>停止识别</button>
      </div>
      <div id="essay-ocr-progress" class="hub-form-note" role="status"></div>
      ${EssayPhotos.previewHTML()}
      <button type="button" class="text-link" data-flow="restore-transcription" ${d.previousTranscription && !locked ? '' : 'hidden'}>恢复应用识别结果前的文字</button>
      <p>请对照原图核对。看不清处标记 [辨认不清]。</p>
   </details>`
  }
  function feedback(d) {
    return `<section class="writing-feedback no-print">
      <h2>批改与反馈</h2>
      ${AIGrading.placeholder(d.kind)}
      <details class="writing-details essay-review-import">
        <summary>使用已有的对话批改</summary>
        <p>请先保存原稿。下方请求会包含原文与题目，复制或发送给其他人前请自行核对分享范围。</p>
        <div class="toolbar">
         <button class="btn secondary" data-flow="copy-essay-request">复制批改请求</button>
         <button class="btn secondary" data-flow="export-essay">导出原稿与请求</button>
         <button class="btn secondary" data-flow="show-essay-request">展开请求文本</button>
        </div>
        <textarea id="essay-request" class="flow-full-textarea" rows="9" aria-label="批改请求" readonly hidden></textarea>
        <details class="writing-details">
          <summary>导入逐句批改 JSON</summary>
          <p>核对档案、原稿指纹和版本。批改需要覆盖每一句原文，按照六维百分制填写，后续复评保留首次批改。</p>
          <textarea id="essay-review-json" class="flow-full-textarea" rows="7" aria-label="批改 JSON" placeholder="粘贴完整 JSON 或从文件读取"></textarea>
          <div class="toolbar">
            <button class="btn primary" data-flow="import-essay-review">核对并归档批改</button>
            <button class="btn secondary" data-flow="review-json-file">选择 JSON 文件</button>
          </div>
          <input id="essay-review-file" type="file" accept="application/json,.json" hidden>
          <div id="essay-review-status" class="hub-form-note" role="status"></div>
        </details>
      </details>
    </section>`
  }
  function editor(ui) {
    const d = ui.draft,
      r = ui.record,
      locked = !!d.firstReview
    const textLocked = locked && !(d.firstReview.total === null && !d.textConfirmed)
    const material = reference(d)
    const header = r?.title || d.title || (d.kind === 'translation' ? '翻译练习' : '作文与翻译')
    $('#screen').innerHTML = `<div class="writing-workspace">
     <header class="writing-header">
       <div class="writing-section"><h1>${e(header)}</h1>
         <div class="toolbar">
          <button class="btn secondary" data-flow="new-essay">新建原稿</button>
          ${r ? '<button class="text-link" data-flow="refresh-essay">刷新批改结果</button>' : ''}
          <button class="text-link" data-flow="my-essays">我的原稿 ↓</button>
         </div>
       </div>
       ${EssayDraft.tools()}
       <div id="essay-status" class="hub-form-note" role="status"></div>
       ${!r && !d.materialId && !d.parentPacketId ? picker(d) : ''}
     </header>
     <div class="flow-essay-columns writing-editor">
       <div class="writing-source">
       ${material || (!d.prompt ? '' : `<article class="writing-material"><h2>题目与要求</h2>${Hub.paragraphs(d.prompt)}</article>`)}
       ${photos(ui, d, locked)}
       </div>
       <article class="hub-form writing-answer">
        <div class="writing-section"><h2>我的原稿</h2><span id="essay-wordcount" aria-live="off">${count(d.originalText)}</span></div>
        ${metadata(ui, d, locked)}
        ${locked ? `<div class="writing-section"><p>${textLocked ? '首次原稿已锁定' : '暂评原稿仍可校对，更正后保留原批改'}</p><button class="text-link" data-flow="duplicate-essay">另存修改稿 →</button></div>` : ''}
        <label><span class="writing-label">原稿文字</span><textarea id="essay-original" maxlength="40000" rows="12" ${textLocked ? 'readonly' : ''} placeholder="在这里作答，也可以先选择照片，识别后核对原文。">${e(d.originalText)}</textarea></label>
        <label class="hub-check"><input id="essay-confirm" type="checkbox" ${d.textConfirmed ? 'checked' : ''} ${textLocked ? 'disabled' : ''}>我已核对原文，保留原稿中的语法和拼写错误</label>
        ${self(d)}
        <button class="btn primary flow-wide" data-flow="save-essay" id="essay-save-button">保存原稿</button>
       </article>
     </div>
     ${feedback(d)}
     <div id="essay-reviews">${ui.reviewHTML()}</div>
     <section class="writing-files">
      <h2>我的原稿与批改档案</h2>
      <div class="writing-topics"><label>关键词<input id="essay-query" type="search" placeholder="题目、原句或词块"></label>
       <button class="btn secondary" data-flow="search-essays">检索</button>
      </div>
      <div id="essay-records"></div>
      <button class="btn secondary" data-flow="more-essays" hidden>查看更多档案</button>
     </section>
    </div>`
    EssayPhotos.refresh()
    EssayReview.restore(ui)
    if (ui.record) ui.search()
  }
  let sequence = 0,
    cursor = null,
    rows = []
  async function search(more = false) {
    const box = $('#essay-records')
    if (!box) return
    const query = $('#essay-query').value.trim()
    const owner = PublicApp.session.userId,
      token = Hub.routeToken,
      seq = ++sequence
    const current = () =>
      box === $('#essay-records') &&
      StudySession.current() &&
      PublicApp.session.userId === owner &&
      seq === sequence &&
      token === Hub.routeToken
    const button = $('[data-flow="more-essays"]')
    const params = new URLSearchParams({ kind: 'essay' })
    if (query) params.set('q', query)
    if (more && cursor?.query === query) {
      params.set('beforeTime', cursor.time)
      params.set('beforeId', cursor.id)
    } else {
      cursor = null
      rows = []
      box.textContent = '正在查找原稿…'
    }
    button.disabled = true
    try {
      const response = await Hub.api('?' + params)
      if (!current()) return
      const ids = new Set(rows.map((row) => row.id)),
        size = rows.length
      for (const row of response.records)
        if (!ids.has(row.id) && row.kind === 'essay') {
          rows.push(row)
          ids.add(row.id)
        }
      cursor = response.next ? { ...response.next, query } : null
      button.hidden = !cursor
      box.innerHTML = rows.length
        ? `<div class="record-list">${rows.map((r) => `<article class="record-row"><div class="record-detail"><h3><a href="#essay/${e(r.id)}">${e(r.title)}</a></h3><p>${e(Hub.schoolById(r.schoolId)?.short || '')} · ${e(r.subtype === 'translation' ? '翻译' : '作文')} · ${e(Hub.dateText(r.updatedAt, true))} · 版本 ${e(r.revision)}</p></div><a class="btn secondary" href="#essay/${e(r.id)}">打开 ↗</a></article>`).join('')}</div>`
        : `<div class="hub-empty">${query ? '没有匹配的原稿。' : '已保存的原稿会显示在这里。'}</div>`
      if (size) box.querySelectorAll('h3 a')[size]?.focus()
    } catch (error) {
      if (!current()) return
      if (rows.length) toast(error.message)
      else box.textContent = error.message
    } finally {
      if (current()) button.disabled = false
    }
  }
  return Object.freeze({ topic, editor, search, readSelf, count })
})()
