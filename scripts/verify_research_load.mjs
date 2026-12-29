// No environment bindings or service credentials. The entire fixture, SQLite
// backup and second restored database are local to a fresh temporary directory.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync, backup } from 'node:sqlite'
import { createProject } from '../lib/research-projects/core.mjs'
import { projectDirectory } from '../lib/research-projects/directory.ts'
import { readProject, writeProject } from '../lib/research-projects/project-store.ts'
import { archivedReport, countReports } from '../lib/research-projects/report-store.ts'

const stamp = '2026-01-01T00:00:00.000Z'
const owners = ['owner-a', 'owner-b']
const projectsPerOwner = 50
const reportsPerProject = 10
const source = { kind: 'note', id: 'fixture' }
const read = file => readFileSync(file, 'utf8')
const ledger = JSON.parse(read('drizzle/meta/_journal.json')).entries
function fixture(owner, number) {
  const id = owner + '-' + String(number).padStart(3, '0')
  const project = createProject({ projectId: id, actor: owner, title: '对读 ' + id,
    question: '如何复核这组版本？', description: '合成负载，用于验证归档和权限。' })
  const reports = Array.from({ length: reportsPerProject }, (_, version) => ({
    id: 'report-' + id + '-' + version,
    at: new Date(Date.parse(stamp) + version * 60000).toISOString(),
    manifest: { schema: 1, sources: [{ source, version: '1' }] },
    report: {
      title: project.title + ' 第 ' + version + ' 版',
      subtitle: '合成资料',
      metadata: [id],
      sections: Array.from({ length: 8 }, (_, section) => ({
        heading: '段落 ' + section,
        paragraphs: Array.from({ length: 3 }, (_, index) => id + ' ' + version + '.' + section + '.' +
          index + ' 日中对读，逐条记录。'.repeat(85)),
      })),
    },
    links: [],
  }))
  project.workbench = {
    theme: '', purpose: '', plan: '原计划', progress: '', materials: [source], review: [],
    draft: { background: '', method: '', limitations: '', conclusion: '' },
    hypotheses: [{ id: 'claim', claim: '文本是否有异文？', confirmed: false, revision: '', evidence: [
      { id: 'entry', side: 'counter', version: '1', source, locator: '合成段落', reason: '待复核', quote: '' },
    ] }],
    reports,
  }
  const bytes = Buffer.byteLength(JSON.stringify(project))
  assert.ok(bytes > 500000 && bytes < 850000, 'keep load representative of an in-limit project')
  return project
}

// Measure documents and bindings at the Worker/database boundary. SQLite's
// internal page writes, network transfer and cache behavior are distinct.
function instrument(db) {
  const totals = { read: 0, bound: 0, rows: 0 }
  function bytes(value) { return Buffer.byteLength(JSON.stringify(value)) }
  function collect(value) {
    totals.read += bytes(value)
    totals.rows += Array.isArray(value) ? value.length : Number(value !== null)
    return value
  }
  return {
    totals,
    prepare(sql) {
      const statement = db.prepare(sql)
      return { bind(...values) {
        totals.bound += bytes(values)
        const args = sql.includes('?1')
          ? [Object.fromEntries(values.map((value, index) => ['?' + (index + 1), value]))] : values
        return {
          all: async () => ({ results: collect(statement.all(...args)) }),
          first: async () => collect(statement.get(...args) ?? null),
          run: async () => ({ meta: { changes: statement.run(...args).changes } }),
        }
      } }
    },
  }
}

const tables = ['research_projects', 'research_project_directory', 'research_index_state',
  'research_project_reports', 'research_project_sources', 'research_project_evidence',
  'research_project_dependencies', 'entries']
