import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import { activeModule, pages, resolve, sectionFor, studyLabels, workspaceHref } from '../lib/study-navigation.ts'

const read = (name) => readFileSync('public/' + name, 'utf8')
const context = vm.createContext({})
vm.runInContext(read('study-navigation.js'), context)
const visitor = { authenticated: false }
const member = { authenticated: true }
const links = [
  '#today',
  '#admissions',
  '#schools',
  '#studio',
  '#oral',
  '#oral/pku/ja',
  '#saved',
  '#saved/essay',
  '#saved/written-attempt/thu',
  '#mistakes',
  '#writing',
  '#writing/writing-pku',
  '#writing/written-en-zh-lab',
  '#community',
  '#standards',
  '#report',
  '#feedback',
  '#exam-imports',
  '#library',
  '#records',
  '#sources',
  '#blueprint',
  '#packet/packet-A',
  '#run/packet-A/2',
  '#attempt/attempt-X',
  '#attempt/attempt-X/q/21',
  '#reviews',
  '#reviews/id-2',
  '#mistake/n',
  '#mistake/n/redo',
  '#preset/preset-1',
  '#essay/user-2',
  '#material/new',
  '#material/item-4',
  '#paper/chinese-a-literary',
  '#paper/math-a/q/14',
  '#fixed-review/fixed-one',
  '#fixed-review/fixed-one/q/3',
  '#school/pku',
  '#exam-standard/thu',
  '#task/pku/jp-mono',
  '#knowledge-graph',
  '#references',
  '#projects',
  '#projects/6fb93643-6c34-41f5-8301-c021e965ecce',
  '#deep-research',
  '#research-results',
  '#library-center',
  '#task-center',
]
assert.deepEqual(new Set(links.map((link) => link.slice(1).split('/')[0])), new Set(Object.keys(pages)))
for (const link of links)
  for (const session of [member, visitor]) {
    const wanted = resolve(link, session)
    assert.equal(wanted.target, link.slice(1), link)
    assert.equal(wanted.unknown, false)
    assert.deepEqual(JSON.parse(JSON.stringify(context.StudyRoutes.resolve(link, session))), wanted)
    if (session.authenticated) assert.equal(wanted.gate, false)
    if (wanted.gate) assert.deepEqual(wanted.data, [])
  }
// Absolute handoffs from static research pages and direct hash navigation
// take exactly the same path, including owner gates and lazy dependencies.
for (const [id, label] of Object.entries(studyLabels)) {
  assert.ok(label)
  assert.ok(Object.hasOwn(pages, id), id)
  const hash = workspaceHref(id, 'study')
  assert.equal(workspaceHref(id), '/' + hash)
  assert.equal(context.StudyRoutes.workspaceHref(id), '/' + hash)
  for (const session of [member, visitor]) {
    const destination = resolve(hash, session)
    assert.deepEqual(resolve('/' + hash, session), destination)
    assert.deepEqual(resolve('/index.html' + hash, session), destination)
  }
  for (const [target] of sectionFor(id)?.[4] ?? []) {
    if (target !== 'notes') assert.ok(Object.hasOwn(pages, target))
    else assert.equal(workspaceHref(target, 'study'), '/reading-notes')
  }
}
for (const hash of ['#today', '#bad-link', '#constructor']) assert.deepEqual(resolve(hash, visitor).data, ['homeView'])
assert.equal(activeModule('references'), 'projects')
assert.equal(activeModule('reviews'), 'mistakes')
assert.equal(activeModule('writing'), 'oral')
assert.equal(activeModule('library'), 'studio')
assert.equal(activeModule('saved'), 'library-center')
assert.equal(workspaceHref('humanities', 'study'), '/humanities')
assert.equal(workspaceHref('literature'), '/literature')
assert.throws(() => workspaceHref('__proto__'))
assert.throws(() => workspaceHref('https://untrusted.invalid'))
assert.equal(resolve('https://untrusted.invalid/#saved', member).unknown, true)

for (const link of ['#packet/packet-A', '#run/packet-A/1']) {
  assert.equal(resolve(link, visitor).gate, true)
  assert.equal(resolve(link, visitor, 'packet-A').gate, false)
  assert.equal(resolve(link, visitor, 'other').gate, true)
}
for (const link of [
  '#material/new',
  '#attempt/a/q/12',
  '#reviews',
  '#reviews/id-3',
  '#mistake/a',
  '#mistake/a/redo',
  '#essay/a',
  '#preset/a',
  '#saved',
  '#saved/essay',
  '#saved/written-attempt/thu',
  '#report',
  '#exam-imports',
])
  assert.equal(resolve(link, visitor).gate, true)
