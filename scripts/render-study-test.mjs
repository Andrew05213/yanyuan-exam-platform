import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

// Exercise the same TSX views as the production browser with no DOM emulation.
// React's server renderer stays entirely outside the public bundle.
const require = createRequire(import.meta.url)
const wrangler = createRequire(require.resolve('wrangler'))
const { buildSync } = require(wrangler.resolve('esbuild'))
const { text } = buildSync({
  absWorkingDir: fileURLToPath(new URL('../', import.meta.url)),
  stdin: {
    contents:
      "export * from './components/study-opening';export * from './components/study-records';export * from './components/workspace-links'",
    resolveDir: fileURLToPath(new URL('../', import.meta.url)),
  },
  bundle: true,
  platform: 'node',
  packages: 'external',
  format: 'cjs',
  jsx: 'automatic',
  write: false,
}).outputFiles[0]
const entry = { exports: {} }
vm.runInNewContext(text, { require, module: entry, exports: entry.exports })
export function renderStudy(name, props) {
  return renderToStaticMarkup(createElement(entry.exports[name], props))
}