function digest(db, table) {
  const hash = createHash('sha256')
  for (const row of db.prepare('SELECT * FROM ' + table + ' ORDER BY rowid').iterate()) {
    hash.update(JSON.stringify(row)).update('\n')
  }
  return hash.digest('hex')
}
function snapshot(db) {
  assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check, 'ok')
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), [])
  return Object.fromEntries(tables.map(name => [name, digest(db, name)]))
}
function fill(db, sql) {
  const backfill = db.prepare(read('scripts/' + sql))
  let total = 0
  for (let pass = 0; pass < 20; pass++) {
    const { changes } = backfill.run()
    if (!changes) return total
    assert.ok(changes > 0 && changes <= 10)
    total += changes
  }
  throw Error('Backfill did not terminate')
}
function initialise(db) {
  for (const entry of ledger.slice(0, 37)) db.exec(read('drizzle/' + entry.tag + '.sql'))
  db.exec('BEGIN')
  const put = db.prepare('INSERT INTO research_projects VALUES(?,?,?,?,?,?)')
  const note = db.prepare('INSERT INTO entries(user_id,id,title,content,updated_at) VALUES(?,?,?,?,?)')
  for (const owner of owners) {
    note.run(owner, source.id, '合成笔记', '段落与证据 ' + owner, stamp)
    for (let i = 0; i < projectsPerOwner; i++) {
      const p = fixture(owner, i)
      put.run(p.id, owner, JSON.stringify(p), p.status, p.revision, stamp)
    }
  }
  db.exec('COMMIT')
  const original = digest(db, 'research_projects')
  for (const entry of ledger.slice(37)) db.exec(read('drizzle/' + entry.tag + '.sql'))
  return original
}

async function verifyScope(db, expectedTitle) {
  const scoped = instrument(db)
  const list = await projectDirectory(scoped, owners[0], '', 0)
  assert.equal(list.projects.length, projectsPerOwner)
  assert.equal(list.next, null)
  assert.ok(list.projects.every(p => p.role === 'owner' && p.id.startsWith(owners[0] + '-')))
  assert.equal(list.projects.find(p => p.id === 'owner-a-000').title, expectedTitle)
  const directoryRead = scoped.totals.read
  assert.ok(directoryRead < 50000)
  const reports = await countReports(scoped, owners[0])
  assert.equal(reports.count, projectsPerOwner * reportsPerProject)
  assert.equal((await projectDirectory(scoped, 'unrelated', '', 0)).projects.length, 0)
  assert.equal(await readProject(scoped, owners[1], 'owner-a-000', 'detail'), null)
  assert.equal(await archivedReport(scoped, owners[1], 'report-owner-a-000-0'), null)
  const expected = fixture(owners[0], 0).workbench.reports[0]
  const result = await archivedReport(scoped, owners[0], expected.id)
  assert.deepEqual(result.archive, expected)
  return directoryRead
}

