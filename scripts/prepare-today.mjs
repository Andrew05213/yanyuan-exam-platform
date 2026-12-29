import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'

const require = createRequire(import.meta.url)
const wrangler = createRequire(require.resolve('wrangler'))
const { buildSync } = require(wrangler.resolve('esbuild'))
const root = fileURLToPath(new URL('../', import.meta.url))
const file = new URL('../public/study-home.js', import.meta.url)

// Keep React out of the always-loaded legacy script list and out of Git.
// The content digest in study-features is checked even on a clean checkout.
export function buildHome() {
  const bytes = buildSync({
    absWorkingDir: root,
    entryPoints: ['components/study/runtime.ts'],
    bundle: true,
    platform: 'browser',
    target: 'es2020',
    jsx: 'automatic',
    format: 'iife',
    globalName: 'StudyHome',
    define: { 'process.env.NODE_ENV': '"production"' },
    minify: true,
    write: false,
    charset: 'utf8',
    legalComments: 'eof',
  }).outputFiles[0].contents
  if (bytes.length > 210 * 1024) throw Error('Study home exceeded its 210 KiB bundle budget.')
  return bytes
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const bytes = buildHome()
  if (process.argv.includes('--write') || !existsSync(file)) writeFileSync(file, bytes)
  else if (!readFileSync(file).equals(bytes))
    throw Error('Run node scripts/prepare-today.mjs --write, then refresh asset versions.')
  console.log('Study home:', bytes.length, 'bytes,', gzipSync(bytes).length, 'gzip bytes.')
}
