import { spawnSync } from 'node:child_process'
import { resolve } from 'node:path'

// Each report measures a single, directly imported TS source. An empty report,
// or a renamed module missing from coverage, must also fail the build.
for (const name of ['agenda', 'navigation', 'scoring']) {
  const source = 'lib/study-' + name + '.ts'
  const result = spawnSync(process.execPath, [
    '--experimental-strip-types',
    '--test',
    '--experimental-test-coverage',
    '--test-reporter=lcov',
    '--test-coverage-include=' + source,
    'scripts/verify_study_' + name + '.mjs',
  ], { encoding: 'utf8', timeout: 90000 })
  if (result.status !== 0) {
    console.error(result.stderr)
    throw result.error || Error('Coverage suite failed. Re-run scripts/verify_study_' + name + '.mjs')
  }
  const records = result.stdout.split('end_of_record').map((s) => s.trim()).filter(Boolean)
  const entry = records.find((s) => resolve(s.match(/^SF:(.+)$/m)?.[1] || '') === resolve(source))
  if (!entry) throw Error('Missing V8 report for ' + source)
  const metrics = Object.fromEntries([...entry.matchAll(/^(FN|BR|L)(F|H):(\d+)$/gm)].map(
    ([, kind, count, value]) => [kind + count, Number(value)],
  ))
  for (const [kind, label, threshold] of [['FN', 'functions', 100], ['BR', 'branches', 90], ['L', 'lines', 99]]) {
    const hit = metrics[kind + 'H']
    const total = metrics[kind + 'F']
    const ratio = 100 * hit / total
    console.log('V8 ' + name + ' ' + label + ' ' + hit + '/' + total + ' (' + ratio.toFixed(2) + '%)')
    if (!Number.isFinite(ratio) || ratio < threshold || ratio > 100)
      throw Error(name + ' must cover at least ' + threshold + '% of ' + label)
  }
}
