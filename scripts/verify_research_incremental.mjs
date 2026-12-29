// Synthetic, transient SQLite only. Run the application's actual SQL, including
// pre-0037, mixed and fully indexed databases, with D1's FK behavior.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { projectDirectory } from '../lib/research-projects/directory.ts'
import { readProject, writeProject } from '../lib/research-projects/project-store.ts'
import { archivedReport } from '../lib/research-projects/report-store.ts'
import { addMilestone, linkPrivateNote, setMilestone } from '../lib/research-projects/core.mjs'

const db = new DatabaseSync(':memory:', { enableForeignKeyConstraints: true })
const read = (f) => readFileSync(f, 'utf8')
const ledger = JSON.parse(read('drizzle/meta/_journal.json')).entries
assert.equal(ledger[38].tag, '0038_research_incremental')
const sql = (i) => read('drizzle/' + ledger[i].tag + '.sql')
const backfill = read('scripts/backfill-research-directory.sql').trim()
assert.ok(sql(38).trim().endsWith(backfill))
const stamp = '2026-04-01T00:00:00Z'
const plan = new Set()
const traffic = []
const local = {
  prepare(query) {
    const statement = db.prepare(query)
    return {
      bind(...values) {
        for (const row of db.prepare('EXPLAIN QUERY PLAN ' + query).all(...values)) plan.add(row.detail)
        const record = (item) => {
          traffic.push(JSON.stringify(item))
          return item
        }
        return {
          first: async () => record(statement.get(...values) ?? null),
          all: async () => ({ results: record(statement.all(...values)) }),
          run: async () => {
            record(values)
            return { meta: statement.run(...values) }
          },
        }
      },
    }
  },
}
const pointer = { kind: 'note', id: 'note-a' }
const archives = [
  { id: 'a1', at: stamp, report: { title: '版本一', sections: ['ARCHIVE_ORIGINAL' + '雪𠮷'.repeat(18000)] },
    links: [], manifest: { schema: 1, sources: [{ source: pointer, version: '1' }] } },
  { id: 'a0', at: '2025-01-02', report: { title: '历史归档', sections: ['旧档 "文",[] 🤝'] }, legacyKey: true },
]
const fixture = {
  id: 'a', ownerId: 'owner', title: '课题 Snow', question: 'PRIVATE_QUESTION', description: 'PRIVATE_DESCRIPTION',
  revision: 1, status: 'active', legacy: { extra: 'preserved' }, createdWith: { key: 'init', payload: 'created' },
  members: [{ key: 'MEMBERSHIP_CANARY', userId: 'member', state: 'active' }, { userId: 'invitee', state: 'pending' }],
  milestones: [], links: [],
  workbench: {
    theme: '测试', plan: '旧计划', review: [{ source: pointer, version: '1' }], draft: { conclusion: 'PRIVATE_DRAFT' },
    reports: archives, extension: { extra: true },
    hypotheses: [{ id: 'h', confirmed: true, evidence: [{ id: 'e', source: pointer, side: 'counter' }] }],
  },
}
const insert = (p) => db.prepare('INSERT INTO research_projects VALUES(?,?,?,?,?,?)')
  .run(p.id, p.ownerId, JSON.stringify(p), p.status, p.revision, stamp)
const raw = () => db.prepare("SELECT payload FROM research_projects WHERE id='a'").get().payload
const original = () => JSON.parse(raw())
const oldWrite = (next) => db.prepare('UPDATE research_projects SET payload=?,owner_id=?,revision=?,status=? WHERE id=?')
  .run(JSON.stringify(next), next.ownerId, next.revision, next.status, next.id)
