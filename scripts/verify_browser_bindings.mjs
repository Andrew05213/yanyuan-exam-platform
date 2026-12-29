import { resolve } from 'node:path'
import assert from 'node:assert/strict'
import { Linter } from 'eslint'
import { Script } from 'node:vm'
import { classicBindings, collectReads, studySources } from './browser-linkage.mjs'

const filename = 'public/one.js'
const owner = resolve(filename)
const consumer = resolve('public/two.js')
const parser = new Linter()
const code = 'const shared = 7; function top() { const nested = 1; return shared }'
function unused(other, include = true) {
  const map = new Map([[consumer, other]])
  if (include) map.set(owner, code)
  const config = classicBindings(() => map)
  config.rules['no-unused-vars'] = 'error'
  const issues = parser.verify(code, config, { filename })
  assert.ok(issues.every(issue => issue.ruleId === 'no-unused-vars'))
  return issues.map(issue => issue.message.split("'")[1])
}
assert.deepEqual(unused('top(); nested()'), ['nested'])
assert.deepEqual(unused('function local(top) { top() }'), ['top', 'nested'])
assert.deepEqual(unused('/* top() */'), ['top', 'nested'])
assert.deepEqual(unused('top = 1'), ['top', 'nested'])
assert.deepEqual(unused('const obj = { top: "top" }; obj.top()'), ['top', 'nested'])
assert.deepEqual(unused('top()', false), ['top', 'nested'])
assert.deepEqual(unused(''), ['top', 'nested'])
const sources = studySources()
const reads = collectReads(sources)
// Duplicate top-level lexical declarations would break the browser, even if the
// conflicting pages were opened in the opposite order. Parse without executing.
new Script([...sources.values()].join('\n;\n'))
assert.ok(reads.get('StudySession')?.has(resolve('public/app.js')))
assert.ok(reads.get('renderExamPdfPage')?.has(resolve('public/exam-imports.js')))
assert.ok(!sources.has(resolve('public/admin.js')))
assert.ok(!sources.has(resolve('public/hezhi-sw.js')))
console.log('PASS: only real inter-script reads count, with local, shadowed, write-only and unrelated bindings still checked.')
