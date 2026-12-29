// Repository-wide, file-scoped debt budgets. A clean file cannot borrow
// another file's allowance. The snapshot can only shrink in normal use.
import { ESLint } from 'eslint'
import ts from 'typescript'
import typescript from 'eslint-config-next/typescript'
import { readFileSync, writeFileSync } from 'node:fs'
import { relative, resolve, dirname } from 'node:path'
const root = process.cwd()
const slash = (p) => relative(root, p).replaceAll('\\', '/')
// Use the project's TypeScript recommended rules and core checks for
// classic scripts. Full framework lint is still available through pnpm lint.
const common = {
  'no-debugger': 'error',
  'no-dupe-keys': 'error',
  'no-unreachable': 'error',
  'no-unsafe-finally': 'error',
  'no-constant-binary-expression': 'error',
  'no-fallthrough': 'error',
  'no-unused-vars': ['error', { args: 'after-used', caughtErrors: 'none' }],
}
const lint = new ESLint({
  overrideConfigFile: true,
  overrideConfig: [
    { files: ['**/*.js', '**/*.mjs'], rules: common },
    ...typescript.filter((c) => !c.ignores).map((c) => ({ ...c, files: ['**/*.ts', '**/*.tsx'] })),
  ],
  cache: true,
  cacheStrategy: 'content',
  cacheLocation: '.cache/quality/',
  ignorePatterns: ['public/study-home.js', 'public/study-entry/**'],
})
const results = await lint.lintFiles([
  'app/**/*.{ts,tsx}',
  'components/**/*.{ts,tsx}',
  'lib/**/*.ts',
  'db/**/*.ts',
  'worker/**/*.ts',
  'scripts/*.mjs',
  'public/*.js',
])
const counts = {},
  details = new Map(),
  edges = new Map()
function charge(key, location) {
  counts[key] = (counts[key] || 0) + 1
  if (!details.has(key)) details.set(key, location)
}
const files = new Set(results.map((r) => slash(r.filePath)))
for (const r of results) {
  const name = slash(r.filePath)
  for (const m of r.messages) {
    if (!m.ruleId || m.fatal) throw Error(name + ': ' + m.message)
    charge(name + ' ' + m.ruleId, name + ':' + m.line + ' ' + m.message.split('\n')[0])
  }
  if (!/\.tsx?$/.test(name)) continue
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
      /\.js$/,
      '',
    )
    const dep = [stem, stem + '.ts', stem + '.tsx', stem + '/index.ts', stem + '/index.tsx'].find((p) =>
      files.has(p),
    )
    if (!dep) continue
    deps.push(dep)
    const invalid =
      (name.startsWith('lib/') && dep.startsWith('app/api/')) ||
      (/^(components|app\/(literature|humanities))\//.test(name) && /^(worker|db|app\/api)\//.test(dep))
    if (invalid) charge(name + ' imports ' + dep, 'Wrong dependency direction')
  }
  edges.set(name, deps)
}
// A path back to the importer means this runtime dependency participates in a cycle.
for (const [name, deps] of edges)
  for (const dep of deps) {
    const seen = new Set([dep])
    for (const item of seen) {
      if (item === name) {
        charge(name + ' cycle ' + dep, 'Runtime module cycle')
        break
      }
      for (const next of edges.get(item) ?? []) seen.add(next)
    }
  }
const file = 'scripts/quality-baseline.json'
const before = JSON.parse(readFileSync(file, 'utf8'))
const added = Object.keys(counts).filter((k) => counts[k] > (before[k] ?? 0))
if (added.length) {
  for (const k of added) console.error(k, counts[k], 'previously', before[k] ?? 0, details.get(k))
  throw Error('Resolve the new violations before updating the baseline.')
}
const lower = Object.keys(before).filter((k) => (counts[k] ?? 0) < before[k])
if (process.argv.includes('--tighten')) {
  writeFileSync(
    file,
    JSON.stringify(
      Object.fromEntries(
        Object.keys(counts)
          .sort()
          .map((k) => [k, counts[k]]),
      ),
      null,
      2,
    ) + '\n',
  )
} else if (lower.length) {
  throw Error('Remove obsolete allowances with node scripts/check-quality.mjs --tighten: ' + lower.join(', '))
}
console.log(
  'PASS: ESLint, dependency direction and runtime cycles on ' +
    files.size +
    ' files. Existing findings: ' +
    Object.values(counts).reduce((a, b) => a + b, 0),
)
