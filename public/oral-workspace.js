'use strict'
const OralWorkspace = (() => {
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
  let renderKey = 0
  function bank() {
    renderKey++
    refresh()
  }
  function refresh() {
    const saved = filters.get(key())
    const group = '#oral/' + Hub.school + '/' + Hub.languageFor(Hub.school)
    if (location.hash.startsWith('#oral/') && location.hash !== group)
      history.replaceState(history.state, '', group)
    limit = saved?.limit || 18
    display({
      type: saved?.type || 'all',
      level: saved?.level || 'all',
      time: saved?.time || '0',
      query: saved?.query || '',
    })
  }
  function filter() {
    const selected = $('#hub-oral-school')
    if (!selected) return
    Hub.school = selected.value
    limit = 18
    display({
      type: $('#hub-oral-type').value,
      level: $('#hub-oral-level').value,
      time: $('#oral-time').value,
      query: $('#hub-oral-query').value,
    })
  }
  function display(criteria) {
    const schoolId = Hub.school
    const school = Hub.schoolById(schoolId)
    const language = Hub.languageFor(schoolId)
    const pool = HubEngine.oralPool(Hub.data, schoolId, language)
    const available = Hub.typesFor(schoolId, pool)
    if (criteria.type !== 'all' && !available.includes(criteria.type)) criteria = { ...criteria, type: 'all' }
    filters.set(key(), { ...criteria, limit })
    Hub.filteredItems = pick(pool, school, Hub.data.types, criteria)
    StudyHome.show($('#screen'), StudyFeedback.OralBank, {
      key: renderKey,
      schoolId,
      schoolName: school.short,
      language,
      schools: Hub.data.schools.map((s) => ({ id: s.id, label: Hub.schoolLabel(s) })),
      languages: school.languageIds.map((id) => ({ id, label: Hub.data.languages[id].label })),
      available: available.map((id) => ({ id, label: Hub.data.types[id] })),
      types: Hub.data.types,
      criteria,
      cards: Hub.filteredItems.slice(0, limit),
      count: Hub.filteredItems.length,
      total: pool.length,
      format: Hub.fmt,
      onTime: filter,
      onReset() {
        filters.delete(key())
        bank()
      },
      onMore() {
        limit += 18
        display(criteria)
      },
    })
  }
  function task(item, schoolId, run, draft, total, guest) {
    StudyHome.show($('#screen'), StudyFeedback.OralTask, {
      key: ++renderKey,
      item,
      schoolId,
      school: Hub.schoolById(schoolId)?.short || schoolId,
      language: Hub.data.languages[draft.targetLanguageId]?.label,
      taskType: Hub.data.types[item.type],
      sourceUrl: Hub.safeUrl(item.source?.url),
      guest,
      run,
      draft,
      total,
      timer: Hub.timer,
      format: Hub.fmt,
      grade: AIGrading.props('oral', { assessment: draft.aiAssessment }),
      sound: !guest && typeof OralAudioAnalysis !== 'undefined' ? OralAudioAnalysis.actions(draft) : undefined,
    })
  }
  return Object.freeze({ pick, bank, filter, refresh, task })
})()