const load = async (mode = 'metadata', owner = 'owner') => (await readProject(local, owner, 'a', mode)).project
const list = async (actor, search = '') => (await projectDirectory(local, actor, search, 0)).projects
const save = (p, changes, actor = 'owner') => writeProject(local, actor, p, { ...p, ...changes, revision: p.revision + 1 }, stamp)
async function checkReads() {
  const rows = await list('owner', 'SNOW')
  assert.equal(rows.length, 1)
  assert.equal(rows[0].question, fixture.question)
  assert.equal((await list('member'))[0].role, 'collaborator')
  assert.equal((await list('invitee'))[0].role, 'invited')
  assert.deepEqual(await list('other'), [])
  assert.doesNotMatch(JSON.stringify(await list('member')), /PRIVATE_|createdWith|workbench|members/)
  assert.equal((await load()).workbench, undefined)
  assert.equal((await load('detail', 'member')).workbench, undefined)
  const detail = await readProject(local, 'owner', 'a', 'detail')
  assert.deepEqual(detail.reports.map((r) => [r.id, r.report.title, r.sources]), [['a1', '版本一', 1], ['a0', '历史归档', null]])
  assert.equal(detail.reportCount, 2)
  assert.deepEqual(detail.project.workbench.reports, [])
}

try {
  for (let i = 0; i < 37; i++) db.exec(sql(i))
  for (const id of ['owner', 'member', 'invitee', 'other'])
    db.prepare("INSERT INTO research_memberships(user_id,id,change_id,created_at,updated_at) VALUES(?,?,?,?,?)")
      .run(id, id + '-code', 'change', stamp, stamp)
  db.prepare("INSERT INTO entries(user_id,id,title,content,updated_at) VALUES('member','member-note','题','文',?)").run(stamp)
  insert(fixture)
  for (let i = 0; i < 12; i++)
    insert({ id: 'x' + i, ownerId: 'outsider', title: '保留', revision: 1, status: 'active' })
  await checkReads()
  // New Worker on a pre-index database, without ever sending the old reports.
  const old = await load('edit')
  assert.ok(await save(old, { workbench: { ...old.workbench, plan: '新计划' } }))
  assert.deepEqual(original().workbench.reports, archives)
  db.exec(sql(37))
  await checkReads()
  const before = raw()
  db.exec('BEGIN')
  db.exec(sql(38))
  db.exec('ROLLBACK')
  assert.equal(raw(), before)
  assert.ok(db.prepare("SELECT 1 FROM sqlite_master WHERE name='research_index_update'").get())
  await checkReads()
  for (const statement of sql(38).split('--> statement-breakpoint')) db.exec(statement)
  assert.equal(raw(), before)
  assert.equal(db.prepare('SELECT count(*) AS n FROM research_project_directory').get().n, 10)
  assert.equal((await list('outsider')).length, 12)
  await checkReads()
  assert.ok([...plan].some((s) => s.includes('research_projects_shared')))
  assert.ok([...plan].some((s) => s.includes('research_projects_owner_idx')))
  assert.equal(db.prepare(backfill).run().changes, 3)
  assert.equal(db.prepare(backfill).run().changes, 0)
  db.exec(sql(38))
  db.exec("UPDATE research_project_directory SET owner_id='other',title='stale' WHERE project_id='a'")
  await checkReads()
  db.exec("UPDATE research_project_directory SET owner_id='owner',revision=99 WHERE project_id='a'")
  db.exec("UPDATE research_index_state SET revision=99 WHERE project_id='a'")
  db.exec("UPDATE research_project_reports SET title='stale' WHERE project_id='a'")
  await checkReads()
  oldWrite(original())
  await checkReads()
  assert.equal(db.prepare("SELECT title FROM research_project_reports WHERE project_id='a' AND ordinal=0").get().title, '版本一')
  assert.doesNotMatch(JSON.stringify(db.prepare('SELECT * FROM research_project_directory').all()), /MEMBERSHIP_CANARY|PRIVATE_DRAFT|PRIVATE_DESCRIPTION|member-note/)

  // Verify physical child rows touched rather than merely asserting final values.
  const sections = ['reports', 'dependencies', 'sources', 'evidence']
  db.exec('CREATE TEMP TABLE touched(section TEXT)')
  for (const section of sections)
    for (const action of ['INSERT', 'DELETE', 'UPDATE'])
      db.exec(`CREATE TEMP TRIGGER watch_${section}_${action} AFTER ${action} ON research_project_${section}
        BEGIN INSERT INTO touched VALUES('${section}'); END;`)
  function checkTouched(...expected) {
    assert.deepEqual(db.prepare('SELECT DISTINCT section FROM touched ORDER BY section').all().map((r) => r.section), expected)
    db.exec('DELETE FROM touched')
  }
  const first = await load()
  const creation = first.createdWith
  const receipt = { key: 'sample', payload: 'sample-data' }
  assert.ok(await save(first, { title: '新版 Snow', lastWrite: receipt }))
  assert.equal(await save(first, { title: '旧版覆盖' }), false)
  assert.deepEqual(original().lastWrite, receipt)
  assert.deepEqual(original().createdWith, creation)
  assert.deepEqual((await list('owner'))[0].title, '新版 Snow')
  assert.equal((await list('owner', '课题')).length, 0)
  const second = await load()
  const next = addMilestone(second, 'owner', second.revision, { id: 'ms', title: '核对' })
  delete next.lastWrite
  assert.ok(await writeProject(local, 'owner', second, next, stamp))
  assert.equal('lastWrite' in original(), false)
  const third = await load()
  assert.ok(await writeProject(local, 'owner', third, setMilestone(third, 'owner', third.revision, 'ms', true), stamp))
  assert.equal(original().milestones[0].done, true)
  const edit = await load('edit')
  assert.ok(await save(edit, { workbench: { ...edit.workbench, plan: '核对第二本', draft: { conclusion: '新的结论' } } }))
  assert.deepEqual(original().legacy, fixture.legacy)
  assert.deepEqual(original().workbench.extension, fixture.workbench.extension)
  assert.deepEqual(original().workbench.reports, archives)
  checkTouched()

  const beforeInvite = await load()
  const invitation = { userId: 'other', key: 'new-key', state: 'pending' }
  const sendInvite = () => save(beforeInvite, { members: [...beforeInvite.members, invitation] })
  db.exec("UPDATE research_memberships SET mute_until='9999-12-31' WHERE user_id='owner'")
  assert.equal(await sendInvite(), false)
  db.exec("UPDATE research_memberships SET mute_until=NULL WHERE user_id='owner'")
  db.exec("UPDATE research_memberships SET state='suspended' WHERE user_id='other'")
  assert.equal(await sendInvite(), false)
  db.exec("UPDATE research_memberships SET state='active' WHERE user_id='other'")
  const member = await load('metadata', 'member')
  const linked = linkPrivateNote(member, 'member', member.revision, { id: 'member-note', ownerId: 'member', folder: 'active' })
  assert.equal(await save(member, { title: '越权改名' }, 'member'), false)
  const saveLink = () => writeProject(local, 'member', member, linked, stamp)
  for (const pair of [['owner', 'member'], ['member', 'owner']]) {
    db.prepare("INSERT INTO research_blocks VALUES('test',?,?,'','today')").run(...pair)
    assert.deepEqual(await list('member'), [])
    assert.equal(await readProject(local, 'member', 'a'), null)
    assert.equal(await saveLink(), false)
    db.exec("DELETE FROM research_blocks WHERE id='test'")
  }
  for (const actor of ['owner', 'member']) {
    db.prepare("UPDATE research_memberships SET state='suspended' WHERE user_id=?").run(actor)
    assert.deepEqual(await list('member'), [])
    assert.equal(await saveLink(), false)
    db.prepare("UPDATE research_memberships SET state='active' WHERE user_id=?").run(actor)
  }
  const approved = original()
  for (const state of ['revoked', 'pending']) {
    oldWrite({ ...approved, members: [{ ...approved.members[0], state }] })
    assert.equal(await saveLink(), false)
    assert.equal((await list('member'))[0]?.role, state === 'pending' ? 'invited' : undefined)
  }
  oldWrite({ ...approved, members: [{ ...approved.members[0], key: 'replacement' }] })
  assert.equal(await saveLink(), false)
  oldWrite(approved)
  db.exec("UPDATE entries SET folder='archived' WHERE user_id='member'")
  assert.equal(await saveLink(), false)
  db.exec("UPDATE entries SET folder='active' WHERE user_id='member'")
  assert.ok(await saveLink())
  assert.deepEqual(original().links, linked.links)
  assert.equal(await saveLink(), false)
  checkTouched()

  const evidence = await load('edit')
  const hypotheses = [{ ...evidence.workbench.hypotheses[0], confirmed: false }]
  assert.ok(await save(evidence, { workbench: { ...evidence.workbench, hypotheses } }))
  checkTouched('evidence')
  assert.equal(db.prepare("SELECT confirmed FROM research_project_evidence WHERE project_id='a'").get().confirmed, 0)
  const review = await load('edit')
  const sourceEdit = () => save(review, { workbench: { ...review.workbench, materials: [pointer] } })
  db.exec(`CREATE TEMP TRIGGER interrupt BEFORE INSERT ON research_project_sources
    WHEN NEW.project_id='a' BEGIN SELECT RAISE(ABORT,'interrupted'); END;`)
  const rollback = raw()
  await assert.rejects(sourceEdit(), /interrupted/)
  assert.equal(raw(), rollback)
  checkTouched()
  db.exec('DROP TRIGGER interrupt')
  assert.ok(await sourceEdit())
  checkTouched('sources')
  assert.deepEqual(original().workbench.reports, archives)
  // A pre-0038 writer replaces the document. Its source, report and evidence
  // changes must also be isolated by section even if its revision is unchanged.
  const edited = original()
  oldWrite({ ...edited, workbench: { ...edited.workbench, review: [] } })
  checkTouched('sources')
  const append = await load('edit')
  const archive = { id: 'new', at: stamp, report: { title: '新档', sections: ['新增'] }, links: [] }
  assert.ok(await save(append, { workbench: { ...append.workbench, reports: [archive] } }))
  assert.deepEqual(original().workbench.reports, [archive, ...archives])
  checkTouched('dependencies', 'reports')
  assert.deepEqual((await readProject(local, 'owner', 'a', 'detail')).reports.map((r) => r.id), ['new', 'a1', 'a0'])
  assert.doesNotMatch(traffic.join(''), /ARCHIVE_ORIGINAL/)
  assert.ok(traffic.every((s) => Buffer.byteLength(s) < 4096))
  assert.deepEqual((await archivedReport(local, 'owner', 'a1', 'a')).archive, archives[0])
  assert.equal(await archivedReport(local, 'member', 'a1', 'a'), null)

  const cap = await load('edit')
  const snapshot = raw()
  assert.equal(await save(cap, { workbench: { ...cap.workbench, plan: '界'.repeat(250000) } }), false)
  assert.equal(raw(), snapshot)
  checkTouched()
  const moved = { ...original(), ownerId: 'other', members: [] }
  oldWrite(moved)
  assert.equal(await save(cap, { workbench: { ...cap.workbench, plan: '越权写入' } }), false)
  assert.deepEqual(await list('owner'), [])
  assert.deepEqual(await list('member'), [])
  assert.equal(await archivedReport(local, 'owner', 'a1'), null)
  assert.deepEqual((await archivedReport(local, 'other', 'a1')).archive, archives[0])
  for (const suffix of [...sections, 'directory'])
    assert.equal(db.prepare(`SELECT count(*) AS n FROM research_project_${suffix}
      WHERE project_id='a' AND owner_id<>'other'`).get().n, 0)
  db.exec("UPDATE research_projects SET status='deleted' WHERE id='a'")
  assert.deepEqual(await list('other'), [])
  assert.equal(db.prepare("SELECT count(*) AS n FROM research_project_directory WHERE project_id='a'").get().n, 0)
  db.exec('DELETE FROM research_projects')
  for (const suffix of [...sections, 'directory'])
    assert.equal(db.prepare('SELECT count(*) AS n FROM research_project_' + suffix).get().n, 0)
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), [])
  assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check, 'ok')
  const broken = { prepare() { throw new Error('I/O failure') } }
  await assert.rejects(projectDirectory(broken, 'owner', '', 0), /I\/O failure/)
  await assert.rejects(readProject(broken, 'owner', 'a', 'detail'), /I\/O failure/)
  console.log('PASS: lightweight project SQL across three schema generations, partial and stale indexes, mixed writers, revoked access, receipts, byte limit, atomic section changes and cascade cleanup.')
} finally {
  db.close()
}