async function exercise(db) {
  const original = initialise(db)
  const { count, bytes } = db.prepare(
    'SELECT count(*) AS count, sum(length(CAST(payload AS BLOB))) AS bytes FROM research_projects',
  ).get()
  assert.equal(count, owners.length * projectsPerOwner)
  const id = 'owner-a-000'
  const owner = owners[0]
  const firstTitle = '对读 ' + id
  const directoryRead = await verifyScope(db, firstTitle)
  const small = instrument(db)
  // Last project is outside the first ten rows of a partial backfill.
  const late = await readProject(small, owners[1], 'owner-b-049', 'detail')
  assert.equal(late.reports.length, reportsPerProject)
  assert.ok(late.reports.every(row => !Object.hasOwn(row.report, 'sections')))
  const oldFilled = fill(db, 'backfill-research-index.sql')
  const newFilled = fill(db, 'backfill-research-directory.sql')
  assert.ok(oldFilled > 0 && newFilled > 0)
  assert.equal(fill(db, 'backfill-research-index.sql'), 0)
  assert.equal(fill(db, 'backfill-research-directory.sql'), 0)
  assert.equal(digest(db, 'research_projects'), original)
  const indexedRead = await verifyScope(db, firstTitle)
  assert.equal(indexedRead, directoryRead)

  const raw = () => db.prepare('SELECT payload FROM research_projects WHERE id=?').get(id)
  const full = raw()
  const originalReport = JSON.parse(full.payload).workbench.reports
  const reportRows = digest(db, 'research_project_reports')
  const serialized = value => Buffer.byteLength(JSON.stringify(value))
  const fullRead = serialized(full)
  const reader = instrument(db)
  const detail = await readProject(reader, owner, id, 'detail')
  assert.equal(detail.reportCount, reportsPerProject)
  assert.equal(detail.reports.length, reportsPerProject)
  assert.equal(detail.project.workbench.reports.length, 0)
  assert.ok(reader.totals.read * 10 < fullRead)

  const input = instrument(db)
  const before = (await readProject(input, owner, id)).project
  assert.ok(!before.workbench)
  const title = '合成资料 · 新修订'
  const updated = { ...before, revision: before.revision + 1, title }
  const changedAt = '2026-01-02T00:00:00.000Z'
  const output = instrument(db)
  assert.ok(await writeProject(output, owner, before, updated, changedAt))
  const fullWrite = serialized([raw().payload, updated.status, updated.revision, changedAt, id,
    before.revision, owner, owner, owner, owner, owner])
  assert.ok(input.totals.read * 10 < fullRead)
  assert.ok(output.totals.bound * 10 < fullWrite)
  assert.equal(await writeProject(small, owner, before, updated, changedAt), false)
  const editor = instrument(db)
  const plan = (await readProject(editor, owner, id, 'edit')).project
  const next = { ...plan, revision: plan.revision + 1, workbench: { ...plan.workbench, plan: '逐段校勘' } }
  const save = instrument(db)
  assert.equal(await writeProject(save, owners[1], plan, next, changedAt), false)
  assert.ok(await writeProject(save, owner, plan, next, changedAt))
  assert.ok(editor.totals.read * 10 < fullRead && save.totals.bound * 10 < fullWrite)
  const stored = JSON.parse(raw().payload)
  assert.equal(stored.workbench.plan, '逐段校勘')
  assert.deepEqual(stored.workbench.reports, originalReport)
  assert.equal(digest(db, 'research_project_reports'), reportRows)
  await verifyScope(db, title)
  return { title, metrics: { projects: count, reports: count * reportsPerProject, payloadBytes: bytes,
    directoryResultBytes: indexedRead, legacyFullReadBytes: fullRead, detailReadBytes: reader.totals.read,
    metadataReadBytes: input.totals.read, editReadBytes: editor.totals.read,
    legacyFullBindBytes: fullWrite, metadataBindBytes: output.totals.bound, planBindBytes: save.totals.bound } }
}

const dir = mkdtempSync(join(tmpdir(), 'study-synthetic-backup-'))
const file = name => join(dir, name + '.sqlite')
const db = new DatabaseSync(file('source'), { enableForeignKeyConstraints: true })
try {
  const { title, metrics } = await exercise(db)
  const expected = snapshot(db)
  await backup(db, file('backup'), { rate: 512 })
  // Mutate only this disposable source after the backup. The restore must
  // independently recover both owners and every archive from the old image.
  db.prepare('DELETE FROM research_projects WHERE owner_id=?').run(owners[0])
  assert.equal((await countReports(instrument(db), owners[0])).count, 0)
  const image = new DatabaseSync(file('backup'), { readOnly: true })
  try {
    await backup(image, file('restored'), { rate: 512 })
  } finally {
    image.close()
  }
  const restored = new DatabaseSync(file('restored'), { enableForeignKeyConstraints: true })
  try {
    assert.deepEqual(snapshot(restored), expected)
    await verifyScope(restored, title)
  } finally {
    restored.close()
  }
  console.log('RESEARCH_STRESS ' + JSON.stringify({ ...metrics, restoredTables: tables.length }))
  console.log('PASS: bounded backfill, scoped large archives, stale and foreign writes, independent SQLite backup and restore.')
} finally {
  db.close()
  rmSync(dir, { recursive: true, force: true })
}
