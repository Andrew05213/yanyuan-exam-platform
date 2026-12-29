// The same lint configuration and warning policy apply locally and in CI.
import { ESLint } from 'eslint'
import ts from 'typescript'
import { readFileSync } from 'node:fs'
import { relative, resolve, dirname } from 'node:path'
const root = process.cwd()
const slash = (p) => relative(root, p).replaceAll('\\', '/')
// Do not cache providers independently from the scripts reading their exports.
const lint = new ESLint({ cache: false })
const results = await lint.lintFiles(['.'])
const failed = results.filter(r => r.errorCount || r.warningCount)
if (failed.length) {
  console.error((await lint.loadFormatter('stylish')).format(failed))
  throw Error('Resolve all ESLint errors and warnings before merging.')
}
const edges = new Map()
const files = new Set(results.map((r) => slash(r.filePath)))
for (const r of results) {
  const name = slash(r.filePath)
  if (!/\.(?:tsx?|[mc]ts)$/.test(name)) continue
  const ast = ts.createSourceFile(name, readFileSync(name, 'utf8'), ts.ScriptTarget.Latest, false)
  const deps = []
  for (const s of ast.statements) {
    if (!ts.isImportDeclaration(s) && !ts.isExportDeclaration(s)) continue
    if (s.isTypeOnly || s.importClause?.isTypeOnly || !s.moduleSpecifier) continue
    const clause = s.importClause?.namedBindings ?? s.exportClause
    if (!s.importClause?.name && clause?.elements?.length && clause.elements.every((e) => e.isTypeOnly))
      continue
    const spec = s.moduleSpecifier.text
    if (!spec.startsWith('.') && !spec.startsWith('@/')) continue
    const stem = slash(spec.startsWith('@/') ? resolve(spec.slice(2)) : resolve(dirname(name), spec)).replace(
      /\.[mc]?js$/,
      '',
    )
    const dep = [stem, stem + '.ts', stem + '.tsx', stem + '.mts', stem + '.cts', stem + '/index.ts', stem + '/index.tsx'].find((p) =>
      files.has(p),
    )
    if (!dep) continue
    deps.push(dep)
    const invalid =
      (name.startsWith('lib/') && dep.startsWith('app/api/')) ||
      (/^(components|app\/(literature|humanities))\//.test(name) && /^(worker|db|app\/api)\//.test(dep))
    if (invalid) throw Error('Wrong dependency direction: ' + name + ' imports ' + dep)
  }
  edges.set(name, deps)
}
// A path back to the importer means this runtime dependency participates in a cycle.
for (const [name, deps] of edges)
  for (const dep of deps) {
    const seen = new Set([dep])
    for (const item of seen) {
      if (item === name) {
        throw Error('Runtime module cycle: ' + name + ' imports ' + dep)
      }
      for (const next of edges.get(item) ?? []) seen.add(next)
    }
  }
console.log('PASS: zero lint errors and warnings, dependency direction and runtime cycles on ' + files.size + ' files.')
