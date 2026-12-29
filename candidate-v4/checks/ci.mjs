// Isolated UI tests and bundle check. Frozen content comparison is an explicit release check.
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
execFileSync(
  process.execPath,
  ['--experimental-strip-types', '--test', 'candidate-v4/checks/session.test.mjs'],
  { stdio: 'inherit' },
)
await import('../build.mjs')
const html = readFileSync('outputs/v4-preview/dist/index.html', 'utf8')
assert(!/<script[^>]+src=|<link[^>]+stylesheet/i.test(html))
assert(html.includes("connect-src 'none'"))
for (const title of ['备考首页', '笔试工作台', '研究首页', '版本对读']) assert(html.includes(title))
console.log('PASS · independent offline prototype build')
