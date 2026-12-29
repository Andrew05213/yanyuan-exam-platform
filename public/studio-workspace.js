'use strict'
// This module is loaded only for the written builder and saved presets.
// All decisions on item eligibility and sampling stay with DifficultyEngine.
const StudioView = (() => {
  const e = (value) => Hub.e(value)
  const enabled = (flag) => (flag ? 'checked' : '')
  function guide(school) {
    const { code, label, description } = SchoolDirectory.standard(school, ExamStandards.data.schools)
    const evidence =
      code === 'reported'
        ? `<a href="#exam-standard/${e(school.id)}">考试结构与缺口 ↗</a>`
        : `<a href="#school/${e(school.id)}">学校资料 ↗</a>`
    return `<div class="build-evidence" data-standard="${code}"><span>${label}</span>${evidence}</div>
   <details class="build-fold"><summary>笔试设置与口试方向</summary>
   <p>${e(description)} 目标语种只影响口试国别题，笔试内容由所选科目决定。</p>
   ${SchoolTracks.selector(school.id)}</details>`
  }
  function subjectSettings(c) {
    const topics = Object.entries(StudyFlow.data.topics)
    return `<details class="build-fold"><summary>材料、主题与去重</summary>
    ${
      c.subject === '英语'
        ? `<fieldset class="build-topics"><legend>阅读与完形主题 · 留空表示不限</legend>
      ${topics.map(([id, value]) => `<label><input name="tier-topic" type="checkbox" value="${e(id)}" ${enabled(c.topics.includes(id))}>${e(value)}</label>`).join('')}
    </fieldset><label class="build-check-reading"><input id="tier-full-reading" type="checkbox" ${enabled(c.fullReadingSets)}>阅读只选每篇 5 题的完整题组</label>`
        : ''
    }
    <div class="build-checks">
      <label><input id="tier-attempted" type="checkbox" ${enabled(c.excludeAttempted)}>排除已练题目</label>
      <label><input id="tier-generated" type="checkbox" ${enabled(c.excludeGenerated)}>排除已生成题目</label>
      <label><input id="tier-materials" type="checkbox" ${enabled(c.excludeMaterials)}>排除已生成篇章</label>
    </div>
  </details>`
  }
  function preset(c, studio) {
    return `<details class="build-fold"><summary>试卷名称与保存预设</summary>
  <div class="build-presets">
   <label>训练卷名称<input id="tier-title" maxlength="120" value="${e(c.name)}"></label>
   <label>个人预设名称<input id="tier-preset-name" maxlength="80" placeholder="例如 周末阅读" value="${e(studio.presetName || '')}"></label>
   <button class="btn secondary" type="button" data-tier-action="save-preset">保存预设</button>
  </div><p>保存当前的题型、难度、数量和排除规则，之后可以重新抽取一份试卷。</p></details>`
  }
  function matrix(data, c) {
    const totals = new Map()
    for (const item of data.items) {
      if (item.subject !== c.subject || (item.schoolIds && !item.schoolIds.includes(c.schoolId))) continue
      const key = item.section + '/' + item.tier
      totals.set(key, (totals.get(key) || 0) + 1)
    }
    const tiers = data.tiers[c.subject]
    return `<div class="flow-config-table" tabindex="0" role="region" aria-label="各档位库存（可横向滚动）"><table>
    <thead><tr><th scope="col">题型与单位</th>${tiers.map((t) => `<th scope="col">${e(t.label)}</th>`).join('')}</tr></thead>
    <tbody>${data.sections[c.subject]
      .map(
        (s) => `<tr><th scope="row">${e(s.label)}（${e(s.unit)}）</th>
      ${tiers.map((t) => `<td>${totals.get(s.id + '/' + t.id) || 0}</td>`).join('')}</tr>`,
      )
      .join('')}</tbody>
  </table></div>`
  }
  function rows(studio) {
    const c = studio.config
    const render = (positive) =>
      c.rows.map((row, i) => (row.count > 0 === positive ? studio.rowHTML(row, i) : '')).join('')
    return `<div id="tier-rows">
   ${render(true)}
   ${c.rows.some((row) => !row.count) ? `<details class="build-fold build-extra" ${!c.rows.some((row) => row.count) ? 'open' : ''}><summary>其他题型 · 填写数量即可加入</summary>${render(false)}</details>` : ''}
   </div>`
  }
  function page(studio, school) {
    const c = studio.config,
      d = studio.data
    return `<div class="page-heading page-heading--split build-title">
    <div><h1>组卷工作台</h1></div>
    <p><a href="#exam-imports">导入自己的试卷 ↗</a></p>
   </div>
   <div class="flow-tabs build-choices">
    <button type="button" class="active">笔试组卷</button><button type="button" data-tier-action="oral">口试专项</button>
   </div>
   <form id="tier-form" class="build-form">
    <section class="build-scope">
     <div class="build-controls">
      <label>训练学校<select id="tier-school">${Hub.data.schools.map((s) => `<option value="${e(s.id)}" ${s.id === c.schoolId ? 'selected' : ''}>${e(s.name)}</option>`).join('')}</select></label>
      <label>笔试科目<select id="tier-subject">${school.subjects.map((s) => `<option ${s === c.subject ? 'selected' : ''}>${e(s)}</option>`).join('')}</select></label>
      <label>限时（分钟）<input id="tier-minutes" type="number" min="5" max="240" value="${Number(c.minutes)}" required></label>
      <label>个人预设<select id="tier-preset"><option value="default">默认专项训练</option></select></label>
     </div>
     ${guide(school)}
    </section>
    <section class="build-work">
     <div class="build-head"><h2>题型与难度</h2>
      ${c.subject === '英语' ? '<button type="button" class="build-link" data-tier-action="english-practice">英语八题型综合练习 →</button>' : ''}
     </div>
     <p>按行设置档位和数量，填 0 可跳过。初筛数量尚未扣除个人记录与行间重复。</p>
     ${rows(studio)}
     <div class="build-head">
      <button type="button" class="build-link" data-tier-action="add">＋ 添加一行</button>
      <button type="button" class="build-link" data-tier-action="reset">恢复学校默认</button>
     </div>
     ${subjectSettings(c)}
     ${preset(c, studio)}
     <details class="build-fold"><summary>难度说明</summary>
     ${d.tiers[c.subject].map((t) => `<p><b>${e(t.label)}</b>　${e(t.description)}</p>`).join('')}
     <p>${e(d.notice)} “混合已标级”允许跨档抽题，指定档位只从该档抽取。</p></details>
     <button class="btn primary build-mobile-submit" type="submit">核对题量与库存 →</button>
    </section>
    <aside class="build-check" aria-label="本次组卷">
     <h2>本次组卷</h2>
     <div id="build-outline"></div>
     <button class="btn primary" type="submit" id="tier-preview-button">核对题量与库存 →</button>
     <p id="tier-status" tabindex="-1" role="status"></p>
    </aside>
    <section id="tier-preview" class="hub-panel build-preview" hidden></section>
    <details class="build-fold build-inventory"><summary>题库库存与分级依据</summary>
     <p>仅按学校和科目统计，未扣除重复内容、主题和学习记录。0 表示尚无该档材料。</p>
     <div id="build-matrix">${matrix(d, c)}</div>
     <button type="button" class="build-link" data-tier-action="catalog" aria-controls="tier-catalog" aria-expanded="false">展开题库与标注依据</button><div id="tier-catalog" hidden></div>
     <details><summary>补充题库的材料建议</summary><p>请按科目、档位和题型整理有出处、具备授权的样卷，注明参考答案与分级依据。</p><ul>${d.sampleNeeds.map((text) => `<li>${e(text)}</li>`).join('')}</ul></details>
    </details>
   </form>`
  }

  function outline(studio, stocks = [], confirmed = null) {
    const box = document.getElementById('build-outline')
    if (!box) return
    const c = studio.config
    const rows = c.rows.map((row, i) => ({ ...row, i })).filter((row) => row.count > 0)
    const sections = studio.data.sections[c.subject]
    const shortage = rows.find((row) => Number.isInteger(stocks[row.i]) && row.count > stocks[row.i])
    const filters = [
      c.excludeAttempted ? '已练题' : '',
      c.excludeGenerated ? '已生成题' : '',
      c.excludeMaterials ? '已生成篇章' : '',
    ].filter(Boolean)
    box.innerHTML = `<strong class="build-score">${Number(c.minutes)} <small>分钟</small>　100 <small>分</small></strong>
   <ul>${rows
     .map((row) => {
       const part = sections.find((s) => s.id === row.section)
       return `<li><span>${e(part.label)}</span><b>${row.count} ${e(part.unit)}</b></li>`
     })
     .join('')}</ul>
   ${!rows.length ? '<p>请添加至少一项训练。</p>' : confirmed && !confirmed.error ? `<p>已核对，共 <strong>${confirmed.count} 小题</strong>。</p>` : '<p>核对后显示实际小题数。成组材料不拆分。</p>'}
   ${shortage ? `<button type="button" class="build-link" data-tier-action="focus" data-index="${shortage.i}">第 ${shortage.i + 1} 行库存不足 · 去调整 →</button>` : ''}
   <p class="build-filter-note">${filters.length ? '排除' + filters.join('、') : '未按个人记录排除题目'}</p>`
  }
  function stock(studio, checked) {
    const c = studio.config
    const index = checked ? null : DifficultyEngine.inventory(studio.data, c)
    const count = c.rows.map((row, i) => (checked ? checked.stocks[i] : index(row).length))
    const matrixHost = document.getElementById('build-matrix')
    if (checked && matrixHost) {
      matrixHost.innerHTML = matrix(studio.data, c)
      const catalog = document.getElementById('tier-catalog')
      if (catalog && !catalog.hidden)
        toggleCatalog(studio, document.querySelector('[data-tier-action=catalog]'))
    }
    c.rows.forEach((row, i) => {
      const label = document.querySelector(`[data-tier-stock="${i}"]`)
      if (!label) return
      const unit = studio.data.sections[c.subject].find((section) => section.id === row.section)?.unit || ''
      const short = count[i] != null && count[i] < row.count
      label.textContent = count[i] == null ? '—' : String(count[i])
      label.classList.toggle('flow-warning', short)
      const control = label.closest('[data-tier-row]')
      control?.classList.toggle('build-short', short)
      const caption = label.nextElementSibling
      if (caption)
        caption.textContent =
          count[i] == null
            ? '未核对'
            : short
              ? '缺 ' + (row.count - count[i]) + unit
              : (checked ? '可用' : '初筛') + '（' + unit + '）'
      if (short && checked) control?.closest('details')?.setAttribute('open', '')
    })
    outline(studio, count, checked)
  }
  function focusRow(index, field = 'count') {
    if (!Number.isInteger(index) || index < 0) return
    const row = document.querySelector(`[data-tier-row="${index}"]`)
    if (!row) return
    const details = row.closest('details')
    if (details) details.open = true
    const input = row.querySelector(`[data-tier-field="${field}"]`)
    input?.focus({ preventScroll: true })
    row.scrollIntoView({ block: 'center', behavior: 'instant' })
  }
  function preview(studio, p) {
    const c = studio.config
    const sections = studio.data.sections[c.subject]
    const school = Hub.schoolById(c.schoolId)
    const shortage = c.rows.findIndex((r, i) => p.stocks[i] != null && p.stocks[i] < r.count)
    return `<div class="build-head"><h2>${e(school.short)} · ${e(c.subject)} · ${c.minutes} 分钟</h2>
     <strong>${p.error ? (shortage < 0 ? '需要调整' : '库存不足') : p.count + ' 小题 / 100 分'}</strong></div>
     <p>可用数量已扣除排除条件及其他行优先分配的材料。</p>
     <table><thead><tr><th scope="col">题型与档位</th><th scope="col">需要</th><th scope="col">可用</th></tr></thead>
     <tbody>${c.rows
       .map((r, i) => {
         if (!r.count) return ''
         const part = sections.find((s) => s.id === r.section)
         return `<tr class="${shortage === i ? 'tier-shortage' : ''}">
          <th scope="row">第 ${i + 1} 行 · ${e(part.label)}<small>${e(DifficultyEngine.label(studio.data, c.subject, r.tier))}</small></th>
          <td>${r.count} ${e(part.unit)}</td><td>${p.stocks[i] ?? '未核对'}${shortage === i ? '（不足）' : ''}</td></tr>`
       })
       .join('')}</tbody></table>
     ${
       p.error
         ? `<div class="notice">${e(p.error)}</div>
       <button type="button" class="btn secondary" data-tier-action="focus" data-index="${shortage < 0 ? c.rows.findIndex((r) => r.count) : shortage}">去调整数量 ↑</button>`
         : '<p>各档位随卷保存，打开解析可查看每题的分级依据。</p><button class="btn primary" type="button" data-tier-action="generate">按核对结果生成试卷 ↗</button>'
     }`
  }

  function toggleCatalog(studio, button) {
    const box = document.getElementById('tier-catalog')
    box.hidden = !box.hidden
    button.setAttribute('aria-expanded', String(!box.hidden))
    button.textContent = (box.hidden ? '展开' : '收起') + '题库与标注依据'
    if (box.hidden) {
      box.replaceChildren()
      return
    }
    box.innerHTML = `<label>筛选材料<input type="search" autocomplete="off" placeholder="题型、档位、编号、来源或题干"></label>
      <p role="status"></p><div></div><button class="build-link" type="button" hidden>再看 30 组</button>`
    const input = box.querySelector('input'),
      more = box.querySelector('button')
    const c = studio.config
    const section = new Map(studio.data.sections[c.subject].map((s) => [s.id, s.label]))
    const norm = (s) => s.normalize('NFKC').toLocaleLowerCase().trim()
    function filter() {
      const query = norm(input.value)
      const found = studio.data.items.filter(
        (x) =>
          x.subject === c.subject &&
          (!x.schoolIds || x.schoolIds.includes(c.schoolId)) &&
          (!query ||
            norm(
              [
                section.get(x.section),
                DifficultyEngine.label(studio.data, c.subject, x.tier),
                x.id,
                x.title,
                x.source,
                ...x.questions.map((q) => q.stem),
              ].join(' '),
            ).includes(query)),
      )
      const results = box.querySelector('div')
      results.replaceChildren()
      let shown = 0
      function append() {
        const page = found.slice(shown, shown + 30)
        results.insertAdjacentHTML(
          'beforeend',
          page
            .map(
              (x) =>
                `<details class="tier-catalog-item"><summary>${e(section.get(x.section))} · ${e(DifficultyEngine.label(studio.data, c.subject, x.tier))} · ${e(x.title)} <small>${x.questions.length} 题 / ${e(x.classificationStatus || '待核对')}</small></summary>
           <p>${e(x.reason || '未提供分级依据')}</p><p>${e(x.source || '未标来源')}</p>
           <p>${e(x.id)} · ${e(x.questions[0]?.stem || '')}</p></details>`,
            )
            .join(''),
        )
        shown += page.length
        box.querySelector('p').textContent = found.length
          ? `显示 ${shown} / ${found.length} 组`
          : '没有符合条件的材料。'
        more.hidden = shown >= found.length
      }
      more.onclick = append
      append()
    }
    input.oninput = filter
    input.onkeydown = (event) => {
      if (event.key === 'Enter') event.preventDefault()
    }
    filter()
    input.focus()
  }
  return { page, stock, focusRow, preview, toggleCatalog }
})()
