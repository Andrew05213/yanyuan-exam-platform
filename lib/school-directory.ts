// Only the bundled training directory is searchable here. Official eligibility
// continues to be evaluated by the independent admissions service.
type School = {
  id: string
  name: string
  short: string
  subjects: readonly string[]
  languageIds: readonly string[]
  defaultLanguageId: string
  examStandardStatus?: string
}
type Catalog = { schools: School[]; languages: Record<string, { label: string }> }
type Filters = { query?: string; subject?: string; language?: string }
type Item = { type: string; countryLanguageId?: string }

const normalize = (query: string) => query.normalize('NFKC').toLowerCase().replace(/\s+/gu, '')
export function languageChoices(data: Catalog) {
  const totals = new Map<string, number>()
  for (const school of data.schools)
    for (const key of new Set(school.languageIds)) totals.set(key, (totals.get(key) || 0) + 1)
  return Array.from(totals, ([id, count]) => ({ id, count, label: data.languages[id].label })).sort(
    (a, b) => b.count - a.count || a.label.localeCompare(b.label, 'zh-CN'),
  )
}
export function requestedLanguage(data: Catalog, filters: Filters) {
  if (filters.language) return filters.language
  const query = normalize(filters.query || '')
  return query
    ? Object.keys(data.languages).find((key) => normalize(data.languages[key].label) === query)
    : undefined
}

export function matches<T extends School>(
  data: { schools: T[]; languages: Catalog['languages'] },
  filters: Filters,
) {
  const query = normalize(filters.query || '')
  return data.schools.filter((school) => {
    if (filters.subject && !school.subjects.includes(filters.subject)) return false
    if (filters.language && !school.languageIds.includes(filters.language)) return false
    if (!query) return true
    const names = [
      school.name,
      school.short,
      school.id,
      ...(filters.language ? [filters.language] : school.languageIds).map((k) => data.languages[k].label),
    ]
    return names.some((value) => normalize(value).includes(query))
  })
}

export function standard(school: School, known: Record<string, unknown>) {
  if (Object.hasOwn(known, school.id))
    return {
      code: 'reported',
      label: '用户提供 · 待样卷校准',
      description: '已录入部分考试结构。通用组卷仅供专项练习，题量和限时仍需对照样卷。',
    }
  if (school.examStandardStatus === 'pending')
    return {
      code: 'pending',
      label: '考试标准待补充',
      description: '本站开放通用练习。正式题型、题量和时长请以当年校方通知为准。',
    }
  return {
    code: 'general',
    label: '通用训练',
    description: '本站按训练需要组织题型、题量和限时。尚未录入该校的逐项考试标准。',
  }
}
export function oralSummary<T extends Item>(pool: T[], recipe: string[]) {
  const counts = new Map<string, number>()
  const country: T[] = []
  for (const item of pool) {
    counts.set(item.type, 1 + (counts.get(item.type) || 0))
    if (item.countryLanguageId) country.push(item)
  }
  const steps = recipe.map((type) => ({ type, count: counts.get(type) || 0 }))
  return {
    steps,
    country,
    common: pool.length - country.length,
    total: pool.length,
    available: steps.length > 0 && steps.every((item) => item.count > 0),
  }
}
