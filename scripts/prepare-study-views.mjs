import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

const root = fileURLToPath(new URL('../', import.meta.url))
const require = createRequire(import.meta.url)
const { buildSync } = createRequire(require.resolve('wrangler'))('esbuild')
export const groups = ['exams', 'feedback', 'progress', 'research', 'search']
export const viewFile = name => 'study-view-' + name + '.js'

export function buildView(name) {
  if (!groups.includes(name)) throw Error('Unknown study view')
  const result = buildSync({
    absWorkingDir: root,
    entryPoints: ['components/study/' + name + '/index.tsx'],
    bundle: true,
    alias: {
      'react/jsx-runtime': resolve(root, 'components/study/externals/jsx.ts'),
      react: resolve(root, 'components/study/externals/react.ts'),
    },
    platform: 'browser',
    target: 'es2020',
    jsx: 'automatic',
    format: 'iife',
    globalName: 'Study' + name[0].toUpperCase() + name.slice(1),
    define: { 'process.env.NODE_ENV': '"production"' },
    minify: true,
    write: false,
    metafile: true,
    charset: 'utf8',
    legalComments: 'eof',
  })
  const inputs = Object.keys(result.metafile.inputs)
  if (inputs.some(path => path.includes('node_modules/')))
    throw Error('Shared runtime must not be copied into ' + name)
  const bytes = result.outputFiles[0].contents
  if (bytes.length > 110 * 1024) throw Error('Split the study view ' + name)
  return bytes
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  for (const name of groups) {
    const data = buildView(name)
    const file = resolve(root, 'public', viewFile(name))
    if (process.argv.includes('--write') || !existsSync(file)) writeFileSync(file, data)
    else if (!readFileSync(file).equals(data))
      throw Error('Outdated view: ' + name + '. Run node scripts/prepare-study-views.mjs --write')
    console.log('Study view', name, data.length, 'bytes')
  }
}
