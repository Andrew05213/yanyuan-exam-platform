import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import assert from 'node:assert/strict'
import { pages, resolve } from '../lib/study-navigation.ts'
const read = (file) => readFileSync('public/' + file, 'utf8')
import { eagerScripts } from './prepare-study-entry.mjs'
const seen = []
const failures = new Set(['exam-pdf.js'])
const styleRequests = []
const failedSheets = new Set(['report-workspace.css'])
const activeSheets = new Map()
const html = read('index.html')
// The canonical order includes both startup links and still-inert slots.
const cascade = [...html.matchAll(/<link rel="stylesheet" href="([^"?]+\.css)\?v=[a-f0-9]{12}">/g)].map((m) => m[1])
assert.deepEqual(cascade, [
  'study-entry/base.css', 'study-entry/practice.css', 'study-entry/responsive.css',
  'study-planner.css', 'knowledge-graph.css', 'references.css', 'exam-import-review.css', 'research-results.css',
  'exam-touch.css', 'exam-editor.css', 'workspace-shell.css', 'work-tabs.css', 'workspace-design.css',
  'global-search.css', 'school-workspace.css', 'report-workspace.css', 'archive-workspace.css',
  'review-workspace.css', 'essay-workspace.css', 'oral-workspace.css', 'fixed-workspace.css',
  'studio-workspace.css', 'study-home.css', 'exam-workspace.css',
])
const slots = [...html.matchAll(/<template data-study-style="([^"]+)"><link rel="stylesheet" href="((?:study-entry\/)?[a-z-]+\.css)\?v=([a-f0-9]{12})"><\/template>/g)]
  .map(([, keys, file, hash]) => {
    const href = file + '?v=' + hash
    assert.equal(createHash('sha256').update(read(file)).digest('hex').slice(0, 12), hash, file)
    return {
      file,
      keys: keys.split(' '),
      content: {
        firstElementChild: {
          cloneNode: () => ({
            rel: 'stylesheet',
            getAttribute(name) {
              assert.equal(name, 'href')
              return href
            },
            remove() { activeSheets.delete(file) },
          }),
        },
      },
      before(link) {
        assert.ok(!activeSheets.has(file), 'duplicate stylesheet ' + file)
        assert.equal(link.getAttribute('href'), href)
        assert.equal(link.rel, 'stylesheet')
        styleRequests.push(file)
        activeSheets.set(file, link)
        queueMicrotask(() => failedSheets.delete(file) ? link.onerror() : link.onload())
      },
    }
  })
assert.equal(slots.length, 16)
assert.equal(slots.length, (html.match(/<template data-study-style=/g) || []).length)
assert.equal(new Set(slots.map((slot) => slot.file)).size, slots.length)
const screen = {
  replaceChildren(child) {
    this.child = child
  },
}
const context = vm.createContext({
  StudySession: { current: () => true },
  console,
  navigator: { userAgent: 'isolated-loader' },
  URL,
  window: {},
  document: {
    querySelector(selector) {
      assert.equal(selector, '#screen')
      return screen
    },
    querySelectorAll(selector) {
      const match = /^head > template\[data-study-style~="([a-zA-Z]+)"\]$/.exec(selector)
      assert.ok(match, selector)
      return slots.filter((slot) => slot.keys.includes(match[1]))
    },
    createElement: (tag) => {
      // React DOM probes browser support during module registration.
      if (tag === 'div') return { style: {}, setAttribute() {} }
      if (['p', 'section', 'button', 'h2', 'a'].includes(tag)) {
        return {
          tag,
          setAttribute(key, value) { this[key] = value },
          append(...children) { this.children = children },
          focus() { this.focused = true },
        }
      }
      assert.equal(tag, 'script')
      return { remove() {} }
    },
    head: {
      append(script) {
        const match = /^([a-z-]+\.js)\?v=([a-f0-9]{12})$/.exec(script.src)
        assert.ok(match, script.src)
        const [, file, version] = match
        const source = read(file)
        assert.ok(!eagerScripts.has(file), file + ' must not be eager')
        assert.equal(version, createHash('sha256').update(source).digest('hex').slice(0, 12), file)
        seen.push(file)
        queueMicrotask(() => {
          if (failures.delete(file)) {
            script.onerror()
            return
          }
          vm.runInContext(source, context, { filename: file })
          script.onload()
        })
      },
    },
  },
})
context.window = context
vm.runInContext(read('study-features.js'), context)
const registry = vm.runInContext('StudyFeatures', context)
assert.deepEqual(seen, [])
for (const name of [
  '__proto__',
  'constructor',
  '../public/any',
  'https://invalid.test/test.js',
  'exam-pdf.js',
]) {
  assert.equal(registry.has(name), false)
  await assert.rejects(registry.ready(name))
}
const visitor = { authenticated: false },
  member = { authenticated: true }
