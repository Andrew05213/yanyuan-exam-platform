// Isolated compiled-worker integration, no production DB or users.
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
const require = createRequire(import.meta.url)
const { Miniflare } = require(createRequire(require.resolve('wrangler')).resolve('miniflare'))
const root = path.resolve('dist/server')
const paths = readdirSync(root, { recursive: true }).filter((f) => /\.m?js$/.test(f) && f !== 'index.js')
const mf = new Miniflare({
  modules: ['index.js', ...paths].map((f) => ({ type: 'ESModule', path: path.join(root, f) })),
  modulesRoot: root,
  compatibilityDate: '2026-05-15',
  compatibilityFlags: ['nodejs_compat'],
  d1Databases: ['DB'],
  r2Buckets: ['BUCKET'],
})
const url = 'https://study.test/api/exam-draft?packet=test-paper'
function request(user, body) {
  return mf.dispatchFetch(url, {
    method: body ? 'POST' : 'GET',
    headers: user ? { 'oai-authenticated-user-id': user, 'Content-Type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined,
  })
}
try {
  const db = await mf.getD1Database('DB')
  await db.prepare(readFileSync('drizzle/0028_exam_drafts.sql', 'utf8')).run()
  const draft = { answers: { 1: 'A', 2: '--C' }, elapsedSeconds: 32, index: 1 }
  assert.equal((await request(null)).status, 401)
  assert.equal((await request('learner', { revision: 0, draft })).status, 200)
  assert.deepEqual(await (await request('learner')).json(), { revision: 1, draft })
  assert.deepEqual(await (await request('other')).json(), { revision: 0, draft: null })
  const saves = await Promise.all([
    request('learner', { revision: 1, draft }),
    request('learner', { revision: 1, draft }),
  ])
  assert.deepEqual(saves.map((r) => r.status).sort(), [200, 409])
  assert.equal((await request('learner', { revision: 0, draft })).status, 409)
  assert.equal((await request('learner', { revision: 2, draft: { ...draft, answers: [] } })).status, 400)
  const op = {
    revision: 2,
    draft: { ...draft, index: 0 },
    expectedOwner: 'learner',
    requestId: crypto.randomUUID(),
  }
  assert.equal((await request('other', op)).status, 409)
  const wrongRead = await mf.dispatchFetch(url, {
    headers: { 'oai-authenticated-user-id': 'other', 'X-Exam-Draft-Owner': 'learner' },
  })
  assert.equal(wrongRead.status, 409)
  assert.equal((await request('learner', op)).status, 200)
  const replay = await request('learner', op)
  assert.equal(replay.status, 200)
  assert.deepEqual(await replay.json(), { revision: 3, replayed: true })
  assert.equal((await request('learner', { ...op, draft: { ...draft, index: 2 } })).status, 409)
  assert.deepEqual(await (await request('learner')).json(), { revision: 3, draft: op.draft })
  assert.equal((await request('learner', { revision: 3, draft })).status, 200)
  assert.equal((await request('learner', op)).status, 409)

  const dbSchema = readFileSync('drizzle/0000_exotic_wind_dancer.sql', 'utf8').split('-->')[0]
  await db.prepare(dbSchema).run()
  await db
    .prepare(
      readFileSync('drizzle/0002_nifty_prodigy.sql', 'utf8')
        .split('--> statement-breakpoint')
        .find((sql) => sql.includes('ALTER TABLE `archive_records`')),
    )
    .run()
  const attemptId = 'written-attempt-' + crypto.randomUUID()
  const transfer = {
    ...draft,
    attemptId,
    flags: ['2', '1'],
    position: '2',
    manualScores: {},
    referenceSeen: false,
    paperDate: '2026-01-18T23:59:00.000Z',
  }
  const v2 = { ...op, revision: 4, draft: transfer, requestId: crypto.randomUUID() }
  assert.equal((await request('learner', { ...v2, draft: { ...transfer, flags: ['X'] } })).status, 400)
  assert.equal(
    (await request('learner', { ...v2, draft: { ...transfer, manualScores: { 1: 101 } } })).status,
    400,
  )
  assert.equal((await request('learner', v2)).status, 200)
  assert.deepEqual(await (await request('learner')).json(), { revision: 5, draft: transfer })
  assert.deepEqual(await (await request('learner', v2)).json(), { revision: 5, replayed: true })
  const another = {
    ...v2,
    revision: 5,
    draft: { ...transfer, attemptId: 'written-attempt-' + crypto.randomUUID() },
    requestId: crypto.randomUUID(),
  }
  assert.equal((await request('learner', another)).status, 409)
  assert.equal((await request('learner', { ...another, replaceAttemptId: 'stale' })).status, 409)
  assert.equal((await request('learner', { ...another, replaceAttemptId: attemptId })).status, 200)
  const archived = another.draft.attemptId
  await db
    .prepare(
      "INSERT INTO archive_records(id,kind,school_id,title,payload,revision,created_at,updated_at,owner_id) VALUES(?,'written-attempt','pku','Synthetic',?,1,'2026-01-18','2026-01-18','learner')",
    )
    .bind(archived, JSON.stringify({ packet: { id: 'test-paper' } }))
    .run()
  assert.deepEqual(await (await request('learner')).json(), {
    revision: 6,
    draft: null,
    submitted: { id: archived, revision: 1 },
  })
  assert.deepEqual(await (await request('other')).json(), { revision: 0, draft: null })
  assert.equal((await request('learner', { ...another, revision: 6 })).status, 409)
  assert.equal((await request('learner', { ...v2, requestId: crypto.randomUUID(), revision: 6 })).status, 200)
  assert.deepEqual(await (await request('learner')).json(), { revision: 7, draft: transfer })
  console.log(
    'PASS: versioned cross-device transfer, flags, explicit replacement, closed attempt and independent redo.',
  )

  console.log(
    'PASS: signed-in draft round trip, owner isolation, CAS, exact replay and stale operation rejection.',
  )
} finally {
  await mf.dispose()
}
