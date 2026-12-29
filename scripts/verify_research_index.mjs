// Exercise real repository SQL without a Worker binding, network or persisted state.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import {
  archivedReport,
  countReports,
  recentReports,
  searchReports,
  withReportCatalog,
} from '../lib/research-projects/report-store.ts'
import { projectsUsingSource } from '../lib/research-projects/source-links.ts'

const db = new DatabaseSync(':memory:', { enableForeignKeyConstraints: true })
const read = (name) => readFileSync(name, 'utf8')
const ledger = JSON.parse(read('drizzle/meta/_journal.json')).entries
const sql = (entry) => read('drizzle/' + entry.tag + '.sql')
assert.equal(ledger[37].tag, '0037_research_index')
const migration = sql(ledger[37])
const backfill = read('scripts/backfill-research-index.sql').trim()
assert.ok(migration.trim().endsWith(backfill))
const plan = new Set()
// Node SQLite accepts numbered parameters as named bindings. Capture plans
// from the production statements as prepared, including the mixed-schema read.
const local = {
  prepare(query) {
    const statement = db.prepare(query)
    return {
      bind(...values) {
        const args = query.includes('?1')
          ? [Object.fromEntries(values.map((v, i) => ['?' + (i + 1), v]))]
          : values
        for (const row of db.prepare('EXPLAIN QUERY PLAN ' + query).all(...args)) plan.add(row.detail)
        return {
          first: async () => statement.get(...args) ?? null,
          all: async () => ({ results: statement.all(...args) }),
        }
      },
    }
  },
}
const count = (name) => db.prepare('SELECT count(*) AS n FROM ' + name).get().n
const raw = (id) => db.prepare('SELECT payload FROM research_projects WHERE id=?').get(id).payload
const text = { kind: 'text', id: 'edition', revision: 4, passage: 'p2' }
const review = { kind: 'reference', id: 'review-ref' }
const material = { kind: 'note', id: 'material' }
const reported = { kind: 'note', id: 'only-in-report' }
const dependency = { source: reported, version: 'report-pin' }
const project = (id, ownerId, reportId = id, legacy = false) => ({
  id, ownerId, title: '课题 ' + id, revision: 1, status: 'active',
  workbench: {
    materials: [material],
    review: [{ source: review, version: 'pinned-review' }],
    entities: ['work:genji'],
    hypotheses: [{
      id: 'claim', confirmed: true,
      evidence: [{
        id: 'ev', side: 'counter', source: text, version: 'text-pin', quote: 'PRIVATE_QUOTE',
        span: { start: 11, end: 24, prefix: 'PRIVATE_CONTEXT' },
        reading: { source: { kind: 'analysis', id: 'run' }, version: 'run-pin', index: 2 },
      }],
    }],
    reports: [{
      id: reportId, at: '2026-01-01T00:00:00.000Z',
      report: { title: '归档 ' + ownerId + ' ' + id, sections: [{ heading: '正文', paragraphs: ['PRIVATE_' + ownerId] }] },
      ...(legacy ? {} : { manifest: { schema: 1, sources: [dependency] } }),
    }],
  },
})
const insert = (p) => db.prepare('INSERT INTO research_projects VALUES(?,?,?,?,?,?)')
  .run(p.id, p.ownerId, JSON.stringify(p), p.status, p.revision, '2026-01-01')
const tables = ['research_index_state', 'research_project_reports', 'research_project_sources',
  'research_project_evidence', 'research_project_dependencies']
const counts = () => tables.map(count)
async function checkReads() {
  assert.equal((await countReports(local, 'alice')).count, 2)
  assert.equal((await countReports(local, 'unknown')).count, 0)
  assert.equal((await recentReports(local, 'alice', 1)).results.length, 1)
  assert.deepEqual((await searchReports(local, 'alice', '归档')).map((r) => r.id), ['shared', 'z'])
  assert.equal(await archivedReport(local, 'bob', 'z'), null)
  assert.equal(await archivedReport(local, 'alice', 'shared', 'z'), null)
  const record = await archivedReport(local, 'alice', 'shared')
  assert.equal(record.projectId, 'a')
  assert.deepEqual(record.archive, project('a', 'alice', 'shared').workbench.reports[0])
  assert.equal((await archivedReport(local, 'bob', 'shared')).projectId, 'b')
  assert.equal((await archivedReport(local, 'alice', 'z')).archive.manifest, undefined)
  for (const source of [text, material, review, { kind: 'entity', id: 'work:genji' }]) {
    assert.deepEqual((await projectsUsingSource(local, 'alice', source)).sort(), ['a', 'z'])
  }
  assert.deepEqual(await projectsUsingSource(local, 'alice', reported), ['a'])
  assert.deepEqual(await projectsUsingSource(local, 'alice', { ...text, revision: 3 }), [])
  assert.deepEqual(await projectsUsingSource(local, 'unknown', text), [])
}

