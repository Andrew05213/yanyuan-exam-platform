'use strict'
const SchoolTracks = {
  choices: {},
  language(id) {
    const school = Hub.schoolById(id),
      chosen = this.linked.get(id) ?? this.choices[id]
    return school.languageIds.includes(chosen) ? chosen : school.defaultLanguageId
  },
  pendingNote() {
    return '<p class="notice">考试标准待补充；当前开放通用练习，题型、题量与限时不代表正式校测。</p>'
  },
  linked: new Map(),
  useLink(id, language) {
    if (language) this.linked.set(id, language)
    else this.linked.delete(id)
  },
  selector(id, withNote = true) {
    const school = Hub.schoolById(id),
      e = Hub.e
    const options = school.languageIds
      .map(
        (key) =>
          `<option value="${e(key)}" ${key === this.language(id) ? 'selected' : ''}>${e(Hub.data.languages[key].label)}</option>`,
      )
      .join('')
    const url = Hub.safeUrl(school.languagePolicy.sourceUrl)
    const note = withNote
      ? `<details class="language-policy"><summary>招生语种与训练范围</summary><p>${e(school.languagePolicy.note)}</p><p>历史招生资料请按报考年份核对。${url ? `<a class="text-link" href="${e(url)}" target="_blank" rel="noopener noreferrer">查看来源</a>` : ''}</p></details>`
      : ''
    return `<div class="school-language-filter"><label>目标语种<select data-school-language="${e(id)}">${options}</select></label>${note}</div>`
  },
  decorateStudio() {
    const heading = document.querySelector('#screen .page-heading')
    if (!heading) return
    document.querySelector('#school-training-language')?.remove()
    heading.insertAdjacentHTML(
      'afterend',
      '<div id="school-training-language" class="training-language">' +
        this.selector(Hub.school) +
        (Hub.schoolById(Hub.school).examStandardStatus === 'pending' ? this.pendingNote() : '') +
        '</div>',
    )
  },
  syncOralCount() {
    const type = document.querySelector('#hub-type')?.value,
      count = document.querySelector('#hub-count'),
      level = document.querySelector('#hub-studio [name="level"]')?.value || 'all'
    if (!count || !type) return
    if (type === 'session') {
      count.disabled = true
      return
    }
    const available = HubEngine.oralPool(Hub.data, Hub.school, this.language(Hub.school)).filter(
      (q) => q.type === type && (level === 'all' || q.level === level),
    ).length
    const old = Number(count.value),
      choices = [1, 2, 3, 5].filter((n) => n <= available)
    count.disabled = !choices.length
    count.innerHTML = choices
      .map((n) => '<option value="' + n + '" ' + (n === old ? 'selected' : '') + '>' + n + ' 项</option>')
      .join('')
    if (choices.length) count.value = String(choices.includes(old) ? old : choices.at(-1))
    const note = document.querySelector('#hub-pool-info')
    if (note)
      note.textContent =
        '当前目标语种、题型与层级可用 ' + available + ' 项；国别题为本站原创训练，不代表正式校测要求。'
  },
  decorateStudioFields() {
    document.querySelector('#school-studio-language')?.remove()
    document
      .querySelector('#hub-dynamic-fields')
      ?.insertAdjacentHTML(
        'beforebegin',
        '<div id="school-studio-language">' +
          this.selector(Hub.school) +
          (Hub.schoolById(Hub.school).examStandardStatus === 'pending' ? this.pendingNote() : '') +
          '</div>',
      )
  },
  decorateOralFields() {
    const type = document.querySelector('#hub-type')?.value,
      pool = HubEngine.oralPool(Hub.data, Hub.school, this.language(Hub.school))
    const note = document.querySelector('#hub-pool-info')
    if (note)
      note.textContent =
        type === 'session'
          ? HubEngine.oralRecipe(Hub.data, Hub.school, this.language(Hub.school))
              .map((t) => Hub.data.types[t] || '目标语种国别（待补充）')
              .join(' → ') + '；各抽一项。'
          : '当前语种有 ' + pool.filter((q) => q.type === type).length + ' 项，筛选层级后可能减少。'
    this.syncOralCount()
  },
  decorateOralBank() {
    document.querySelector('#screen .page-heading')?.insertAdjacentHTML('afterend', this.selector(Hub.school))
  },
  init() {
    try {
      const saved = JSON.parse(
        localStorage.getItem('yanyuan-language:' + encodeURIComponent(PublicApp.session.userId || 'guest')) ||
          '{}',
      )
      if (saved && typeof saved === 'object' && !Array.isArray(saved)) this.choices = saved
    } catch {}
    document.querySelector('#screen').addEventListener('change', (event) => {
      const el = event.target
      if (el.name === 'level' && document.querySelector('#hub-type')) {
        Hub.oralFields()
        return
      }
      if (!el.dataset.schoolLanguage) return
      const id = el.dataset.schoolLanguage
      if (!Hub.schoolById(id)?.languageIds.includes(el.value)) return
      this.linked.delete(id)
      this.choices[id] = el.value
      try {
        localStorage.setItem(
          'yanyuan-language:' + encodeURIComponent(PublicApp.session.userId || 'guest'),
          JSON.stringify(this.choices),
        )
      } catch {}
      if (location.hash.startsWith('#school/')) {
        navigate('school/' + id + '/' + el.value)
        document.querySelector('#screen [data-school-language]')?.focus({ preventScroll: true })
      } else if (currentView === 'oral') Hub.refreshOralTypes()
      else if (document.querySelector('#hub-mode')) Hub.studioFields()
      else TierStudio.render()
    })
  },
}
