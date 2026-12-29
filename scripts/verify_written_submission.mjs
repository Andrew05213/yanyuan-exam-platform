// Use the compiled Worker and a disposable D1. Drop the first response and
// exercise the same JSON body, owner check and CAS as the browser client.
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
async function post(body, owner = 'learner') {
  const res = await mf.dispatchFetch('https://study.test/api/archive', {
    method: 'POST',
    headers: { 'oai-authenticated-user-id': owner, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  return { status: res.status, json: await res.json() }
}
const id = 'written-attempt-' + crypto.randomUUID()
const op = (revision = 0) => ({
  version: 1,
  attemptId: id,
  requestId: 'request-' + revision + '-' + crypto.randomUUID(),
})
const payload = {
  schema: 2,
  packet: {
    id: 'paper-A',
    kind: 'written',
    schoolId: 'pku',
    schema: 2,
    minutes: 30,
    count: 2,
    totalPoints: 100,
    blocks: [
      {
        questions: [
          { id: 1, kind: 'mc', options: ['alpha', 'beta', 'gamma', 'delta'], answer: 'A', points: 60 },
          { id: 2, kind: 'writing', points: 40 },
        ],
      },
    ],
  },
  answers: { 1: 'A', 2: 'My response' },
  elapsedSeconds: 12,
  referenceSeen: false,
  completedAt: new Date().toISOString(),
  submission: op(),
  manualScores: {},
  aiGrades: {},
}
const body = {
  id,
  kind: 'written-attempt',
  schoolId: 'pku',
  title: 'Synthetic practice',
  expectedRevision: 0,
  payload,
}
try {
  const db = await mf.getD1Database('DB')
  await db.prepare(readFileSync('drizzle/0000_exotic_wind_dancer.sql', 'utf8').split('-->')[0]).run()
  await db
    .prepare(
      readFileSync('drizzle/0002_nifty_prodigy.sql', 'utf8')
        .split('--> statement-breakpoint')
        .find((sql) => sql.includes('ALTER TABLE `archive_records`')),
    )
    .run()
  const records = () =>
    db.prepare('SELECT count(*) AS n, max(revision) AS revision FROM archive_records').first()
  assert.equal(
    (await post({ ...body, payload: { ...payload, submission: { ...op(), attemptId: 'another' } } })).status,
    400,
  )
  assert.equal((await post({ ...body, payload: { ...payload, aiGrades: { 2: { score: 40 } } } })).status, 400)
  const sent = await Promise.all(Array.from({ length: 4 }, () => post(body)))
  assert.deepEqual(sent.map((x) => x.status).sort(), [200, 200, 200, 201], JSON.stringify(sent))
  const original = sent.find((x) => x.status === 201).json.record
  for (const item of sent) {
    assert.deepEqual(item.json.record, original)
    if (item.status !== 201) assert.equal(item.json.replayed, true)
  }
  assert.deepEqual(await records(), { n: 1, revision: 1 })
  assert.deepEqual((await post(body)).json, { record: original, replayed: true })
  assert.equal((await post(body, 'other')).status, 404)
  assert.equal((await post({ ...body, title: 'Different' })).status, 409)
  assert.equal((await post({ ...body, payload: { ...payload, answers: { 1: 'B' } } })).status, 409)
  assert.equal((await post({ ...body, expectedRevision: 1 })).status, 400)
  const revise = {
    ...body,
    expectedRevision: 1,
    payload: { ...payload, submission: op(1), manualScores: { 2: '26' } },
  }
  for (const changes of [
    { answers: { 1: 'B' } },
    { elapsedSeconds: 80 },
    { submission: undefined },
    { packet: { ...payload.packet, id: 'other-paper' } },
    { referenceSeen: true },
  ]) {
    assert.equal((await post({ ...revise, payload: { ...revise.payload, ...changes } })).status, 409)
  }
  const updates = await Promise.all([post(revise), post(revise)])
  assert.deepEqual(
    updates.map((x) => x.status),
    [200, 200],
  )
  assert.deepEqual(updates[0].json.record, updates[1].json.record)
  assert.equal(updates.filter((x) => x.json.replayed).length, 1)
  assert.equal((await post(body)).status, 409)
  assert.deepEqual(await records(), { n: 1, revision: 2 })
  // Older clients without the envelope still get the original CAS semantics.
  const legacy = { ...body, id: 'historical', payload: { schema: 1, answers: { 1: 'A' } } }
  assert.equal((await post(legacy)).status, 201)
  assert.equal((await post(legacy)).status, 409)
  assert.equal((await post({ ...legacy, expectedRevision: 1 })).status, 200)
  console.log(
    'PASS: duplicate initial submissions, self-marking CAS, unchanged acknowledgements, private ownership, immutable first answers and old clients.',
  )
} finally {
  await mf.dispose()
}
