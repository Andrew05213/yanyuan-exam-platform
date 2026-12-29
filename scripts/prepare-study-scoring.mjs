import { createRequire } from 'node:module'
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

// Use the project's locked build tool. The legacy hash-based frontend loads
// classic scripts. It needs the same implementation as the TypeScript Worker.
const require = createRequire(import.meta.url)
const wrangler = createRequire(require.resolve('wrangler'))
const { buildSync } = require(wrangler.resolve('esbuild'))
const output = buildSync({
  absWorkingDir: fileURLToPath(new URL('../', import.meta.url)),
  entryPoints: ['lib/study-scoring.ts'],
  bundle: true,
  platform: 'browser',
  target: 'es2020',
  format: 'iife',
  globalName: 'StudyScoring',
  write: false,
  charset: 'utf8',
  legalComments: 'none',
  banner: { js: '// Generated from lib/study-scoring.ts by scripts/prepare-study-scoring.mjs. Do not edit.' },
}).outputFiles[0].text
const target = new URL('../public/study-scoring.js', import.meta.url)
if (process.argv.includes('--write')) writeFileSync(target, output)
else if (readFileSync(target, 'utf8') !== output)
  throw Error('Run node scripts/prepare-study-scoring.mjs --write, then refresh the asset references.')
