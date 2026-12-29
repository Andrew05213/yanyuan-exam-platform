// Test the authored React views. Browser builds use the shared client renderer.
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

const require = createRequire(import.meta.url)
const wrangler = createRequire(require.resolve('wrangler'))
const { buildSync } = require(wrangler.resolve('esbuild'))
const root = fileURLToPath(new URL('../', import.meta.url))
export function studyViews(group) {
  const { text } = buildSync({
    absWorkingDir: root, entryPoints: ['components/study/' + group + '/index.tsx'],
    bundle: true, platform: 'node', packages: 'external', format: 'cjs', jsx: 'automatic', write: false,
  }).outputFiles[0]
  const entry = { exports: {} }
  vm.runInNewContext(text, {
    require, module: entry, exports: entry.exports, URL, URLSearchParams,
    AbortController, TextEncoder, TextDecoder,
  })
  return entry.exports
}

export function renderView(component, props) {
  return renderToStaticMarkup(createElement(component, props))
}

export const testRenderer = {
  show(host, component, props) { host.innerHTML = renderView(component, props) },
  clear(host) { host.innerHTML = '' },
}
