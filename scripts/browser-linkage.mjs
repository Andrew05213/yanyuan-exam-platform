// Browser scripts loaded into the same document share their top-level bindings.
// Only unresolved *reads* in a different script can consume such a declaration.
// Independent pages, service workers and nested/local bindings are out of scope.
import { Linter } from 'eslint'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { eagerScripts } from './prepare-study-entry.mjs'

export function studySources() {
  const names = new Set(eagerScripts)
  const features = readFileSync('public/study-features.js', 'utf8')
  for (const [, name] of features.matchAll(/['"]([a-z0-9-]+\.js)\?v=[a-f0-9]{12}['"]/g)) {
    // The separately bundled React entry has no free application variables.
    if (name !== 'study-home.js' && !name.startsWith('study-view-')) names.add(name)
  }
  return new Map([...names].map(name => {
    const path = resolve('public', name)
    return [path, readFileSync(path, 'utf8')]
  }))
}

export function collectReads(sources) {
  const reads = new Map()
  const parser = new Linter()
  for (const [path, source] of sources) {
    const messages = parser.verify(source, { languageOptions: { sourceType: 'script' } })
    if (messages.length) throw Error(path + ': ' + messages[0].message)
    const { globalScope } = parser.getSourceCode().scopeManager
    for (const ref of globalScope.through) {
      if (!ref.isRead()) continue
      const name = ref.identifier.name
      if (!reads.has(name)) reads.set(name, new Set())
      reads.get(name).add(path)
    }
  }
  return reads
}

// Use ESLint's scope API, as with references from templates. Both the core
// and TypeScript unused-variable rules remain active for every source file.
export function classicBindings(getSources = studySources) {
  let index
  const rule = {
    meta: { type: 'problem', schema: [] },
    create(context) {
      return {
        Program(node) {
          if (!index) {
            const sources = getSources()
            index = { paths: new Set(sources.keys()), reads: collectReads(sources) }
          }
          const path = resolve(context.physicalFilename)
          if (!index.paths.has(path)) return
          const source = context.sourceCode
          const scope = source.getScope(node)
          const top = scope.childScopes.find(item => item.type === 'module') ?? scope
          for (const variable of top.variables) {
            if (!variable.defs.length) continue
            const readers = index.reads.get(variable.name)
            if (readers && [...readers].some(reader => reader !== path)) {
              source.markVariableAsUsed(variable.name, node)
            }
          }
        },
      }
    },
  }
  return {
    files: ['public/*.js'],
    languageOptions: { sourceType: 'script' },
    plugins: { study: { rules: { 'shared-bindings': rule } } },
    rules: { 'study/shared-bindings': 'error' },
  }
}
