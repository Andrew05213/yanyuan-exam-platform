'use strict'
const OralWorkspace = (() => {
  const e = (value) => Hub.e(value)
  const filters = new Map()
  let limit = 18
  const clean = (value) =>
    String(value ?? '')
      .normalize('NFKC')
      .trim()
      .toLocaleLowerCase()
  const key = () => Hub.school + '|' + Hub.languageFor(Hub.school)
  function pick(items, school, types, criteria) {
    const words = clean(criteria.query).split(/\s+/).filter(Boolean)
    return items.filter((item) => {
      if (criteria.type !== 'all' && criteria.type !== item.type) return false
      if (criteria.level !== 'all' && criteria.level !== item.level) return false
      if (Number(criteria.time) > 0 && item.prepSeconds + item.answerSeconds > Number(criteria.time))
        return false
      const content = clean(
        [
          school.name,
          school.short,
          types[item.type],
          item.title,
          item.prompt,
          item.text,
          item.language,
          ...(item.guide || []),
          ...(item.terms || []).map((term) => (typeof term === 'string' ? term : term?.term || '')),
        ].join(' '),
      )
      return words.every((word) => content.includes(word))
    })
  }
  function link(id = Hub.school, language = Hub.languageFor(id)) {
    return '#oral/' + e(id) + '/' + e(language)
  }
  function bank() {
    const id = Hub.school
    $('#screen').innerHTML = `<div class="oral-bank">
    <header class="page-heading page-heading--split"><div><h1>口试训练</h1></div>
     <button class="btn primary" data-hub="random-task">随机练一道</button></header>
    <section class="oral-filter" aria-label="筛选口试任务">
      <div class="oral-fields">
       <label>训练学校<select id="hub-oral-school">${Hub.schoolOptions()}</select></label>
       ${SchoolTracks.selector(id, false)}
       <label>题型<select id="hub-oral-type"></select></label>
       <label>层级<select id="hub-oral-level">${Hub.levelOptions()}</select></label>
       <label>用时上限<select id="oral-time"><option value="0">不限时间</option><option value="180">3 分钟</option><option value="300">5 分钟</option><option value="480">8 分钟</option></select></label>
      </div>
      <div class="oral-lookup">
        <label><span class="oral-reader-label">查找口试任务</span><input type="search" id="hub-oral-query" placeholder="查找题型、标题或原文"></label>
        <button class="btn secondary" data-oral="reset">清空筛选</button>
      </div>
      <div class="oral-summary"><p id="hub-filter-count" aria-live="polite"></p><a id="oral-school-link">学校训练说明 ↗</a></div>
    </section>
    <div class="oral-summary"><p>用时含准备和作答，仅供练习。</p><a id="oral-track-link">本组链接 ↗</a></div>
    <section id="hub-oral-results" class="oral-list" aria-label="口试任务"></section>
    <button class="btn secondary" data-oral="more" hidden>再看 18 项</button>
   </div>`
    $('#oral-time').onchange = () => Hub.filterOral()
    $('[data-oral="more"]').onclick = () => {
      const first = limit
      limit += 18
      results()
      document.querySelectorAll('#hub-oral-results h2 a')[first]?.focus()
    }
    $('[data-oral="reset"]').onclick = () => {
      filters.delete(key())
      refresh()
      $('#hub-oral-query').focus()
    }
    refresh()
  }
  function refresh() {
    const saved = filters.get(key())
    const types = Hub.typesFor(Hub.school)
    const subject = $('#hub-oral-type')
    if (!subject) return
    subject.innerHTML =
      '<option value="all">全部题型</option>' +
      types.map((t) => `<option value="${e(t)}">${e(Hub.data.types[t])}</option>`).join('')
    subject.value = types.includes(saved?.type) ? saved.type : 'all'
    $('#hub-oral-level').options[0].textContent = '全部'
    $('#hub-oral-level').value = saved?.level || 'all'
    $('#oral-time').value = saved?.time || '0'
    $('#hub-oral-query').value = saved?.query || ''
    const selected = $('#hub-oral-school').selectedOptions[0]
    const lang = Hub.languageFor(Hub.school)
    if (selected) selected.textContent = Hub.schoolLabel(Hub.schoolById(Hub.school))
    $('#oral-school-link').href = '#school/' + Hub.school + '/' + lang
    $('#oral-track-link').href = link()
    if (location.hash.startsWith('#oral/') && location.hash !== link())
      history.replaceState(history.state, '', link())
    filter(true)
  }
  function filter(restore = false) {
    if (!$('#hub-oral-school')) return
    Hub.school = $('#hub-oral-school').value
    limit = restore ? filters.get(key())?.limit || 18 : 18
    const criteria = {
      type: $('#hub-oral-type').value,
      level: $('#hub-oral-level').value,
      time: $('#oral-time').value,
      query: $('#hub-oral-query').value,
      limit,
    }
    filters.set(key(), criteria)
    const school = Hub.schoolById(Hub.school)
    const pool = HubEngine.oralPool(Hub.data, Hub.school, Hub.languageFor(Hub.school))
    Hub.filteredItems = pick(pool, school, Hub.data.types, criteria)
    $('#hub-filter-count').textContent =
      school.short + ' · ' + Hub.filteredItems.length + ' / ' + pool.length + ' 项'
    $('[data-hub="random-task"]').disabled = !Hub.filteredItems.length
    results()
  }
  function results() {
    filters.get(key()).limit = limit
    const cards = Hub.filteredItems.slice(0, limit)
    const language = Hub.languageFor(Hub.school)
    $('#hub-oral-results').innerHTML = cards.length
      ? cards
          .map((q) => {
            const href = '#task/' + Hub.school + '/' + q.id + '/' + language
            const seconds = q.prepSeconds + q.answerSeconds
            return `<article>
       <div><span>${e(Hub.data.types[q.type])} · ${e(q.level)} · ${e(q.language)}</span>
       <h2><a href="${e(href)}">${e(q.title)}</a></h2>
       <p>${e(q.prompt.slice(0, 130))}${q.prompt.length > 130 ? '…' : ''}</p></div>
       <div class="oral-length"><b>${Hub.fmt(seconds)}</b><span>准备 ${Hub.fmt(q.prepSeconds)} · 作答 ${Hub.fmt(q.answerSeconds)}</span></div>
      </article>`
          })
          .join('')
      : '<p class="notice" role="status">没有符合条件的任务，请放宽用时或清空筛选。</p>'
    $('[data-oral="more"]').hidden = cards.length >= Hub.filteredItems.length
  }

  function task(item, schoolId, run, d, total, guest) {
    const school = Hub.schoolById(schoolId)
    const language = d.targetLanguageId
    const title = Hub.data.languages[language]?.label
    const back = run
      ? '#packet/' + run.packetId
      : d.archiveId
        ? '#saved'
        : language
          ? link(schoolId, language)
          : '#oral'
    const reading = d.literatureWorkId && /^[A-Za-z0-9_-]{1,100}$/.test(d.literatureWorkId)
    const readingRoute = reading
      ? `<div class="toolbar"><a class="text-link" href="/literature?work=${encodeURIComponent(d.literatureWorkId)}#reader">回到作品</a><a class="text-link" href="/reading-notes">读书笔记</a></div>`
      : ''
    const translation = ['zh-en', 'en-zh'].includes(item.type)
    const timer = `<section class="oral-timer" aria-label="训练计时">
     <div class="oral-clock"><span id="hub-phase" role="status">准备阶段</span><strong id="hub-task-clock" role="timer" aria-label="本阶段剩余时间">${Hub.fmt(Hub.timer.remaining)}</strong></div>
     <p>准备 ${Hub.fmt(item.prepSeconds)} · 作答 ${Hub.fmt(item.answerSeconds)}</p>
     <div class="oral-tools">
      <button class="btn primary" data-hub="timer" id="hub-task-timer-button">开始准备</button>
      <button class="btn secondary" data-hub="answer-phase">直接作答</button>
      <button class="text-link" data-hub="finish-task">结束计时</button>
     </div>
     ${translation ? '<label class="hub-check"><input id="hub-hide-source" type="checkbox" checked> 作答时遮盖原文</label>' : ''}
    </section>`
    const prompt = `<article class="hub-task-prompt">
      <div class="oral-line"><h2>本题要求</h2><span>${e(item.language)} · ${e(item.level)}</span></div>
      <div class="hub-instruction">${e(item.prompt).replace(/\n/g, '<br>')}</div>
      ${
        item.text
          ? `<div class="oral-line"><h3>阅读或口译材料</h3><button class="text-link" data-hub="toggle-source" aria-controls="hub-source-panel">显示或遮盖原文</button></div>
       <div id="hub-source-panel" class="hub-source-panel ${item.language === 'English' ? 'english-copy' : ''}"><div class="hub-mask-note">原文已遮盖，先独立作答。</div><div class="hub-source-content">${Hub.paragraphs(item.text)}</div></div>`
          : ''
      }
      <div class="hub-source-note">${Hub.sourceLink(item)}${item.source?.note ? '<br>' + e(item.source.note) : ''}</div>${readingRoute}
     </article>`
    const tools = `<section class="oral-save">
      <h2>本次记录</h2>
      <p id="hub-total" ${total === null ? 'hidden' : ''}>${total === null ? '' : '历史录入分数 ' + total + ' / 100'}</p>
      ${guest ? '<p>访客可计时、本页作答与导出。刷新前请导出，登录后可以保存到学习档案。</p>' : '<button class="btn primary" data-hub="save-attempt" id="hub-save-attempt">保存作答与复盘</button>'}
      <span id="hub-save-status" role="status" class="hub-form-note"></span>
      <button class="btn secondary" data-hub="attempt-export">导出当前练习</button>
      <button type="button" class="btn secondary" data-hub="export-oral-original" hidden>导出本机原稿</button>
      <button type="button" class="btn secondary" data-hub="fork-oral" hidden>另存作答，保留云端版本</button>
      <a class="text-link" id="oral-saved-link" hidden>打开云端复盘</a>
      <button class="btn secondary" data-hub="again-oral" hidden>再练一次</button>
      ${run && run.index + 1 < run.total ? `<a class="btn secondary hub-next" href="#run/${e(run.packetId)}/${run.index + 1}">下一项任务 →</a>` : ''}
    </section>`
    $('#screen').innerHTML = `<div class="oral-sheet">
      <header class="oral-heading">
       <div class="oral-line"><a class="back-link" href="${e(back)}">← ${run ? '口试组合' : d.archiveId ? '学习档案' : '口试题库'}</a><span id="hub-draft-state" class="hub-cloud-state">${guest ? '访客练习 · 不上传' : d.meta ? '已保存云端' : '尚未保存'}</span></div>
       <p>${e(school?.short || schoolId)}${title ? ' · ' + e(title) : ''} · ${e(Hub.data.types[item.type])}${run ? ' · ' + (run.index + 1) + ' / ' + run.total : ''}</p>
       <h1>${e(item.title)}</h1>
      </header>
      <div class="oral-desk">
       <div class="oral-body">${prompt}
       <article class="hub-response">
        <div class="oral-line"><h2>作答与复盘</h2>
         ${guest ? '' : '<button class="text-link" data-oral-go="hub-record-button">前往录音 ↓</button>'}
         <button class="text-link" data-oral-go="oral-reflection">写复盘 ↓</button>
        </div>
        <section aria-labelledby="hub-oral-content-title"><h3 id="hub-oral-content-title">内容质量</h3><label class="hub-field">作答转写或口头要点<textarea id="hub-answer" data-hub-field="answer" rows="6" maxlength="40000" placeholder="记录主要观点、例子和结论，或粘贴已核对的转写。">${e(d.answer)}</textarea></label>
        <div id="hub-oral-review" ${d.answerNeedsReview ? '' : 'hidden'}><p class="notice" role="status">录音已变化。请先核对作答文字，再确认用于本次批改。</p><button class="btn secondary" type="button" data-hub="confirm-oral-answer">确认使用当前文字</button></div>
        ${AIGrading.placeholder('oral', { assessment: !d.answerNeedsReview && d.aiAssessment?.answer === d.answer ? d.aiAssessment : null })}</section>
        ${Hub.oralAudioHTML(d)}
        <details class="hub-reference"><summary>展开参考思路、参考回答与追问</summary>${Hub.referenceHTML(item)}</details>
        <div class="hub-form-pair">
         <label class="hub-field">本次问题<textarea id="oral-reflection" data-hub-field="reflection" rows="4" maxlength="40000" placeholder="记录漏译、论证或表达上的问题">${e(d.reflection)}</textarea></label>
         <label class="hub-field">下次改进<textarea data-hub-field="nextStep" rows="4" maxlength="40000" placeholder="写下一条可执行的改进">${e(d.nextStep)}</textarea></label>
        </div>
       </article>
       </div>
       <div class="oral-rail">${timer}${tools}</div>
      </div>
    </div>`
    for (const button of document.querySelectorAll('[data-oral-go]')) {
      button.onclick = () => {
        let target = document.getElementById(button.dataset.oralGo)
        if (target?.disabled)
          target =
            document.querySelector(
              '#oral-local-clip:not([hidden]) button:not(:disabled),#hub-record-stop:not(:disabled)',
            ) || target
        target?.focus({ preventScroll: true })
        target?.scrollIntoView({ block: 'center', behavior: 'instant' })
      }
    }
  }
  return Object.freeze({ pick, bank, filter, refresh, task })
})()
