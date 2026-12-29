// Run offline with node --experimental-strip-types scripts/verify_backend_boundaries.mjs.
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { readQuestionJob } from '../lib/question-bank-contracts.ts'
import { readContent } from '../lib/ai-question-generation.ts'
import { recognitionSnapshot } from '../lib/exam-import-recognition.ts'
import { draft, projectSources, review, selection } from '../lib/deep-research/contract.ts'
import { validatedFindings } from '../lib/humanities/interpretation.ts'
import { confirmedComparisonItems, isAlignment } from '../lib/humanities/comparison.ts'

// Old jobs store a bare list. New jobs keep the same list with the audit.
const items = [{ id: 'synthetic', questions: [{ id: 'one', stem: '演示题' }] }]
const qualityAudit = [{ n: 1, ok: true }]
assert.deepEqual(readQuestionJob(JSON.stringify(items)), { items, qualityAudit: [] })
assert.deepEqual(readQuestionJob(JSON.stringify({ schema: 1, items, qualityAudit })), { items, qualityAudit })
for (const value of [null, {}, [], [null], [{ id: 'one', questions: [] }], { items: [{ questions: [1] }] }])
  assert.throws(() => readQuestionJob(JSON.stringify(value)))
assert.throws(() => readQuestionJob('['))
assert.throws(() => readContent({ choices: { 0: { finish_reason: 'stop', message: { content: '{}' } } } }))
assert.throws(() => readContent({ choices: [{ finish_reason: 'length', message: { content: '{}' } }] }))
assert.equal(readContent({ choices: [{ finish_reason: 'stop', message: { content: '{}' } }] }), '{}')

// Retain a snapshot when groups move. Revisions may not alter the original OCR.
const page = { pdfPages: ['原文'], pdfRevised: { 1: '修订' }, pdfWarnings: ['待核对'] }
assert.deepEqual(recognitionSnapshot([{}], [page], false), page)
assert.throws(() => recognitionSnapshot([{ pdfPages: ['变更'] }], [page], false))
for (const invalid of [
  { pdfPages: '页' },
  { pdfPages: [null] },
  { ...page, pdfRevised: { 2: '越界' } },
  { ...page, pdfRevised: { 1: {} } },
  { ...page, pdfWarnings: [null] },
])
  assert.throws(() => recognitionSnapshot([invalid], [], false))
assert.throws(() => recognitionSnapshot([page, page], [], false))

// Malformed project links do not become a search of the entire workspace.
const links = [null, { ownerId: 'other', noteId: 'excluded' }, { ownerId: 'me', noteId: 'mine' }]
const workbench = {
  review: [null, { source: { kind: 'note', id: 'mine' } }, { source: { kind: 'reference', id: 'book' } }],
  hypotheses: [null, { evidence: [{ source: { kind: 'note', id: 'second' } }, { source: null }] }],
}
assert.deepEqual(projectSources(null, 'me'), { ids: [], relatedRefs: new Set() })
assert.deepEqual(projectSources({ links, workbench }, 'me'), { ids: ['mine', 'second'], relatedRefs: new Set(['book']) })
const source = { kind: 'private', id: 'mine', version: 'a'.repeat(64) }
assert.throws(() => selection([source, source]))
assert.throws(() => selection([{ ...source, text: '不允许直接提交' }]))
assert.throws(() => draft(null))
const run = { analysis: { result: { findings: [{}, {}] } } }
const decision = { index: 0, status: 'accepted', note: '复核' }
assert.deepEqual(review(run, { reviews: [decision] }).analysis.reviews, [decision])
for (const reviews of [[null], [decision, decision], [{ ...decision, index: 2 }], [{ ...decision, index: '0' }]])
  assert.throws(() => review(run, { reviews }))

// UTF-16 offsets and chapter labels must refer to the saved passage, not to a
// neighboring occurrence of the same quote or a label supplied by the caller.
const body = '# 第一章\r\n𠮷野の月。\n# 第二章\n𠮷野の月。'
const input = {
  id: 'one',
  kind: 'imagery',
  status: 'confirmed',
  name: '月',
  explanation: '合成样例',
  keywords: [],
  links: [],
  evidence: [{ passage: 'p2', quote: '𠮷野の月' }],
}
const [confirmed] = validatedFindings([input], body, false)
const [candidate] = validatedFindings([input], body, true)
const citation = confirmed.evidence[0]
assert.equal(citation.start, body.indexOf(citation.quote))
assert.equal(citation.end, citation.start + citation.quote.length)
assert.equal(candidate.status, 'candidate')
assert.throws(() => validatedFindings([{ ...input, links: [null] }], body, false))
assert.throws(() => validatedFindings([{ ...input, evidence: [null] }], body, false))
const bad = (evidence) => ({ ...confirmed, evidence })
const findings = confirmedComparisonItems(
  {
    items: [
      candidate,
      null,
      bad([citation, null]),
      bad([{ ...citation, passage: 'p4' }]),
      bad([{ ...citation, quote: '错引' }]),
      bad([{ ...citation, start: -1 }]),
      bad([{ ...citation, end: citation.start, quote: '' }]),
      bad([{ ...citation, chapter: '伪造章节' }]),
    ],
  },
  body,
)
assert.equal(findings.length, 1)
assert.deepEqual(findings[0].evidence, [citation])
assert.equal(isAlignment({ sourcePassage: 'p1', firstPassage: null }), true)
assert.equal(isAlignment({ sourcePassage: 'p1', firstPassage: [] }), false)

// Bundle only the local decoder and inject a fetch stub. No network, account,
// credentials, deployment, or model service is needed to exercise both protocols.
const require = createRequire(import.meta.url)
const wrangler = createRequire(require.resolve('wrangler'))
const { buildSync } = require(wrangler.resolve('esbuild'))
const code = buildSync({ entryPoints: ['lib/model-transport.ts'], bundle: true, format: 'esm', write: false })
const { executeModel } = await import('data:text/javascript;base64,' + Buffer.from(code.outputFiles[0].text).toString('base64'))
async function decode(payload, responses = true) {
  const url = 'https://example.invalid/model'
  const provider = { baseUrl: url, protocol: responses ? 'openai-responses' : 'openai-compatible', model: 'test', apiKey: 'synthetic-secret' }
  return executeModel(provider, { url, responses }, [], JSON.parse, async () => Response.json(payload), { tokens: 32 })
}
const message = (text) => ({ type: 'message', role: 'assistant', content: [{ type: 'output_text', text }] })
const completed = { status: 'completed', output: [message('{"ok":'), message('true}')] }
assert.deepEqual((await decode(completed)).result, { ok: true })
assert.deepEqual((await decode({ choices: [{ finish_reason: 'stop', message: { content: '{}' } }] }, false)).result, {})
for (const invalid of [
  null,
  [],
  { ...completed, status: 'incomplete' },
  { ...completed, output: [message('{}'), message(1)] },
  { ...completed, output: [message('"synthetic-secret"')] },
  { ...completed, output: [{ ...message('{}'), content: [null] }] },
]) {
  const reply = await decode(invalid)
  assert.equal(reply.status, 'error')
  assert.equal(reply.result, null)
  assert.equal(reply.serialized, null)
}
console.log('PASS: job replay, OCR, project scope, reviews, exact citations and model response boundaries')
