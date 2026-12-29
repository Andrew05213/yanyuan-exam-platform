import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { mkdirSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'

const require = createRequire(import.meta.url)
const wrangler = createRequire(require.resolve('wrangler'))
const { transformSync } = require(wrangler.resolve('esbuild'))
const root = new URL('../public/', import.meta.url)
// This order is part of the old classic-script contract. Exports are shared
// by the current shell, deep links, lazy pages and the offline workspace.
const groups = {
  identity: [
    'study-session.js',
    'archive-intent.js',
    'fixed-attempts.js',
    'practice-storage.js',
    'study-navigation.js',
    'study-scoring.js',
    'hub-engine.js',
  ],
  exam: [
    'written-attempt.js',
    'packet-delivery.js',
    'draft-slot.js',
    'hub.js',
    'oral-audio-analysis.js',
    'ai-grading.js',
    'workflows-engine.js',
    'offline-workspace.js',
  ],
  practice: [
    'exam-touch.js',
    'workflow-app.js',
    'mistakes.js',
    'difficulty-engine.js',
    'difficulty-ui.js',
    'ai-questions.js',
    'community.js',
  ],
  planning: [
    'school-tracks.js',
    'report-practice.js',
    'quality.js',
    'study-long-term.js',
    'study-planner.js',
    'study-chief.js',
    'study-agenda.js',
  ],
  workspace: [
    'workspace-shell.js',
    'exam-sync.js',
    'exam-workspace.js',
    'ai-generation-recovery.js',
    'exam-editor.js',
    'workspace-activity.js',
    'global-search.js',
    'work-tabs.js',
  ],
  router: ['study-features.js', 'study-resources.js', 'study-router.js', 'app.js'],
}
export const entryOrder = [
  'study-entry/identity.js',
  'study-entry/exam.js',
  'study-entry/practice.js',
  'exam-standards.js',
  'study-entry/planning.js',
  'today.js',
  'study-entry/workspace.js',
  'study-entry/router.js',
]
const sourceNames = (path) =>
  path.startsWith('study-entry/') ? groups[path.slice('study-entry/'.length, -3)] : [path]
export const eagerScripts = new Set(entryOrder.flatMap(sourceNames))
export function entryBytes(path) {
  if (!entryOrder.includes(path)) throw Error('Unrecognized study entry ' + path)
  const source = sourceNames(path)
    .map((file) => readFileSync(new URL(file, root), 'utf8'))
    .join('\n;\n')
  if (!path.startsWith('study-entry/')) return Buffer.from(source)
  // No module format or wrapping. Top-level names must survive minification.
  const result = transformSync(source, {
    sourcefile: path,
    charset: 'utf8',
    minify: true,
    target: 'es2020',
    legalComments: 'eof',
  })
  return Buffer.from(result.code)
}
export function prepareEntries(write) {
  const html = readFileSync(new URL('index.html', root), 'utf8')
  const tags = [...html.matchAll(/<script src="([^"?]+)\?v=([a-f0-9]{12})" defer><\/script>/g)]
  assert.deepEqual(
    tags.map((t) => t[1]),
    entryOrder,
    'Study script order or digest missing',
  )
  assert.equal((html.match(/<script\b/g) || []).length, entryOrder.length)
  assert.equal(eagerScripts.size, entryOrder.flatMap(sourceNames).length)
  mkdirSync(new URL('study-entry/', root), { recursive: true })
  let size = 0
  for (const [, path, version] of tags) {
    const data = entryBytes(path)
    assert.equal(
      createHash('sha256').update(data).digest('hex').slice(0, 12),
      version,
      'Refresh ' + path + ' via check-study-assets.mjs --write',
    )
    const file = new URL(path, root)
    if (path.startsWith('study-entry/')) {
      if (write || !existsSync(file)) writeFileSync(file, data)
      else assert.ok(data.equals(readFileSync(file)), 'Outdated build: ' + path)
    }
    size += data.length
  }
  console.log('Study startup:', eagerScripts.size, 'sources,', tags.length, 'scripts,', size, 'bytes')
}
if (process.argv[1] === fileURLToPath(import.meta.url)) prepareEntries(process.argv.includes('--write'))
