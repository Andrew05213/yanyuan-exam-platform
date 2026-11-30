// Isolated compiled-worker integration, no production DB or users.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync,readdirSync} from 'node:fs';
import path from 'node:path';
const require=createRequire(import.meta.url);
const {Miniflare}=require(createRequire(require.resolve('wrangler')).resolve('miniflare'));
const root=path.resolve('dist/server');
const paths=readdirSync(root,{recursive:true}).filter(f=>/\.m?js$/.test(f)&&f!=='index.js');
const mf=new Miniflare({modules:['index.js',...paths].map(f=>({type:'ESModule',path:path.join(root,f)})),modulesRoot:root,compatibilityDate:'2026-05-15',compatibilityFlags:['nodejs_compat'],d1Databases:['DB'],r2Buckets:['BUCKET']});
const url = 'https://study.test/api/exam-draft?packet=test-paper';
function request(user, body) {
  return mf.dispatchFetch(url, {
    method: body ? 'POST' : 'GET',
    headers: user ? {'oai-authenticated-user-id':user, 'Content-Type':'application/json'} : {},
    body: body ? JSON.stringify(body) : undefined,
  });
}
try {
  const db = await mf.getD1Database('DB');
  await db.prepare(readFileSync('drizzle/0028_exam_drafts.sql','utf8')).run();
  const draft = {answers:{1:'A', 2:'--C'}, elapsedSeconds:32, index:1};
  assert.equal((await request(null)).status, 401);
  assert.equal((await request('learner', {revision:0, draft})).status, 200);
  assert.deepEqual(await (await request('learner')).json(), {revision:1, draft});
  assert.deepEqual(await (await request('other')).json(), {revision:0, draft:null});
  const saves = await Promise.all([request('learner', {revision:1, draft}), request('learner', {revision:1, draft})]);
  assert.deepEqual(saves.map(r=>r.status).sort(), [200,409]);
  assert.equal((await request('learner', {revision:0, draft})).status, 409);
  assert.equal((await request('learner', {revision:2, draft:{...draft,answers:[]}})).status, 400);
  const op={revision:2,draft:{...draft,index:0},expectedOwner:'learner',requestId:crypto.randomUUID()};
  assert.equal((await request('other',op)).status,409);
  const wrongRead=await mf.dispatchFetch(url,{headers:{'oai-authenticated-user-id':'other','X-Exam-Draft-Owner':'learner'}});assert.equal(wrongRead.status,409);
  assert.equal((await request('learner',op)).status,200);
  const replay=await request('learner',op);assert.equal(replay.status,200);assert.deepEqual(await replay.json(),{revision:3,replayed:true});
  assert.equal((await request('learner',{...op,draft:{...draft,index:2}})).status,409);
  assert.deepEqual(await (await request('learner')).json(),{revision:3,draft:op.draft});
  assert.equal((await request('learner',{revision:3,draft})).status,200);
  assert.equal((await request('learner',op)).status,409);
  console.log('PASS: signed-in draft round trip, owner isolation, CAS, exact replay and stale operation rejection.');
} finally { await mf.dispose(); }
