// Rehearse a code rollback without down-migrating or dropping any data.
// For a cross-version drill, pass a trusted, already built baseline server directory.
// All bindings are local to a newly allocated temporary directory. No deployment files are read.
import { createRequire } from 'node:module'
import { cpSync, readFileSync, readdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
const require = createRequire(import.meta.url)
const { Miniflare } = require(createRequire(require.resolve('wrangler')).resolve('miniflare'))
const current = resolve('dist/server')
const previous = process.argv[2] ? resolve(process.argv[2]) : current
// Historical builds #136 and #137 shipped with 0036. The default and #135
// start at 0035. Only transition forward, never reapply the ALTER TABLE.
const before = process.argv[3] ?? '0035'
assert.ok(['0035', '0036'].includes(before) && process.argv.length <= 4, 'Expected baseline 0035 or 0036')
const firstPending = Number(before) + 1
const dir = mkdtempSync(join(tmpdir(), 'hezhi-roll-'))
let active = join(dir, 'live')
const migrations = readdirSync('drizzle')
  .filter((f) => f.endsWith('.sql'))
  .sort()
const hash = (s) => createHash('sha256').update(s).digest('hex')
const owner = 'rollback-owner',
  other = 'rollback-other',
  site = 'https://study.test'
const notes = '/api/literature/entries',
  drafts = '/api/exam-draft?packet=rollback-packet',
  dh = '/api/humanities',
  projects = '/api/research-projects'
const draft = { answers: { 1: 'A', 2: 'α' }, elapsedSeconds: 42, index: 1 }
const note = { id: 'note_drill', title: '测试笔记', content: '旧版内容', status: '在读' }
const body = '试读𠮷。\n月、月。'
const create = {
  id: 'source',
  revision: 0,
  body,
  action: 'save',
  metadata: { language: 'zh', title: '测试分段', author: '', source: '合成资料', format: 'txt', tags: '' },
}
let mf, db, attachment, project, receipt, originalShape, upgradedShape
async function boot(root) {
  if (mf) await mf.dispose()
  const files = [
    'index.js',
    ...readdirSync(root, { recursive: true }).filter((f) => f !== 'index.js' && /\.m?js$/.test(f)),
  ]
  mf = new Miniflare({
    cf: false,
    modulesRoot: root,
    modules: files.map((f) => ({ type: 'ESModule', path: join(root, f) })),
    compatibilityDate: '2026-05-15',
    compatibilityFlags: ['nodejs_compat'],
    d1Databases: ['DB'],
    d1Persist: join(active, 'd1'),
    r2Buckets: ['BUCKET'],
    r2Persist: join(active, 'r2'),
    outboundService: () => new Response(null, { status: 403 }),
  })
  db = await mf.getD1Database('DB')
}
async function migrate(start, end) {
  for (const name of migrations.slice(start, end)) {
    for (const s of readFileSync(join('drizzle', name), 'utf8')
      .split('--> statement-breakpoint')
      .map((x) => x.trim())
      .filter(Boolean))
      await db.prepare(s).run()
  }
}
async function send(path, body, method = body ? 'POST' : 'GET', status = 200, user = owner) {
  const response = await mf.dispatchFetch(site + path, {
    method,
    headers: {
      Origin: site,
      'Content-Type': 'application/json',
      'oai-authenticated-user-id': user,
      'oai-authenticated-user-email': user + '@qa.invalid',
      ...(typeof body === 'string' ? { 'X-File-Name': 'part.txt' } : {}),
    },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  })
  assert.equal(response.status, status, method + ' ' + path + ' unexpected ' + response.status)
  if (status >= 400) return
  assert.match(response.headers.get('cache-control') ?? '', /no-store/)
  return path.includes('?original=') ? response.text() : response.json()
}
// Exercise the actual planner route on both sides of 0036. Keep this row
// separate from the eight hashes, since a deliberate reschedule changes it.
const day = offset => new Date(Date.now() + (8 + offset * 24) * 3600000).toISOString().slice(0,10)
const plans = '/api/study-plans'
const reviewSource = 'rollback-review'
async function reviewItem() {
  const payload = await send(plans+'?date='+day(0))
  const item = payload.candidates.find(x => x.sourceId === reviewSource)
  assert.ok(item)
  return item
}
async function reschedule(version, offset) {
  const task = await reviewItem()
  assert.equal(task.rescheduleVersion,version)
  const due = day(offset)
  const result = await send(plans,{action:'reschedule',taskId:task.id,date:day(0),due,rescheduleVersion:version})
  assert.ok(result.rescheduleVersion && result.rescheduleVersion !== version)
  assert.equal((await reviewItem()).due,due)
  return result.rescheduleVersion
}
async function mappedSource() {
  return (await db.prepare('SELECT source_id FROM study_review_reschedules WHERE user_id=?').bind(owner).first()).source_id
}
async function snapshot() {
  const tables = [
    'entries',
    'note_versions',
    'exam_drafts',
    'attachments',
    'dh_content',
    'dh_text_versions',
    'dh_analyses',
    'research_projects',
  ]
  const values = await Promise.all(
    tables.map(async (t) => (await db.prepare('SELECT * FROM ' + t + ' ORDER BY rowid').all()).results),
  )
  return hash(JSON.stringify(values))
}
async function verifyIndex(title, revision) {
  const row = await db.prepare('SELECT owner_id, revision, title, question FROM research_project_directory WHERE project_id=?')
    .bind(project).first()
  assert.deepEqual(row, { owner_id: owner, revision, title, question: '如何校读？' })
  const indexed = await db.prepare('SELECT report_id FROM research_project_reports WHERE owner_id=? AND project_id=?')
    .bind(owner, project).all()
  assert.deepEqual(indexed.results, [{ report_id: 'report-drill' }])
}
async function verify(revision) {
  const saved = await send(drafts)
  assert.equal(saved.revision, revision)
  assert.equal(saved.draft.answers[2], revision === 1 ? 'α' : 'β')
  assert.equal((await send(drafts, undefined, 'GET', 200, other)).draft, null)
  assert.equal((await send(notes))[0].content, revision === 1 ? note.content : '新版内容')
  assert.deepEqual(await send(notes, undefined, 'GET', 200, other), [])
  assert.equal(await send(dh + '?original=' + attachment), body)
  await send(dh + '?original=' + attachment, undefined, 'GET', 404, other)
  const v1 = (await send(dh + '?id=source&revision=1')).doc
  assert.equal(v1.body, body)
  assert.equal(v1.digest, hash(body))
  assert.equal(v1.metadata.fileId, attachment)
  assert.equal((await send(projects + '?id=' + project)).project.question, '如何校读？')
  await send(projects + '?id=' + project, undefined, 'GET', 404, other)
  const reportPath = projects + '?id=' + project + '&mode=bench-report&report=report-drill'
  assert.equal((await send(reportPath)).report.sections[0].paragraphs[0], '保留原始段落')
  await send(reportPath, undefined, 'GET', 404, other)
  if (revision === 2) {
    assert.equal((await send(notes + '?history=' + note.id)).versions[0].content, note.content)
    assert.equal((await send(dh + '?id=source&revision=2')).doc.body, body + '新')
    assert.equal(
      (await send(dh + '?run=' + receipt.run)).result.reading.evidence[0].start,
      body.lastIndexOf('月'),
    )
  }
}
try {
  assert.ok(migrations[36].startsWith('0036_'))
  assert.equal(migrations[37], '0037_research_index.sql')
  assert.equal(migrations[38], '0038_research_incremental.sql')
  await boot(previous)
  await migrate(0, firstPending)
  const stamp = new Date().toISOString()
  await db.prepare('INSERT INTO archive_records(id,owner_id,kind,school_id,title,payload,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?)')
    .bind(reviewSource,owner,'error-set','pku','回退复习','{}',stamp,stamp).run()
  const originalSchedule = await reschedule(null,1)
  await send(drafts, { revision: 0, draft })
  await send(notes, note, 'PUT')
  attachment = (await send(dh + '?mode=original', body)).id
  create.metadata.fileId = attachment
  await send(dh, create)
  project = (
    await send(projects, { action: 'create', title: '测试项目', question: '如何校读？' }, 'POST', 201)
  ).id
  const legacyReport = {
    id: 'report-drill',
    at: '2026-06-01T00:00:00.000Z',
    report: { title: '先前归档', sections: [{ heading: '小结', paragraphs: ['保留原始段落'] }] },
    links: [],
  }
  await db.prepare("UPDATE research_projects SET payload=json_set(payload,'$.workbench',json(?)) WHERE id=?")
    .bind(JSON.stringify({ review: [], hypotheses: [], draft: {}, reports: [legacyReport] }), project).run()
  await verify(1)
  originalShape = await snapshot()
  await boot(current)
  await verify(1)
  assert.equal((await reviewItem()).rescheduleVersion,originalSchedule)
  await migrate(firstPending)
  assert.equal(await mappedSource(),before === '0035' ? null : reviewSource)
  const upgradedSchedule = await reschedule(originalSchedule,2)
  assert.equal(await mappedSource(),reviewSource)
  await verifyIndex('测试项目', 1)
  assert.equal(await snapshot(), originalShape)
  await send(notes, { ...note, revision: 1, content: '新版内容' }, 'PUT')
  await send(drafts, { revision: 1, draft: { ...draft, answers: { ...draft.answers, 2: 'β' } } })
  const op = { ...create, revision: 1, body: body + '新', requestId: crypto.randomUUID() }
  await send(dh, op)
  const documents = [
    { id: 'source', revision: 1, digest: hash(body) },
    { id: 'source', revision: 2, digest: hash(body + '新') },
  ]
  const compare = {
    action: 'comparisonSave',
    id: 'source',
    revision: 1,
    requestId: crypto.randomUUID(),
    documents,
    protocol: {
      version: 1,
      mode: 'editions',
      workTitle: '异本校读',
      question: '如何校读？',
      hypothesis: '',
      selection: '测试版本',
      limits: '合成数据',
      note: '',
      scope: 'selected',
      terms: ['月'],
      groups: [{ source: ['p2'], first: { ids: ['p2'], state: 'confirmed' }, note: '' }],
      evidence: [
        {
          side: 0,
          passage: 'p2',
          start: body.lastIndexOf('月'),
          quote: '月',
          role: 'counter',
          comment: '第二处',
        },
      ],
    },
  }
  receipt = await send(dh, compare)
  await verify(2)
  upgradedShape = await snapshot()
  // Stop all writers before copying both persisted bindings. Booting the
  // restored copy separately catches a recovery that reuses the live files.
  await mf.dispose()
  mf = undefined
  const backup = join(dir, 'backup')
  cpSync(active, backup, { recursive: true })
  const original = active
  active = join(dir, 'restored')
  cpSync(backup, active, { recursive: true })
  await boot(previous)
  await verify(2)
  await verifyIndex('测试项目', 1)
  assert.equal(await snapshot(), upgradedShape)
  await send(drafts, { revision: 1, draft }, 'POST', 409)
  await send(notes, { ...note, revision: 1 }, 'PUT', 409)
  assert.equal(await snapshot(), upgradedShape)
  await boot(current)
  await verify(2)
  assert.equal((await send(dh, op)).replayed, true)
  assert.equal((await send(dh, compare)).replayed, true)
  assert.equal(await snapshot(), upgradedShape)
  await verifyIndex('测试项目', 1)
  // Exercise a real write through the previous API on the restored copy.
  await boot(previous)
  const restoredSchedule = await reschedule(upgradedSchedule,3)
  assert.equal(await mappedSource(),reviewSource)
  const patch = { action: 'update', id: project, revision: 1, title: '恢复副本', question: '如何校读？', description: '' }
  // Legacy clients do not send a request ID. Their write acknowledgment
  // only includes ok and id. Read back the revision from the project API.
  assert.deepEqual(await send(projects, patch), { ok: true, id: project })
  assert.equal((await send(projects + '?id=' + project)).project.revision, 2)
  await send(projects, patch, 'POST', 409)
  await verifyIndex(patch.title, 2)
  await boot(current)
  await verify(2)
  assert.equal((await reviewItem()).rescheduleVersion,restoredSchedule)
  assert.equal(await mappedSource(),reviewSource)
  await verifyIndex(patch.title, 2)
  assert.equal((await send(projects + '?id=' + project)).project.title, patch.title)
  active = original
  await boot(current)
  await verify(2)
  await verifyIndex('测试项目', 1)
  assert.equal(await snapshot(), upgradedShape)
  assert.equal((await reviewItem()).rescheduleVersion,upgradedSchedule)
  console.log('PASS: planner API rescheduling across schema upgrade, old Worker write on restored copy and source preservation.')
  console.log(
    'PASS: ' +
      (previous === current ? 'current worker with legacy schema' : 'two independent worker builds') +
      ' from ' + before + ' on ephemeral D1/R2, upgrade, stopped backup, independent restore, stale write refusal, exact replay and rollback write. Eight original tables unchanged.',
  )
} finally {
  try {
    await mf?.dispose()
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}