for (const invalid of [
  '#constructor',
  '#__proto__',
  '#school/../pku',
  '#attempt//q/3',
  '#attempt/x/q/NaN',
  '#packet/%2F',
  '#run/p/1.2',
  '#oral/other',
  '#mistake/n/other',
  '#saved/essay/id/other',
  '#reviews/id/other',
  '#reviews/'+'x'.repeat(91),
]) {
  const result = resolve(invalid, member)
  assert.equal(result.unknown, true, invalid)
  assert.equal(result.key, 'today')
}
for (const name of [
  'community',
  'ai-questions',
  'workflow-app',
  'quality',
  'school-tracks',
  'exam-editor',
  'difficulty-ui',
  'exam-standards',
]) {
  const source = read(name + '.js')
  assert.doesNotMatch(
    source,
    /\b(?:Hub|StudyFlow|TierStudio|PublicApp)\.(?:init|render\w*|studioFields|oralFields|route|packetTools|state|savePreset|loadPresets?|validatePacket|packetMarkdown|detail)\s*=(?!=)/,
    name,
  )
  assert.doesNotMatch(source, /\.bind\((Hub|StudyFlow|TierStudio|PublicApp)\)/, name)
}
const schools = JSON.parse(read('schools.json'))
for (const school of schools.schools) assert.equal(resolve('#school/' + school.id, member).key, 'school')
for (const item of schools.oralItems)
  for (const schoolId of item.schoolIds) {
    const route = resolve('#task/' + schoolId + '/' + item.id, member)
    assert.equal(route.key, 'task')
    assert.equal(route.parts[1], schoolId)
    assert.equal(route.parts[2], item.id)
  }
const history = []
const screen = {
  querySelectorAll() {
    return []
  },
}
const record = (...args) => history.push(args)
const generic = new Proxy(
  {},
  {
    get:
      (_, name) =>
      (...args) =>
        record(name, ...args),
  },
)
Object.assign(context, {
  StudyResources:{show(route,render){render(route)}},
  WorkTabs: { before() {}, after() {} },
  Today: {
    ...generic,
    leave() {},
    render() {
      record('today')
    },
  },
  KnowledgeGraph: { leave() {} },
  References: { leave() {} },
  DeepResearch: { leave() {} },
  ResearchResults: { leave() {} },
  ExamImports: { leave() {} },
  Hub: {
    leave() {},
    page() {},
    loadAttempt: (id) => record('loadAttempt', id),
    renderOralBank: () => record('oral'),
  },
  PublicApp: { session: member, gate: () => record('gate') },
  StudySession: { current: () => true },
  ExamWorkspace: { allowNavigation: () => true },
  document: screen,
  window: { scrollTo() {} },
  names: {},
  setBreadcrumb() {},
  currentPaper: null,
  currentView: '',
  showAnswers: false,
  wrongOnly: false,
  TierStudio: generic,
  StudyFlow: generic,
})
vm.runInContext(read('study-router.js'), context)
const go = (target) => context.openStudyDestination(target, false)
go('#attempt/t-1/q/2')
go('#oral')
go('#preset/preset-3')
go('#studio')
go('#today')
context.PublicApp.session = visitor
go('#attempt/private/q/4')
go('#saved')
go('#invalid-path')
context.ExamWorkspace.allowNavigation = () => false
go('#oral')
context.StudySession.current = () => false
context.ExamWorkspace.allowNavigation = () => true
go('#today')
assert.deepEqual(history, [
  ['loadAttempt', 't-1'],
  ['oral'],
  ['loadPreset', 'preset-3', true],
  ['render'],
  ['leave'],
  ['today'],
  ['gate'],
  ['gate'],
  ['today'],
])
console.log(
  'PASS: ' +
    links.length +
    ' compatibility links, guest gates, current guest attempt, school and oral IDs, invalid paths and explicit module ownership.',
)

assert.deepEqual(resolve('', visitor), resolve('#today', visitor))
assert.equal(resolve('/index.html#task/school/subject/step', member).target, 'task/school/subject/step')
// Oral exercise prompts are public. Opening a saved attempt remains owner-only.
assert.equal(resolve('#task/school/subject/step', visitor).gate, false)
assert.equal(resolve('#attempt/receipt/q/1', visitor).gate, true)