try {
  for (const entry of ledger.slice(0, 37)) db.exec(sql(entry))
  insert(project('a', 'alice', 'shared'))
  insert(project('b', 'bob', 'shared'))
  for (let i = 0; i < 12; i++) insert(project('mid-' + i, 'other'))
  insert(project('z', 'alice', 'z', true))
  const original = raw('a')
  await checkReads()
  // An interrupted migration must not require a destructive repair.
  db.exec('BEGIN')
  db.exec(migration)
  db.exec('ROLLBACK')
  assert.equal(raw('a'), original)
  await checkReads()
  // Use the same statement boundaries as the D1 runner.
  for (const statement of migration.split('--> statement-breakpoint')) db.exec(statement)
  assert.deepEqual(counts(), [10, 10, 30, 10, 10])
  assert.equal(raw('a'), original)
  await checkReads()
  assert.equal(db.prepare(backfill).run().changes, 5)
  assert.equal(db.prepare(backfill).run().changes, 0)
  db.exec(migration)
  assert.deepEqual(counts(), [15, 15, 45, 15, 14])
  assert.equal(db.prepare("SELECT source_count FROM research_project_reports WHERE project_id='z'").get().source_count, null)
  await checkReads()
  for (const index of ['reports_lookup', 'reports_recent', 'sources_lookup', 'evidence_lookup', 'dependencies_lookup']) {
    assert.ok([...plan].some((line) => line.includes('research_project_' + index)), index + ' missing from query plan')
  }
  // A stale revision is not authoritative. The same query must still find
  // both the unindexed original and its indexed neighbour exactly once.
  db.exec("UPDATE research_index_state SET revision=99 WHERE project_id='a'")
  await checkReads()
  db.exec("UPDATE research_index_state SET revision=1 WHERE project_id='a'")
  const position = db.prepare("SELECT * FROM research_project_evidence WHERE project_id='a'").get()
  assert.deepEqual([position.side, position.span_start, position.span_end, position.reading_id, position.reading_ordinal],
    ['counter', 11, 24, 'run', 2])
  for (const table of tables) {
    const rows = db.prepare('SELECT * FROM ' + table).all()
    assert.doesNotMatch(JSON.stringify(rows), /PRIVATE_/)
  }
  // An old writer only knows research_projects. Do not regenerate all
  // projections for a draft-only edit, even for an already archived project.
  db.exec(`CREATE TEMP TRIGGER prevent_reindex BEFORE DELETE ON research_project_evidence
    WHEN OLD.project_id='a' BEGIN SELECT RAISE(ABORT,'projection churn'); END;`)
  const update = db.prepare('UPDATE research_projects SET payload=?,revision=?,status=? WHERE id=? AND revision=?')
  const edited = JSON.parse(original)
  edited.workbench.draft = { conclusion: 'PRIVATE_DRAFT' }
  edited.revision = 2
  edited.status = 'archived'
  assert.equal(update.run(JSON.stringify(edited), 2, 'archived', 'a', 1).changes, 1)
  assert.equal(update.run(original, 1, 'active', 'a', 1).changes, 0)
  assert.equal(db.prepare("SELECT revision FROM research_index_state WHERE project_id='a'").get().revision, 2)
  await checkReads()
  db.exec('DROP TRIGGER prevent_reindex')
  const changed = JSON.parse(raw('a'))
  changed.workbench.reports[0].id = 'replaced'
  changed.workbench.hypotheses = []
  changed.revision = 3
  // A failed child write cannot partially commit the parent or clear its previous rows.
  db.exec(`CREATE TEMP TRIGGER fail_projection BEFORE INSERT ON research_project_reports
    WHEN NEW.report_id='replaced' BEGIN SELECT RAISE(ABORT,'test interruption'); END;`)
  assert.throws(() => update.run(JSON.stringify(changed), 3, 'active', 'a', 2), /test interruption/)
  assert.equal(raw('a'), JSON.stringify(edited))
  await checkReads()
  db.exec('DROP TRIGGER fail_projection')
  assert.equal(update.run(JSON.stringify(changed), 3, 'active', 'a', 2).changes, 1)
  assert.equal(await archivedReport(local, 'alice', 'shared'), null)
  assert.equal((await archivedReport(local, 'alice', 'replaced')).projectId, 'a')
  assert.deepEqual(await projectsUsingSource(local, 'alice', text), ['z'])
  db.exec("UPDATE research_projects SET status='deleted' WHERE id='a'")
  assert.equal(await archivedReport(local, 'alice', 'replaced'), null)
  db.exec("DELETE FROM research_projects WHERE owner_id IN ('alice','other')")
  assert.deepEqual(counts(), [1, 1, 3, 1, 1])
  assert.equal((await archivedReport(local, 'bob', 'shared')).projectId, 'b')
  db.exec("DELETE FROM research_projects WHERE owner_id='bob'")
  assert.deepEqual(counts(), [0, 0, 0, 0, 0])
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), [])
  assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check, 'ok')
  let failures = 0
  await assert.rejects(withReportCatalog(async () => { failures++; throw Error('I/O failure') }), /I\/O/)
  assert.equal(failures, 1)
  console.log('PASS: original and mixed reads, bounded idempotent backfill, atomic legacy writes, deletion and five indexed query plans.')
} finally {
  db.close()
}
