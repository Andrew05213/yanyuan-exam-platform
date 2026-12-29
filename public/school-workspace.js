'use strict'
// Views are installed only on the school directory and the school detail route.
// No data or events are added to a page after a route change.
const SchoolWorkspace = (() => {
  const filters = { query: '', subject: '', language: '' }
  const e = (value) => Hub.e(value)
  const status = (school) => SchoolDirectory.standard(school, ExamStandards.data.schools)
  const option = (value, selected, label) =>
    `<option value="${e(value)}" ${value === selected ? 'selected' : ''}>${e(label)}</option>`
  const standardTag = (item) => `<span class="sch-standard" data-state="${item.code}">${item.label}</span>`
  function link(href, label) {
    const url = Hub.safeUrl(href)
    return url
      ? `<a class="sch-ref" href="${e(url)}" target="_blank" rel="noopener noreferrer">${e(label)} ↗</a>`
      : ''
  }
  function cards(schools) {
    if (!schools.length)
      return `<p class="sch-empty">没有匹配的训练方向。试试其他语种或科目，也可以<a href="#admissions">去择校页查招生范围</a>。</p>`
    const chosen = SchoolDirectory.requestedLanguage(Hub.data, filters)
    return schools
      .map((school) => {
        const lang = chosen || Hub.languageFor(school.id)
        const oral = HubEngine.oralPool(Hub.data, school.id, lang).length
        const href = '#school/' + e(school.id) + (chosen ? '/' + e(lang) : '')
        const label = Hub.data.languages[lang].label
        const count = school.languageIds.length
        return `<article class="hub-school-card" data-school-result="${e(school.id)}">
   <div class="sch-line"><small>${e(school.short)}　/　${count} 个训练方向</small>${standardTag(status(school))}</div>
   <h2><a href="${href}">${e(school.name)} <span aria-hidden="true">↗</span></a></h2>
   <dl>
    <div><dt>笔试</dt><dd>${e(school.subjects.join('、'))}</dd></div>
    <div><dt>口试</dt><dd>${e(label)}方向 · ${oral} 项可选</dd></div>
   </dl>
   <div class="sch-line sch-enter"><span>${e(
     [lang, ...school.languageIds.filter((id) => id !== lang)]
       .slice(0, 4)
       .map((id) => Hub.data.languages[id].label)
       .join('、'),
   )}${count > 4 ? ' 等' : ''}</span>
   <a href="${href}" aria-label="进入${e(school.name)}${e(label)}训练">进入训练 →</a></div></article>`
      })
      .join('')
  }
  function renderDirectory() {
    const data = Hub.data
    const subjects = Array.from(new Set(data.schools.flatMap((s) => s.subjects)))
    const options = SchoolDirectory.languageChoices(data)
    const initial = SchoolDirectory.matches(data, filters)
    const label = (rows) => `${rows.length} / ${data.schools.length} 所学校`
    $('#screen').innerHTML = `<section class="sch-space">
   <header class="sch-heading"><div>
    <h1>按学校选训练</h1>
    <p>按语种找口试任务，按科目选笔试练习。这里列出的是站内训练范围。</p>
   </div><a class="sch-ref" href="#admissions">查招生条件与考试时间 ↗</a></header>
   <form class="sch-filter" id="sch-filter" role="search" aria-label="查找学校与训练">
    <label>学校或语种<input type="search" name="query" autocomplete="off" value="${e(filters.query)}" maxlength="50" placeholder="校名、简称、语种"></label>
    <label>目标语种<select name="language"><option value="">全部语种</option>${options.map((k) => option(k.id, filters.language, k.label + ' · ' + k.count + ' 校')).join('')}</select></label>
    <label>笔试科目<select name="subject"><option value="">全部科目</option>${subjects.map((key) => option(key, filters.subject, key)).join('')}</select></label>
    <button type="button" class="sch-reset">清空筛选</button>
   </form>
   <div class="sch-line sch-count"><strong role="status" id="sch-count">${label(initial)}</strong><a href="#standards">查看考试标准 →</a></div>
   <div class="sch-list" id="sch-list">${cards(initial)}</div>
   <details class="sch-reference"><summary>资料与招生参考</summary><p>${e(data.policyNote)}</p><p>口试任务包含多校共用的练习。各校数量有重叠。核对报名条件、年份和项目时，请查当年招生简章。</p></details>
  </section>`
    const form = $('#sch-filter')
    if (!form) return
    const refresh = () => {
      const input = form.elements.namedItem('query')
      filters.query = input.value.slice(0, 50)
      filters.language = form.elements.namedItem('language').value
      filters.subject = form.elements.namedItem('subject').value
      const rows = SchoolDirectory.matches(data, filters)
      $('#sch-list').innerHTML = cards(rows)
      $('#sch-count').textContent = label(rows)
    }
    form.addEventListener('submit', (event) => {
      event.preventDefault()
      refresh()
    })
    form.addEventListener('input', (event) => {
      if (!event.isComposing && event.target.name === 'query') refresh()
    })
    form.addEventListener('compositionend', refresh)
    form.addEventListener('change', refresh)
    form.querySelector('.sch-reset').onclick = () => {
      for (const name of Object.keys(filters)) form.elements.namedItem(name).value = ''
      refresh()
      form.elements.namedItem('query').focus()
    }
  }
  function renderSchool(school) {
    const lang = SchoolTracks.language(school.id)
    const label = Hub.data.languages[lang].label
    const pool = HubEngine.oralPool(Hub.data, school.id, lang)
    const recipe = HubEngine.oralRecipe(Hub.data, school.id, lang)
    const { steps, country, total, common, available } = SchoolDirectory.oralSummary(pool, recipe)
    const standard = status(school)
    const details = school.languagePolicy
    const examples = (country.length ? country : pool).slice(0, 6)
    $('#screen').innerHTML = `<section class="sch-space">
   <div class="sch-line sch-top"><a href="#schools">← 学校中心</a><a href="#admissions">招生与择校 ↗</a></div>
   <header class="sch-heading sch-name">
    <div><h1>${e(school.name)}</h1><p>本站可选 ${school.languageIds.length} 个训练方向。${school.languageIds.length > 1 ? '切换语种会更新国别题和口试组合。' : '可从笔试和口试中任选一项开始。'}</p></div>
    ${SchoolTracks.selector(school.id, false)}
   </header>
   <div class="sch-paths">
   <article>
    <div class="sch-line"><h2>笔试训练</h2>${standardTag(standard)}</div>
    <strong class="sch-key">${e(school.subjects.join('　/　'))}</strong>
    <p>${e(standard.description)}</p>
    <div class="sch-actions">
    <button class="btn primary" data-hub="school-studio">组一份专项卷 →</button>
    ${standard.code === 'reported' ? `<a href="#exam-standard/${e(school.id)}">结构与缺口 ↗</a>` : '<a href="#exam-imports">导入自己的卷子 ↗</a>'}
    </div>
   </article>
   <article>
    <div class="sch-line"><h2>口试训练</h2><small>${e(label)}方向</small></div>
    <strong class="sch-key" data-sch-count="${total}">${total} 项可选任务</strong>
    <p>其中 ${country.length} 项按${e(label)}方向选取，另有 ${common} 项通用能力和学校专项。组合顺序由本站设置。</p>
    <div class="sch-actions">
     <button class="btn primary" data-hub="school-oral">浏览口试任务 →</button>
     <a href="#writing">写作与翻译 ↗</a>
    </div>
   </article>
   </div>
   <section class="sch-combo">
    <div class="sch-line"><h2>练一场口试</h2><button class="btn secondary" data-hub="school-session" ${available ? '' : 'disabled'}>每项抽 1 题 →</button></div>
    <ol>${steps.map(({ type, count }, i) => `<li><span>${String(i + 1).padStart(2, '0')}</span><div>${e(Hub.data.types[type] || label + '国别题')}<small>${count} 项可选</small></div></li>`).join('')}</ol>
    ${available ? '' : '<p>当前语种可用任务不够组成整场，可以先做单项。</p>'}
   </section>
   <details class="sch-reference">
    <summary>${e(details.year)} 年招生参考与训练说明</summary>
    <div class="sch-sources">
     <article><h3>历史招生资料</h3><p>${e(details.note)}</p><p>${e(school.writtenNote)}</p><p>${e(school.oralOfficial)}</p>
     <p>资料核对日期 ${e(details.checkedAt)}。请按报考年度重新核对。</p>
     ${link(school.sourceUrl, school.sourceLabel)}
     ${details.sourceUrl !== school.sourceUrl ? link(details.sourceUrl, '语种资料') : ''}
     ${link(school.secondaryUrl, '公开转载与正文核对')}</article>
     <article><h3>本站训练设计</h3><p>${e(school.profileFocus)}</p><p>${e(school.oralTraining)}</p><p>${e(school.userFormat)}</p><p>${e(Hub.data.policyNote)}</p></article>
    </div>
   </details>
   <section><h2>${country.length ? e(label) + '方向的国别题' : '口试专项任务'}</h2>
   <div class="hub-task-grid">${examples.map((item) => Hub.taskCard(item, school.id, lang)).join('')}</div>
   </section>
  </section>`
  }
  return { renderSchool, renderDirectory }
})()
