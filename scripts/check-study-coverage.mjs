import { spawnSync } from 'node:child_process'
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { resolve, join } from 'node:path'
import { pathToFileURL } from 'node:url'

// Test entry points exercise these exact TypeScript files in Node; generated
// browser bundles, harness code and third-party dependencies are not counted.
for (const [name, min] of Object.entries({ agenda: 1, navigation: 1, scoring: 1 })) {
  const dir = mkdtempSync(join(tmpdir(), 'study-coverage-'))
  try {
    const result = spawnSync(
      process.execPath,
      ['--experimental-strip-types', 'scripts/verify_study_' + name + '.mjs'],
      {
        env: { ...process.env, NODE_V8_COVERAGE: dir },
        stdio: 'inherit',
        timeout: 45000,
      },
    )
    if (result.status !== 0) throw result.error || Error('Coverage suite failed: ' + name)
    const url = pathToFileURL(resolve('lib/study-' + name + '.ts')).href
    const functions = new Map()
    for (const f of readdirSync(dir).filter((f) => f.endsWith('.json'))) {
      for (const script of JSON.parse(readFileSync(join(dir, f), 'utf8')).result.filter(
        (s) => s.url === url,
      )) {
        for (const fn of script.functions.slice(1)) {
          const { startOffset, endOffset, count } = fn.ranges[0]
          const key = startOffset + '-' + endOffset
          functions.set(key, count || functions.get(key) || 0)
        }
      }
    }
    const hit = [...functions.values()].filter((n) => n > 0).length
    const ratio = hit / functions.size
    console.log('V8 function coverage: ' + name + ' ' + hit + '/' + functions.size)
    if (!functions.size || ratio < min) throw Error('Missing or lower function coverage: ' + name)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}
