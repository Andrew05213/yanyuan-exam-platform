import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import assert from 'node:assert/strict'
import { pages, resolve } from '../lib/study-navigation.ts'
const read = (file) => readFileSync('public/' + file, 'utf8')
import { eagerScripts } from './prepare-study-entry.mjs'
const seen = []
const failures = new Set(['exam-pdf.js'])
const context = vm.createContext({
  console,
  navigator: { userAgent: 'isolated-loader' },
  URL,
  window: {},
  document: {
    createElement: (tag) => {
      // React DOM probes browser support during module registration.
      if (tag === 'div') return { style: {}, setAttribute() {} }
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
    ' raw bytes deferred, owner gates, single load, failed dependency retry, versions and unregistered URL refusal.',
)
