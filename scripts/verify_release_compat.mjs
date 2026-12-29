// Release boundary SQL drill. No deployed bindings, Git history, migration runner or files are written.
// Run from the repository root with Node >=22.13. Worker/R2 recovery is tested separately.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { DatabaseSync } from 'node:sqlite'
import vm from 'node:vm'

const read = name => readFileSync(name, 'utf8')
const ledger = JSON.parse(read('drizzle/meta/_journal.json')).entries
assert.deepEqual(ledger.slice(35,39).map(e => e.tag), [
  '0035_study_chief', '0036_study_review_sources', '0037_research_index', '0038_research_incremental',
])
const steps = ledger.slice(0,39).map(({idx, tag}, i) => {
  assert.equal(idx, i)
  return read('drizzle/' + tag + '.sql').split('--> statement-breakpoint').map(s => s.trim()).filter(Boolean)
})
const open = () => new DatabaseSync(':memory:', {enableForeignKeyConstraints: true})
const all = (db, sql, ...args) => db.prepare(sql).all(...args)
const run = (db, sql, ...args) => db.prepare(sql).run(...args).changes
const one = (db, sql, ...args) => db.prepare(sql).get(...args)
const exists = (db, name) => !!one(db, 'SELECT name FROM sqlite_schema WHERE name=?', name)
const integrity = db => {
  assert.equal(one(db, 'PRAGMA foreign_keys').foreign_keys, 1)
  assert.deepEqual(all(db, 'PRAGMA foreign_key_check'), [])
  assert.equal(one(db, 'PRAGMA integrity_check').integrity_check, 'ok')
}

