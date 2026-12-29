import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import { entryBytes, entryOrder } from './prepare-study-entry.mjs'
import { buildHome } from './prepare-today.mjs'
const read = (name) => readFileSync(new URL('../public/' + name, import.meta.url), 'utf8')
const source = read('app.js').replace(/boot\(\);\s*$/, '')
const html = read('index.html')
const versions = new Map()
for (const [, name, version] of (html + '\n' + source).matchAll(/["']([\w.-]+)\?v=([a-f0-9]{12})["']/g)) {
  const bytes = readFileSync(new URL('../public/' + name, import.meta.url))
  assert.equal(createHash('sha256').update(bytes).digest('hex').slice(0, 12), version, name)
  versions.set(name, version)
}
for (const [, name] of html.matchAll(/(?:src|href)="([\w.-]+\.(?:js|css))\?v=[^"]+"/g))
  assert.ok(versions.has(name), 'non-content version for ' + name)
assert.doesNotMatch(html, /<link [^>]*rel="preload"[^>]*\.json/)
// The browser run measures all resource bodies. This separate static check
// reserves room for the page's session and personal agenda data.
const eagerHtml = html.replace(/<template data-study-style="[^"]+">.*?<\/template>/g, '')
const styles = [...eagerHtml.matchAll(/<link rel="stylesheet" href="([^"?]+\.css)\?v=([a-f0-9]{12})">/g)]
assert.deepEqual(styles.map(([, file]) => file), [
  'study-entry/base.css', 'study-entry/responsive.css', 'study-planner.css',
  'workspace-shell.css', 'work-tabs.css', 'workspace-design.css', 'global-search.css', 'study-home.css',
])
const byteLength = (name) => readFileSync(new URL('../public/' + name, import.meta.url)).length
const styleBytes = styles.reduce((total, [, name, hash]) => {
  const bytes = name.startsWith('study-entry/') ? entryBytes(name) : Buffer.from(read(name))
  assert.equal(createHash('sha256').update(bytes).digest('hex').slice(0, 12), hash, name)
  return total + bytes.length
}, 0)
const scriptBytes = entryOrder.reduce((sum, name) => sum + entryBytes(name).length, buildHome().length)
const staticBytes = scriptBytes + styleBytes + byteLength('assets/mark.svg') + byteLength('assets/hokusai-ejiri.webp')
assert.ok(entryOrder.length + 1 <= 10)
assert.ok(staticBytes <= 780000, 'Leave at least 20 KB for Today data: ' + staticBytes)
console.log('Today static bytes', { scriptBytes, styleBytes, staticBytes })
const manifest = ['bank', 'schools', 'workflows', 'difficulty', 'exam-standards'].map(
  (name) => name + '.json',
)
for (const name of manifest) assert.ok(versions.has(name))
const signed = { authenticated: true, userId: 'owner-test' }
const fixture = {
  schools: [],
  oralItems: [],
  papers: [{}],
  profiles: {},
  writings: [],
  translations: [],
  sections: {},
  items: [],
}
function harness(hash) {
  const calls = [],
    timers = [],
    status = { textContent: '' },
    received = [],
    syncSessions = [],
    views = [],
    events = []
  let initialized = 0,
    current = false
  const element = (tag) => ({
    tag,
    children: [],
    append(...children) {
      this.children.push(...children)
    },
    replaceChildren(...children) {
      this.children = children
    },
    setAttribute() {},
    focus() {
      this.focused = true
    },
  })
  const screen = element('main')
  const stub = { init() {} }
  const context = vm.createContext({
    location: { hash },
    StudySession: {
      markerValue() {
        return null
      },
      bind(session) {
        assert.equal(session.authenticated, true)
        current = true
      },
      current() {
        return current
      },
    },
    AbortController,
    console,
    document: {
      querySelector: (s) => (s === '#screen' ? screen : status),
      querySelectorAll: () => [],
      createElement: element,
    },
    setTimeout: (fn) => (timers.push(fn), timers.length),
    clearTimeout() {},
    fetch: (path, options) =>
      new Promise((resolve, reject) => {
        calls.push({
          path,
          options,
          ok: (data = fixture) => resolve({ ok: true, json: async () => data }),
          fail: () => resolve({ ok: false }),
        })
        options.signal.addEventListener('abort', () => reject(new Error('aborted')))
      }),
    StudyHome: { mount() {} },
    StudyExams: stub,
    StudyFeedback: stub,
    StudyProgress: stub,
    StudyResearch: stub,
    StudySearch: stub,
    Hub: { ...stub },
    StudyFlow: { ...stub },
    TierStudio: { ...stub },
    AIStudio: {},
    PublicApp: {
      session: null,
      async init(data) {
        this.session = data
        received.push(data)
      },
      async loadCatalog() {
        assert.ok(current)
        events.push('catalog')
      },
    },
    OfflineWorkspace: {
      init(session) {
        syncSessions.push(session)
      },
    },
    ExamStandards: stub,
    SchoolDirectory: stub,
    StudioView: stub,
    WritingWorkspace: stub,
    EssayReview: stub,
    EssayDraft: stub,
    EssayPhotos: stub,
    WritingUI: stub,
    OralWorkspace: stub,
    OralCapture: stub,
    OralClock: stub,
    OralAttempt: stub,
    FixedWorkspace: stub,
    SchoolWorkspace: stub,
    SchoolTracks: stub,
    ReportWorkspace: stub,
    ReportTraining: stub,
    QualityUI: stub,
    AIGrading: stub,
    OralAudioAnalysis: stub,
    opened: () => initialized++,
    openedPractice: () => events.push('practice'),
  })
  for (const file of ['study-navigation.js', 'study-features.js', 'study-resources.js'])
    vm.runInContext(read(file), context)
  vm.runInContext(source, context)
  vm.runInContext(
    'init=()=>opened(); initializePractice=()=>openedPractice(); setupNavigation=()=>{};globalThis.resources=StudyResources;',
    context,
  )
  const go = (target) =>
    context.resources.show(context.StudyRoutes.resolve(target, signed), (d) => views.push(d.key))
  const boot = vm.runInContext('boot()', context)
  return {
    calls,
    timers,
    screen,
    status,
    received,
    syncSessions,
    events,
    views,
    go,
    boot,
    ready: () => initialized,
    expire: () => {
      current = false
    },
    context,
  }
}
const good = harness('#studio')
assert.equal(good.calls.length, 6)
assert.equal(good.calls.at(-1).path, '/api/session')
assert.equal(good.calls.at(-1).options.cache, 'no-store')
for (const name of manifest)
  assert.ok(good.calls.some((call) => call.path === name + '?v=' + versions.get(name)))
for (const call of good.calls.slice(0, -1)) call.ok()
await new Promise((resolve) => setImmediate(resolve))
assert.deepEqual(good.events, [])
assert.equal(good.ready(), 0)
good.calls.at(-1).ok(signed)
await good.boot
await Promise.all([good.go('#studio'), good.go('#studio')])
assert.equal(good.ready(), 1)
assert.equal(good.received[0].userId, 'owner-test')
assert.equal(good.syncSessions.length, 1)
assert.equal(good.syncSessions[0].userId, 'owner-test')
assert.match(good.status.textContent, /6\/6/)
assert.equal(good.calls.length, 6)
assert.deepEqual(good.events.sort(), ['catalog', 'practice'])
assert.deepEqual(good.views, ['studio'])
const stalled = harness('#studio')
for (const timeout of stalled.timers) timeout()
await stalled.boot
assert.equal(stalled.ready(), 0)
assert.equal(stalled.received.length, 0)
assert.equal(stalled.syncSessions.length, 0)
assert.deepEqual(stalled.events, [])
assert.match(stalled.screen.innerHTML, /刷新页面/)
assert.ok(stalled.calls.every((call) => call.options.signal.aborted))

const home = harness('#today')
assert.deepEqual(
  home.calls.map((c) => c.path),
  ['/api/session'],
)
home.calls[0].ok(signed)
await home.boot
await home.go('#today')
assert.deepEqual(home.events, [])
const slow = home.go('#school/pku')
assert.equal(home.calls.length, 3)
await home.go('#report')
home.calls[1].ok()
home.calls[2].fail()
await slow
assert.deepEqual(home.views, ['today', 'report'])
await home.go('#oral')
assert.equal(home.calls.length, 3)
assert.equal(home.views.at(-1), 'oral')
await home.go('#school/pku')
const retry = home.screen.children[0].children.find((c) => c.tag === 'button')
assert.ok(retry.focused)
const retrying = retry.onclick()
assert.equal(home.calls.length, 4)
assert.equal(home.calls.at(-1).path, home.calls[2].path)
home.calls.at(-1).ok()
await retrying
assert.equal(home.views.at(-1), 'school')
const pending = home.go('#paper/math-a')
home.expire()
home.calls.at(-1).ok()
await pending
assert.deepEqual(home.events, [])
assert.equal(home.views.at(-1), 'school')
console.log(
  'PASS: route-specific startup, parallel public loads, owner-first installation, stalled identity, memoization, stale route, single-file retry, account expiry and version checks.',
)
