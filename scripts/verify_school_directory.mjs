import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import { studyViews, testRenderer } from './render-study-views.mjs'
import assert from 'node:assert/strict'
import {
  requestedLanguage,
  matches,
  languageChoices,
  standard,
  oralSummary,
} from '../lib/school-directory.ts'
import { resolve } from '../lib/study-navigation.ts'

const read = (name) => readFileSync('public/' + name, 'utf8')
const data = JSON.parse(read('schools.json'))
const known = JSON.parse(read('exam-standards.json')).schools
const langs = languageChoices(data),
  ids = (rows) => rows.map((row) => row.id)
assert.equal(langs.length, new Set(data.schools.flatMap((s) => s.languageIds)).size)
assert.deepEqual(ids(matches(data, { query: '上交', subject: '数学', language: 'de' })), ['speit'])
assert.deepEqual(ids(matches(data, { query: '  ＳＰＥＩＴ ', language: 'ja' })), ['speit'])
assert.deepEqual(matches(data, { query: '交', subject: '语文' }), [])
assert.deepEqual(matches(data, { language: 'unknown' }), [])
assert.equal(requestedLanguage(data, { query: '德语' }), 'de')
assert.equal(requestedLanguage(data, { query: '上海' }), undefined)
assert.deepEqual(matches(data, { query: '日语', language: 'de' }), [])
const byStatus = (code) => ids(data.schools.filter((s) => standard(s, known).code === code))
assert.deepEqual(byStatus('reported'), ['thu'])
assert.deepEqual(byStatus('pending'), ['whu', 'sisu', 'nju', 'fudan'])
assert.equal(byStatus('general').length, 5)
const guest = { authenticated: false }
const counts = langs.reduce((n, lang) => n + lang.count, 0)
assert.equal(counts, 87)
const nodes = new Map(),
  input = (id, value) => nodes.set('#' + id, { value })
nodes.set('#screen', { innerHTML: '' })
nodes.set('#hub-filter-count', {})
nodes.set('[data-oral="more"]', {})
nodes.set('[data-hub="random-task"]', {})
input('oral-time', '0')
const context = vm.createContext({
  StudyHome: testRenderer,
  StudyFeedback: studyViews('feedback'),
  URL,
  location: { href: 'https://study.test/' },
  console,
  escapeHTML: (v) => String(v).replaceAll('<', '&lt;'),
  $: (sel) => nodes.get(sel),
  document: { querySelector: (sel) => nodes.get(sel) },
  ExamStandards: { data: { schools: known } },
})
for (const file of [
  'hub-engine',
  'hub',
  'school-tracks',
  'oral-workspace',
  'school-directory',
  'school-workspace',
])
  vm.runInContext(read(file + '.js'), context)
const {
  Hub,
  SchoolTracks: tracks,
  HubEngine: engine,
} = vm.runInContext('({Hub,SchoolTracks,HubEngine})', context)
Hub.data = data
let calls = 0
const real = engine.oralPool
engine.oralPool = (...args) => {
  calls++
  return real(...args)
}
const pairs = new Set()
for (const school of data.schools) {
  const id = school.id
  for (const lang of school.languageIds) {
    const route = resolve('#school/' + id + '/' + lang, guest)
    assert.equal(route.key, 'school')
    assert.ok(route.data.includes('directory'))
    assert.ok(matches(data, { language: lang }).includes(school))
    const pool = real(data, id, lang)
    const recipe = engine.oralRecipe(data, id, lang)
    const summary = oralSummary(pool, recipe)
    assert.ok(summary.available)
    assert.equal(summary.total, summary.common + summary.country.length)
    assert.ok(summary.country.every((q) => q.countryLanguageId === lang))
    assert.deepEqual(
      Array.from(summary.steps, (item) => item.count),
      Array.from(recipe, (type) => pool.filter((item) => item.type === type).length),
    )
    tracks.setLinkedLanguage(id, lang)
    Hub.renderSchool(school)
    const html = nodes.get('#screen').innerHTML
    assert.ok(html.includes('data-sch-count="' + pool.length + '"'))
    assert.ok(html.includes('href="#task/' + id + '/' + summary.country[0].id + '/' + lang + '"'))
    assert.equal(html.includes('href="#exam-standard/'), id === 'thu')
    assert.equal(tracks.language(id), lang)
    assert.ok(Hub.schoolLabel(school).endsWith(data.languages[lang].label))
    assert.equal(resolve('#oral/' + id + '/' + lang, guest).deep, true)
    for (const [type, level, query, time = '0'] of [
      ['all', 'all', '', '180'],
      ['all', 'all', '', '300'],
      ['all', 'all', '', '480'],
      ['all', 'all', ''],
      [recipe[0], '基础', ''],
      ['all', 'all', pool.at(-1).title],
    ]) {
      input('hub-oral-school', id)
      input('hub-oral-type', type)
      input('hub-oral-level', level)
      input('hub-oral-query', query)
      input('oral-time', time)
      calls = 0
      Hub.filterOral()
      assert.equal(calls, 1)
      const expected = pool.filter(
        (item) =>
          (time === '0' || item.prepSeconds + item.answerSeconds <= Number(time)) &&
          (type === 'all' || type === item.type) &&
          (level === 'all' || level === item.level) &&
          (!query ||
            [school.name, data.types[item.type], item.title, item.prompt, ...item.guide]
              .join(' ')
              .toLocaleLowerCase()
              .includes(query.toLocaleLowerCase())),
      )
      assert.deepEqual(
        Array.from(Hub.filteredItems, (q) => q.id),
        Array.from(expected, (q) => q.id),
      )
    }
    assert.equal(resolve('#task/' + id + '/' + summary.country[0].id + '/' + lang, guest).key, 'task')
    const anchor = nodes.get('#screen').innerHTML
    assert.match(anchor, /id="hub-oral-results"/)
    assert.ok(anchor.includes('href="#oral/' + id + '/' + lang + '"'))
    if (Hub.filteredItems.length)
      assert.ok(anchor.includes('href="#task/' + id + '/' + Hub.filteredItems[0].id + '/' + lang + '"'))
    pairs.add(id + '/' + lang)
  }
  tracks.setLinkedLanguage(id, undefined)
  assert.equal(tracks.language(id), school.defaultLanguageId)
}
assert.equal(pairs.size, counts)
assert.equal(Hub.route('school/thu/de'), false)
assert.equal(Hub.route('task/thu/read-bacon-study/fr'), false)
assert.equal(resolve('#school/thu/ja/extra', guest).unknown, true)
assert.equal(resolve('#task/pku/../de', guest).unknown, true)
assert.equal(oralSummary([], ['speech']).available, false)
console.log(
  'PASS: ' +
    pairs.size +
    ' school-language pairs, real catalogue inventory, 6 filters each with a single pool scan, no invalid tracks or invented standards.',
)