// A logical backup of the synthetic DB, independent of all handles. Restore table data
// before triggers to avoid generating new events, revisions or duplicate projections.
function backup(db) {
  const schema = all(db, "SELECT name,type,sql FROM sqlite_schema WHERE sql IS NOT NULL AND name NOT LIKE 'sqlite_%' ORDER BY name")
  const tables = schema.filter(s => s.type === 'table').map(({name,sql}) => {
    assert.match(name,/^[a-zA-Z0-9_]+$/)
    return {name,sql,rows:all(db, 'SELECT * FROM "' + name + '" ORDER BY rowid')}
  })
  return {tables, rest:schema.filter(s => s.type !== 'table').map(s => s.sql)}
}
function restore(copy) {
  const db = open()
  try {
    db.exec('BEGIN; PRAGMA defer_foreign_keys=ON')
    for(const {sql} of copy.tables) db.exec(sql)
    for(const {name,rows} of copy.tables) {
      for (const row of rows) {
        const values = Object.values(row)
        run(db, 'INSERT INTO "' + name + '" VALUES (' + values.map(() => '?').join(',') + ')', ...values)
      }
    }
    for(const sql of copy.rest) db.exec(sql)
    db.exec('COMMIT')
    integrity(db)
    assert.deepEqual(backup(db),copy)
    return db
  } catch (error) {
    db.close()
    throw error
  }
}
function apply(db, index, interrupt = false) {
  db.exec('BEGIN')
  try {
    const batch = steps[index]
    for (const [i, sql] of batch.entries()) {
      db.exec(sql)
      // Stop after ALTER (0036), trigger/view installation (0037) or retirement
      // of the original update trigger (0038), before the final statement.
      if (interrupt && i === batch.length - 2) throw new Error('simulated stop ' + index)
    }
    db.exec('COMMIT')
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}

// The queue first shipped at 2ebbbd6 (#136) and is unchanged in 88e0353 (#137).
// Bundle the real implementation in memory. No Cloudflare binding is provided.
const require = createRequire(import.meta.url)
const { buildSync } = require(createRequire(require.resolve('wrangler')).resolve('esbuild'))
const { text } = buildSync({
  entryPoints:['lib/study-planning/review-queue.ts'], platform:'node', format:'cjs',
  bundle:true, write:false, external:['cloudflare:workers'],
}).outputFiles[0]
const entry = {exports:{}}
vm.runInNewContext(text, {
  module:entry, exports:entry.exports, crypto, TextEncoder,
  require(name) {
    assert.equal(name,'cloudflare:workers')
    return {env:{}}
  },
})
const {reviewQueue,candidateId} = entry.exports
function binding(db) {
  return {
    prepare(sql) {
      const query = db.prepare(sql)
      function bind(...args) {
        const params = /\?1\b/.test(sql) ? [Object.fromEntries(args.map((v,i) => ['?' + (i+1),v]))] : args
        return { all: async () => ({results:query.all(...params)}) }
      }
      return {...bind(), bind}
    },
  }
}

const owner = 'test-owner', other = 'test-other', day = '2026-02-04'
const stamp = '2026-02-04T09:00:00.000Z'
const note = 'shared-note-id'
const task = await candidateId('note-review', note)
// #135 (8fef43e) app/api/study-plans/route.ts. Retain the exact named-column
// statements, including the old compare-and-set and opaque task key.
const oldList = 'SELECT task_id AS id,due,version,updated_at AS at FROM study_review_reschedules WHERE user_id=? AND day<=? ORDER BY updated_at DESC LIMIT 2001'
const oldInsert = 'INSERT INTO study_review_reschedules(user_id,task_id,day,due,version,updated_at) VALUES(?,?,?,?,?,?) ON CONFLICT(user_id,task_id) DO NOTHING'
const oldUpdate = 'UPDATE study_review_reschedules SET day=?,due=?,version=?,updated_at=? WHERE user_id=? AND task_id=? AND version=?'
const mappedInsert = 'INSERT INTO study_review_reschedules(user_id,task_id,day,due,version,updated_at,source_id) VALUES(?,?,?,?,?,?,?) ON CONFLICT(user_id,task_id) DO NOTHING'
const mappedUpdate = 'UPDATE study_review_reschedules SET day=?,due=?,version=?,updated_at=?,source_id=? WHERE user_id=? AND task_id=? AND version=?'
async function schedule(db, user, due, version, mapping) {
  const old = all(db, oldList, user, day)
  assert.equal(old.length, 1)
  assert.deepEqual({...old[0]}, {id:task,due,version,at:stamp})
  const queue = await reviewQueue(binding(db),user,day)
  assert.equal(queue.indexed,mapping !== undefined)
  assert.equal(queue.items.length,1)
  const item = queue.items[0]
  assert.deepEqual([item.title,item.sourceId,item.id,item.due,item.rescheduleVersion],[user,note,task,due,version])
  if(queue.indexed) {
    const row = one(db,'SELECT source_id FROM study_review_reschedules WHERE user_id=? AND task_id=?',user,task)
    assert.equal(row.source_id,mapping)
  }
}

// #135 lib/research-projects/visibility.ts and app/api/research-projects/route.ts.
// Keep the historical membership test even if the current implementation changes.
const scope = `p.owner_id=? OR (p.status='active'
 AND EXISTS(SELECT 1 FROM json_each(p.payload,'$.members') m WHERE json_extract(m.value,'$.userId')=? AND json_extract(m.value,'$.state') IN ('active','pending'))
 AND EXISTS(SELECT 1 FROM research_memberships WHERE user_id=p.owner_id AND state='active' AND role IN ('member','moderator'))
 AND EXISTS(SELECT 1 FROM research_memberships WHERE user_id=? AND state='active' AND role IN ('member','moderator'))
 AND NOT EXISTS(SELECT 1 FROM research_blocks WHERE (blocker_id=p.owner_id AND blocked_id=?) OR (blocker_id=? AND blocked_id=p.owner_id)))`
const actorArgs = actor => [actor,actor,actor,actor,actor]
const create = 'INSERT INTO research_projects(id,owner_id,payload,status,revision,updated_at) SELECT ?,?,?,?,?,? WHERE (SELECT count(*) FROM research_projects WHERE owner_id=?)<50'
const get = 'SELECT p.payload,p.updated_at AS updatedAt FROM research_projects p WHERE p.id=? AND (' + scope + ')'
const update = 'UPDATE research_projects AS p SET payload=?,status=?,revision=?,updated_at=? WHERE p.id=? AND p.revision=? AND (' + scope + ')'
const projectId = n => '00000000-0000-4000-8000-' + String(n).padStart(12,'0')
function project(n, revision) {
  const id = projectId(n)
  const source = {kind:'note',id:'note-' + revision}
  const title = '校读𠮷 ' + revision
  const workbench = {
    materials:[source], review:[], draft:{}, hypotheses:[{
      id:'claim', confirmed:true, evidence:[{id:'e-'+revision,side:'support',source,version:'v'+revision}],
    }],
    reports:[{id:'report-'+revision, at:stamp, report:{title,sections:[{heading:'原件',paragraphs:['雪\n雪']}]},
      links:[], manifest:{sources:[{source,version:'v'+revision}]}}],
  }
  return {id,ownerId:owner,title,question:'不同版本？',description:'保持原文',status:'active',
    revision,members:[],milestones:[],links:[],workbench}
}
function legacyWrite(db,n,revision,actor = owner) {
  const p=project(n,revision)
  return run(db,update,JSON.stringify(p),p.status,p.revision,stamp,p.id,revision-1,...actorArgs(actor))
}
const originals = db => all(db,'SELECT id,owner_id,payload,status,revision,updated_at FROM research_projects ORDER BY id')
function verifyProject(db,n,revision,level) {
  const p = project(n,revision)
  const row = one(db,get,p.id,...actorArgs(owner))
  assert.equal(row.updatedAt,stamp)
  assert.equal(row.payload,JSON.stringify(p))
  assert.equal(one(db,get,p.id,...actorArgs(other)),undefined)
  if(level < 37) return
  for(const [table,column,value] of [
    ['research_index_state','revision',revision],
    ['research_project_reports','report_id','report-'+revision],
    ['research_project_catalog','report_id','report-'+revision],
    ['research_project_dependencies','source_id','note-'+revision],
    ['research_project_sources','source_id','note-'+revision],
    ['research_project_evidence','evidence_id','e-'+revision],
  ]) {
    const rows=all(db,'SELECT owner_id,' + column + ' AS value FROM ' + table + ' WHERE project_id=?',p.id)
    assert.deepEqual(rows.map(r=>[r.owner_id,r.value]),[[owner,value]],table)
  }
  if(level === 38) {
    const d = one(db,'SELECT * FROM research_project_directory WHERE project_id=?',p.id)
    assert.deepEqual([d.owner_id,d.revision,d.title,d.question],[owner,revision,p.title,p.question])
  }
}

const live = open()
try {
  for(let i=0;i<=35;i++) apply(live,i)
  for(const user of [owner,other]) {
    run(live,"INSERT INTO entries(user_id,id,title,content,status,updated_at,review_on) VALUES(?,?,?,?,'在读',?,?)",user,note,user,'合成笔记',stamp,day)
    assert.equal(run(live,oldInsert,user,task,day,'2026-02-05','v1',stamp),1)
    await schedule(live,user,'2026-02-05','v1',undefined)
  }
  // Eleven projects leave one outside the first bounded backfill in each release.
  for(let i=1;i<=11;i++) {
    const p=project(i,1)
    assert.equal(run(live,create,p.id,owner,JSON.stringify(p),p.status,p.revision,stamp,owner),1)
  }
  verifyProject(live,1,1,35)
  const initial=backup(live)
  const seed=originals(live)
  // An executor stopped outside a transaction can leave the column without its
  // index. Detect that shape and discard the damaged copy. Never replay ALTER
  // or attempt to reconcile a migration ledger from an observed column.
  const partial = restore(initial)
  try {
    partial.exec(steps[36][0])
    assert.ok(!exists(partial,'study_review_reschedules_source_idx'))
    await schedule(partial,owner,'2026-02-05','v1',null)
    assert.equal(run(partial,oldUpdate,day,day,'partial',stamp,owner,task,'v1'),1)
    await schedule(partial,owner,day,'partial',null)
    await schedule(partial,other,'2026-02-05','v1',null)
    assert.deepEqual(originals(partial),seed)
  } finally {partial.close()}
  assert.deepEqual(backup(live),initial)
  for(const level of [36,37,38]) {
    const before=backup(live)
    const rows=originals(live)
    assert.throws(()=>apply(live,level,true),new RegExp('simulated stop '+level))
    assert.deepEqual(backup(live),before)
    apply(live,level)
    assert.deepEqual(originals(live),rows)
    integrity(live)
    if(level===36) {
      assert.ok(exists(live,'study_review_reschedules_source_idx'))
      await schedule(live,owner,'2026-02-05','v1',null)
      assert.equal(run(live,mappedUpdate,day,'2026-02-06','v2',stamp,note,owner,task,'v1'),1)
      await schedule(live,owner,'2026-02-06','v2',note)
      assert.equal(run(live,oldUpdate,day,day,'stale',stamp,owner,task,'v1'),0)
      assert.equal(run(live,oldUpdate,day,'2026-02-07','v3',stamp,owner,task,'v2'),1)
      await schedule(live,owner,'2026-02-07','v3',note)
      // #137 did not change the #136 migration ledger. Re-open the same schema.
      const unchanged=backup(live)
      const same=restore(unchanged)
      try {
        await schedule(same,owner,'2026-02-07','v3',note)
        assert.deepEqual(originals(same),seed)
        verifyProject(same,1,1,36)
        assert.deepEqual(backup(same),unchanged)
      } finally {same.close()}
    } else {
      const table=level===37?'research_index_state':'research_project_directory'
      assert.equal(one(live,'SELECT count(*) n FROM '+table).n,10)
      assert.equal(one(live,'SELECT count(*) n FROM research_project_catalog').n,11)
      assert.equal(exists(live,'research_index_update'),level===37)
      assert.equal(legacyWrite(live,1,level-35,other),0)
      assert.equal(legacyWrite(live,1,level-35),1)
      assert.equal(legacyWrite(live,1,level-35),0)
      verifyProject(live,1,level-35,level)
      const fill=read(level===37?'scripts/backfill-research-index.sql':'scripts/backfill-research-directory.sql')
      assert.equal(run(live,fill),1)
      assert.equal(run(live,fill),0)
      verifyProject(live,11,1,level)
      await schedule(live,owner,'2026-02-07','v3',note)
    }
    await schedule(live,other,'2026-02-05','v1',null)
  }

  const upgraded=backup(live)
  const restored=restore(upgraded)
  try {
    // Simulate falling back to historical SQL on the post-upgrade copy only.
    assert.equal(legacyWrite(restored,1,4),1)
    verifyProject(restored,1,4,38)
    assert.equal(run(restored,oldUpdate,day,day,'v4',stamp,owner,task,'v3'),1)
    await schedule(restored,owner,day,'v4',note)
    for(const [user,sql,extra] of [['test-legacy',oldInsert,[]],['test-mapped',mappedInsert,[note]]]) {
      run(restored,"INSERT INTO entries(user_id,id,title,content,status,updated_at,review_on) VALUES(?,?,?,?,'在读',?,?)",user,note,user,'合成笔记',stamp,day)
      assert.equal(run(restored,sql,user,task,day,day,'new',stamp,...extra),1)
      await schedule(restored,user,day,'new',extra[0]??null)
    }
    integrity(restored)
  } finally {restored.close()}
  const recovered=restore(initial)
  try {
    assert.deepEqual(originals(recovered),seed)
    verifyProject(recovered,1,1,35)
    await schedule(recovered,owner,'2026-02-05','v1',undefined)
    assert.ok(!exists(recovered,'research_index_state'))
    assert.ok(!exists(recovered,'research_project_directory'))
  } finally {recovered.close()}
  assert.deepEqual(backup(live),upgraded)
  console.log('PASS: in-memory SQLite, #135 (0035) -> #136/#137 (0036) -> 0037 -> 0038. Historical SQL, current queue, three interrupted transactions, partial 0036, two independent recovery points. No historical Worker or remote database exercised.')
} finally {live.close()}
