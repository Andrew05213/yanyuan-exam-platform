/** Run from the checkout root. Static inventory only. Never opens a DB. */
import { readFileSync as read, readdirSync as list } from 'node:fs'
import { createHash } from 'node:crypto'
import { strict as assert } from 'node:assert'
import { entities, relations, sources } from '../../app/literature/atlas/network.ts'
import { mainnetNodes, mainnetEdges, mainnetSelection } from '../../app/literature/atlas/star-domain.ts'
import { entryArticles } from '../../app/literature/atlas/star-articles.ts'
import { editorial } from '../../app/literature/atlas/star-index.ts'

const src = (p) => read(p, 'utf8'),
  json = (p) => JSON.parse(src(p))
const hash = (s) => createHash('sha256').update(s).digest('hex')
const digest = (items) => hash(JSON.stringify(items.map((x) => JSON.stringify(x)).sort()))
const base = '0f2e678366b4658c7603ebb119cfb3849bc5ae0a'
const school = json('public/schools.json'),
  bank = json('public/bank.json')
const migrations = list('drizzle')
  .filter((f) => f.endsWith('.sql'))
  .sort()
assert.deepEqual(
  migrations,
  json('drizzle/meta/_journal.json').entries.map((x) => x.tag + '.sql'),
)
const tables = new Map(),
  triggers = [],
  indexes = []
for (const file of migrations) {
  const sql = src('drizzle/' + file).replaceAll(String.fromCharCode(96), '')
  // Only describe the CREATE and ALTER grammar of the audited set. New forms need review.
  assert(!/\b(?:DROP TABLE|RENAME COLUMN|RENAME TO|DROP COLUMN)\b/i.test(sql))
  for (const m of sql.matchAll(/CREATE TABLE (?:IF NOT EXISTS )?(\w+)\s*\(([^;]+?)\)\s*;/gi)) {
    const fields = [...m[2].matchAll(/(?:^|,)\s*(\w+)\s+(text|integer|real|numeric|blob)\b/gi)].map(
      (f) => f[1],
    )
    assert(fields.length > 0, m[1])
    tables.set(m[1], { name: m[1], migration: file.slice(0, 4), fields })
  }
  for (const m of sql.matchAll(/ALTER TABLE\s+(\w+)\s+ADD\s+(?:COLUMN\s+)?(\w+)/gi))
    tables.get(m[1]).fields.push(m[2])
  for (const m of sql.matchAll(/CREATE TRIGGER (?:IF NOT EXISTS )?(\w+)/gi)) triggers.push(m[1])
  for (const m of sql.matchAll(/CREATE (?:UNIQUE )?INDEX (?:IF NOT EXISTS )?(\w+)/gi)) indexes.push(m[1])
}
const routes = list('app/api', { recursive: true })
  .filter((p) => p.endsWith('/route.ts'))
  .sort()
  .map((p) => {
    const body = src('app/api/' + p)
    const methods = Array.from(
      body.matchAll(/export\s+(?:async\s+)?(?:function|const)\s+(GET|POST|PUT|DELETE|PATCH)\b/g),
      (m) => m[1],
    )
    for (const m of body.matchAll(/export\s*\{([^}]+)\}\s*from/g)) {
      for (const name of m[1].split(',').map((v) => v.trim()))
        if (['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].includes(name)) methods.push(name)
    }
    return {
      path: '/api/' + p.replace('/route.ts', ''),
      methods: methods.length ? methods : ['检查转发导出'],
      file: 'app/api/' + p,
    }
  })
const html = src('public/index.html')
const suites = Array.from(src('scripts/verify-ci.mjs').matchAll(/'(verify_\w+\.mjs)'/g), (m) => m[1])
const nodes = new Map(entities.map((n) => [n.id, n])),
  citations = new Set(sources.map((s) => s.id))
assert.equal(nodes.size, entities.length)
assert.equal(citations.size, sources.length)
for (const e of relations)
  assert(nodes.has(e.from) && nodes.has(e.to) && citations.has(e.source), JSON.stringify(e))
const witnessed = relations.filter(
  (e) =>
    !editorial(e) && e.type !== '目录署名' && !e.status.includes('待复核') && e.status !== '合成压测记录',
)
const verified = new Set(witnessed.map((e) => JSON.stringify([e.from, e.type, e.to])))
const pairs = relations.filter((e) => e.type === '译自').map((e) => [nodes.get(e.to), nodes.get(e.from)])
const countPair = (a, b) =>
  pairs.filter(
    ([x, y]) => (x.originalLanguage ?? x.language) === a && (y.versionLanguage ?? y.language) === b,
  ).length
const tablesList = [...tables.values()]
const contract = {
  base,
  pages: {
    scripts: (html.match(/<script src=/g) || []).length,
    styles: (html.match(/<link rel="stylesheet"/g) || []).length,
  },
  database: {
    migrations: migrations.length,
    tables: tables.size,
    triggers: triggers.length,
    declaredIndexes: indexes.length,
  },
  apiRoutes: routes.length,
  suites: suites.length,
  practice: {
    schoolIds: school.schools.map((x) => x.id),
    pending: school.schools.filter((x) => x.examStandardStatus === 'pending').map((x) => x.id),
    oral: school.oralItems.length,
    papers: bank.papers.map((p) => ({ id: p.id, count: p.count })),
  },
  catalog: {
    entities: entities.length,
    relations: relations.length,
    citations: sources.length,
    eligibleUnique: verified.size,
    zhToJa: countPair('zh', 'ja'),
    jaToZh: countPair('ja', 'zh'),
    articles: Object.keys(entryArticles).length,
    mainnetNodes: mainnetNodes.length,
    mainnetEdges: mainnetEdges.length,
    ...mainnetSelection,
  },
  hashes: {
    entities: digest(entities),
    relations: digest(relations),
    sources: digest(sources),
    graph: digest(mainnetEdges),
    articles: hash(JSON.stringify(entryArticles)),
    migrations: hash(migrations.map((f) => f + ':' + hash(src('drizzle/' + f))).join('\n')),
    practice: Object.fromEntries(
      ['bank', 'schools', 'difficulty', 'workflows', 'exam-standards'].map((n) => [
        n,
        hash(src('public/' + n + '.json')),
      ]),
    ),
  },
}
if (process.argv.includes('--inventory')) {
  console.log(
    JSON.stringify({ contract, tables: tablesList, triggers, indexes, routes, suites, migrations }, null, 2),
  )
} else if (process.argv.includes('--print')) {
  console.log(JSON.stringify(contract, null, 2))
} else {
  assert.deepEqual(contract, json('candidate-v4/checks/reference.json'))
  const saved = json('candidate-v4/checks/inventory.json')
  assert.deepEqual({ contract, tables: tablesList, triggers, indexes, routes, suites, migrations }, saved)
  console.log('PASS · 内容与结构快照一致，所有原始关系的两端和出处均存在。未访问数据库。')
}