for (const name of [
  'report',
  'reviews',
  'saved',
  'admissions',
  'library-center',
  'task-center',
  'projects',
  'knowledge-graph',
  'references',
  'deep-research',
  'research-results',
  'exam-imports',
]) {
  const route = resolve('#' + name, visitor)
  assert.equal(route.gate, true, name)
  assert.deepEqual(route.data, [], name)
  assert.ok(resolve('#' + name, member).data.some(registry.has))
}
assert.deepEqual(seen, [])
for (const slot of slots) for (const key of slot.keys) assert.ok(registry.has(key), key)
await registry.ready('homeView')
assert.deepEqual(styleRequests, [])
// Open a real bookmarked route. The first stylesheet call fails while all
// scripts succeed. No partial view may render. Retry only the failed file.
const resources = vm.runInContext(read('study-resources.js') + '\nStudyResources', context)
const reports = []
const showReport = () => resources.show(resolve('#report', member), (destination) => {
  assert.ok(activeSheets.has('report-workspace.css'))
  reports.push(destination.key)
})
await showReport()
assert.deepEqual(reports, [])
assert.equal(screen.child.role, 'alert')
assert.match(screen.child.children[0].textContent, /学习报告/)
const retry = screen.child.children.find((child) => child.tag === 'button')
assert.ok(retry.focused)
assert.ok(!activeSheets.has('report-workspace.css'))
assert.ok(activeSheets.has('study-entry/practice.css'))
const priorScripts = [...seen]
const priorStyles = [...styleRequests]
await retry.onclick()
await showReport()
assert.deepEqual(reports, ['report', 'report'])
assert.deepEqual(seen, priorScripts)
assert.deepEqual(styleRequests, [...priorStyles, 'report-workspace.css'])
await assert.rejects(registry.ready('imports'))
await registry.ready('imports')
assert.deepEqual(
  seen.filter((f) => f === 'exam-pdf.js'),
  ['exam-pdf.js', 'exam-pdf.js'],
)
for (const page of Object.values(pages))
  for (const key of page.data) {
    if (!registry.has(key)) continue
    assert.ok(registry.label(key))
    await Promise.all([registry.ready(key), registry.ready(key)])
  }
assert.equal(activeSheets.size, slots.length)
for (const slot of slots)
  assert.equal(styleRequests.filter((file) => file === slot.file).length, slot.file === 'report-workspace.css' ? 2 : 1, slot.file)
function routeSheets(hash) {
  const route = resolve(hash, member)
  return slots.filter(({ keys }) => keys.some((key) => route.data.includes(key))).map((slot) => slot.file)
}
assert.deepEqual(routeSheets('#today'), [])
assert.deepEqual(routeSheets('#library'), ['study-entry/practice.css'])
assert.deepEqual(routeSheets('#packet/exercise'), [
  'study-entry/practice.css', 'exam-touch.css', 'exam-editor.css', 'exam-workspace.css',
])
assert.deepEqual(routeSheets('#paper/set'), [
  'study-entry/practice.css', 'fixed-workspace.css', 'exam-workspace.css',
])
assert.deepEqual(routeSheets('#school/pku'), ['school-workspace.css'])
assert.deepEqual(routeSheets('#exam-imports'), ['knowledge-graph.css', 'references.css', 'exam-import-review.css'])
assert.ok(!seen.includes('study-view-search.js'))
await registry.ready('searchView')
const scripts = new Set(seen)
assert.equal(scripts.size, 36)
for (const feature of ['exams', 'progress', 'research', 'feedback', 'search']) {
  const file = 'study-view-' + feature + '.js'
  assert.ok(seen.indexOf(file) > seen.indexOf('study-home.js'), 'React before ' + file)
}
assert.ok(scripts.has('study-home.js'))
for (const script of scripts)
  assert.equal(seen.filter((f) => f === script).length, script === 'exam-pdf.js' ? 2 : 1, script)
const total = [...scripts].reduce((sum, name) => sum + Buffer.byteLength(read(name)), 0)
console.log(
  'PASS: ' +
    scripts.size +
    ' lazy classic scripts, ' +
    total +
    ' raw JS bytes and ' + slots.length + ' stylesheets deferred, owner gates, single load, failed dependency retry, versions and unregistered URL refusal.',
)
