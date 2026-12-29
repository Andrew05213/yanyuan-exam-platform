import { createRequire } from 'node:module'
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const wrangler = createRequire(require.resolve('wrangler'))
const { buildSync } = require(wrangler.resolve('esbuild'))
const root = fileURLToPath(new URL('../', import.meta.url))

// A classic script can be shared by the compatibility frontend, Worker and
// test harness without maintaining a separate hand-copied implementation.
export function buildStudyBundle(name, globalName) {
  const entry = 'lib/' + name + '.ts'
  const command = 'scripts/prepare-' + name + '.mjs'
  const output = buildSync({
    absWorkingDir: root,
    entryPoints: [entry],
    bundle: true,
    platform: 'browser',
    target: 'es2020',
    format: 'iife',
    globalName,
    write: false,
    charset: 'utf8',
    legalComments: 'none',
    banner: { js: '// Generated from ' + entry + ' by ' + command + '. Do not edit.' },
  }).outputFiles[0].text
  const target = new URL('../public/' + name + '.js', import.meta.url)
  if (process.argv.includes('--write')) writeFileSync(target, output)
  else if (readFileSync(target, 'utf8') !== output)
    throw Error('Run node ' + command + ' --write, then refresh the asset references.')
}
