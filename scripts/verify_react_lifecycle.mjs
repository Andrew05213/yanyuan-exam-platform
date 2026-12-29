import assert from 'node:assert/strict'
import { recoverRound, repairRound, retireRound, roundContent } from '../app/literature/practice-draft.ts'
import { verifyReceipt } from '../app/humanities/save-receipt.ts'

const work = { question: '例题', source: '本地测试' }
const attempt = { id: 'note_A', evidence: 'A', answer: '第一稿', feedback: '', revision: '' }
const raw = JSON.stringify({ ...attempt, question: work.question })
const newer = JSON.stringify({ ...attempt, question: work.question, answer: '听写追加' })
const saved = { id: attempt.id, content: roundContent(work, attempt) }
const key = 'user-A'
const values = new Map([[key, raw], ['user-B', raw]])
const storage = {
  getItem: (k) => values.get(k) ?? null,
  setItem: (k, v) => values.set(k, v),
  removeItem: (k) => values.delete(k),
}

assert.deepEqual(recoverRound(() => raw, work, []).round, attempt)
assert.equal(recoverRound(() => raw, { ...work, question: '另一题' }, []).round.answer, '')
assert.equal(recoverRound(() => '{', work, []).round.answer, '')
assert.match(recoverRound(() => { throw Error('blocked') }, work, []).notice, /读取失败/)
const duplicate = recoverRound(() => raw, work, [saved])
assert.equal(duplicate.round.answer, '')
repairRound(storage, key, duplicate.repair)
assert.equal(values.has(key), false)
storage.setItem(key, newer)
repairRound(storage, key, duplicate.repair)
retireRound(storage, key, work, attempt)
assert.equal(values.get(key), newer, 'a late write or repair cannot discard the next edit')
const forked = recoverRound(() => newer, work, [saved])
assert.notEqual(forked.round.id, attempt.id)
assert.equal(forked.round.answer, '听写追加')
repairRound(storage, key, forked.repair)
assert.equal(JSON.parse(values.get(key)).id, forked.round.id)
retireRound(storage, key, work, forked.round)
assert.equal(values.has(key), false)
assert.equal(values.get('user-B'), raw)
console.log('PASS: oral draft recovery, exact-version retirement, concurrent edits and account separation.')

const op = { action: 'save', id: 'doc_A', requestId: 'same-request', revision: 2, digest: 'whole', parts: [] }
const single = { ...op, revision: 3, latest: 4 }
assert.equal(verifyReceipt(single, op).latest, 4)
for (const invalid of [null, {}, { ...single, revision: 4 }, { ...single, id: 'other' },
  { ...single, digest: 'bad' }, { ...single, requestId: 'other' }])
  assert.throws(() => verifyReceipt(invalid, op), /回执/)
const book = { ...op, action: 'volumes', parts: ['a', 'b'] }
const documents = book.parts.map((digest, i) => ({
  id: 'vol-same-request-00' + (i + 1), digest, revision: 1,
}))
const receipt = { digest: op.digest, documents }
assert.deepEqual(verifyReceipt(receipt, book), documents[0])
for (const invalid of [[], [documents[0]], [...documents].reverse(),
  [documents[0], null], [documents[0], { ...documents[1], digest: 'wrong' }],
  [documents[0], { ...documents[1], revision: 2 }]])
  assert.throws(() => verifyReceipt({ ...receipt, documents: invalid }, book), /回执/)
assert.throws(() => verifyReceipt({ ...receipt, documents: [] }, { ...book, parts: [] }), /回执/)
console.log('PASS: original and multi-volume receipts reject missing, reordered, stale or mismatched versions.')
