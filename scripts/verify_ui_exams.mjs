import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

// The server renderer is test-only. Exercise the very same view functions as
// StudyHome.show() rather than testing for signatures in the bridge scripts.
const require = createRequire(import.meta.url)
const wrangler = createRequire(require.resolve('wrangler'))
const { build } = require(wrangler.resolve('esbuild'))
const root = fileURLToPath(new URL('../', import.meta.url))
const { outputFiles } = await build({
  absWorkingDir: root,
  entryPoints: ['components/study/exams/index.tsx'],
  bundle: true,
  platform: 'node',
  packages: 'external',
  format: 'cjs',
  jsx: 'automatic',
  write: false,
})
const entry = { exports: {} }
vm.runInNewContext(outputFiles[0].text, { require, module: entry, exports: entry.exports, URL })
export const examViews = entry.exports
export const examRuntime = {
  show(host, view, props) {
    host.innerHTML = renderToStaticMarkup(createElement(view, props))
  },
  clear(host) {
    if (host) host.innerHTML = ''
  },
}
export function renderExam(name, props) {
  assert.equal(typeof examViews[name], 'function', name)
  const host = {}
  examRuntime.show(host, examViews[name], props)
  return host.innerHTML
}

const file = (name) => readFileSync(resolve(root, 'public', name), 'utf8')
const data = (name) => JSON.parse(file(name + '.json'))
const occurrences = (html, expression) => (html.match(expression) || []).length

function fixedPapers() {
  const bank = data('bank')
  const papers = [...bank.papers, ...bank.archivedPapers]
  let formulas = 0
  for (const paper of papers) {
    const questions = paper.sections.flatMap((s) => s.blocks.flatMap((b) => b.questions))
    const first = questions[0]
    const state = { view: 'all', answers: { [first.id]: first.answer }, flags: [String(first.id)] }
    const practice = renderExam('FixedPaper', { paper, state, material: true })
    const options = questions.reduce((sum, q) => sum + (q.optionsHtml ?? q.options).length, 0)
    assert.equal(occurrences(practice, /data-question="/g), options)
    assert.equal(occurrences(practice, /role="radiogroup"/g), questions.length)
    assert.equal(occurrences(practice, /checked=""/g), 1)
    assert.match(practice, /data-action="submit"/)
    assert.doesNotMatch(practice, /class="analysis/)
    const single = renderExam('FixedPaper', { paper, state: { ...state, view: 'one', cursor: String(first.id) } })
    assert.equal(occurrences(single, /role="radiogroup"/g), 1)
    assert.match(single, /data-flagged=""/)
    const review = renderExam('FixedPaper', {
      paper, state: { ...state, submitted: { score: first.points, answered: 1, correct: 1 } },
      receipt: { date: '2026-12-01', elapsed: '03:05' }, showAnswers: true,
    })
    assert.match(review, /历史复盘.*只读/)
    assert.doesNotMatch(review, /data-action="submit"|data-action="timer"|data-fixed="flag"/)
    assert.equal(occurrences(review, /<input[^>]*data-question="[^"]+"[^>]*disabled=""/g), options)
    formulas += occurrences(review, /class="formula"/g)
  }
  assert.ok(formulas > 0, 'the actual maths paper must retain its formula pictures')
  const row = { paper: papers[0], score: 79, correct: 2, answered: 3, elapsed: '01:02', date: '2026-11-01' }
  const history = renderExam('FixedRecords', {
    rows: [{ ...row, attemptId: 'first' }, row], raw: true, warning: '检查备份', total: 42, limit: 40,
  })
  assert.match(history, /href="#fixed-review\/first"/)
  assert.match(history, /data-fixed-record="40"/)
  assert.match(history, /data-fixed-more="80"/)
  assert.match(history, /data-action="export-raw"/)
  const submit = renderExam('FixedSubmission', { total: 40, remaining: 7, flags: 2 })
  assert.match(submit, /已答 33 \/ 40 题，还有 7 题未答。.*2 道标记题/)
  assert.match(submit, /method="dialog".*value="cancel".*value="confirm"/)
  return { papers: papers.length, formulas }
}

function studios() {
  const hub = data('schools')
  const bank = data('difficulty')
  const workflow = data('workflows')
  const standards = data('exam-standards')
  const ctx = vm.createContext({ structuredClone })
  for (const name of ['study-scoring', 'hub-engine', 'workflows-engine', 'difficulty-engine', 'school-directory'])
    vm.runInContext(file(name + '.js'), ctx)
  const [engine, marking, directory] = vm.runInContext('[DifficultyEngine, WorkflowEngine, SchoolDirectory]', ctx)
  let combinations = 0
  let count = 0
  for (const school of hub.schools) {
    for (const subject of school.subjects) {
      const config = engine.defaults(subject, school.id, bank, workflow.profiles)
      const result = engine.preview(bank, config, {}, () => 0.42)
      assert.equal(result.error, '', school.id + ' ' + subject)
      const standard = directory.standard(school, standards.schools)
      const sections = bank.sections[subject]
      const tiers = bank.tiers[subject]
      const props = {
        school, schools: hub.schools, standard, sections, tiers, config,
        languages: hub.languages, language: school.defaultLanguageId,
        topics: workflow.topics, notice: bank.notice, sampleNeeds: bank.sampleNeeds,
      }
      const build = renderExam('Studio', props)
      assert.match(build, /id="tier-form"/)
      assert.match(build, /id="tier-attempted"[^>]*disabled=""/)
      assert.equal(occurrences(build, /data-tier-row="/g), config.rows.length)
      const confirmed = renderExam('StudioPreview', { ...props, result })
      assert.match(confirmed, /data-tier-action="generate"/)
      const error = renderExam('StudioPreview', { ...props, result: { stocks: config.rows.map(() => 0), error: '不足' } })
      assert.match(error, /data-tier-action="focus"/)
      assert.doesNotMatch(error, /data-tier-action="generate"/)
      const packet = engine.confirmPacket(bank, config, hub, {}, result.confirmation)
      const taking = renderExam('Packet', { packet, saved: false, authenticated: false })
      assert.equal(occurrences(taking, /class="question flow-mixed-question"/g), packet.count)
      assert.match(taking, /data-flow="submit-mixed"/)
      assert.doesNotMatch(taking, /data-flow="mixed-reference"|data-flow="to-essay"|class="analysis/)
      const score = marking.grade(packet, {}, {}, {})
      const receipt = renderExam('Packet', { packet, review: true, hasAttempt: true, result: score })
      assert.equal(occurrences(receipt, /class="analysis hub-reference"/g), packet.count)
      assert.match(receipt, /data-flow="mixed-reference"/)
      assert.match(receipt, /href="#mistakes"/)
      assert.doesNotMatch(receipt, /archive-attempt-errors|data-flow="packet-errors"/)
      assert.match(renderExam('Results', { packet, result: score, attemptSaved: true }), /已保存云端/)
      assert.doesNotMatch(renderExam('Results', { packet, result: score, attemptSaved: true, dirty: true }), /已保存云端/)
      if (combinations === 0) {
        const oral = { ...props, mode: 'oral', schools: hub.schools.map((s) => ({ id: s.id, label: s.name })),
          types: [{ id: 'test-type', label: '任务' }], type: 'test-type', level: 'all', count: 2, available: 2 }
        const select = renderExam('BaseStudio', oral)
        assert.match(select, /id="hub-count"[^>]*>.*selected="" value="2"|id="hub-count"[^>]*>.*value="2" selected=""/)
        assert.match(renderExam('BaseStudio', { ...oral, type: 'session' }), /id="hub-count"[^>]*disabled=""/)
        assert.match(renderExam('BaseStudio', { ...oral, mode: 'written', subject, scope: 'mixed' }), /id="hub-written-count"/)
        const items = bank.items.filter((item) => item.subject === subject && (!item.schoolIds || item.schoolIds.includes(school.id)))
        assert.match(renderExam('Catalog', { items, sections, tiers }), /type="search"/)
        assert.match(renderExam('InventoryMatrix', { items, sections, tiers }), /<table/)
        assert.match(renderExam('StudioOutline', { config, sections, stocks: result.stocks }), /100/)
        assert.doesNotMatch(renderExam('Studio', { ...props, authenticated: true }), /id="tier-attempted"[^>]*disabled=/)
      }
      combinations++
      count += packet.count
    }
  }
  return { schools: hub.schools.length, combinations, questions: count }
}

function responses() {
  const question = {
    id: 3, points: 20, kind: 'multiple', stem: 'Which answers?', options: ['one', 'two', 'three', 'four'],
    sourceId: 'private-import:example', source: 'Synthetic source 2026 · 原题1', answer: 'AB', analysis: 'Test rationale',
  }
  const block = {
    kind: 'mc', title: 'Sample', sourceUrl: 'javascript:alert(1)', importId: 'i', source: 'Synthetic source 2026',
    questions: [{ ...question, stemHtml: '<img src="https://invalid.example/x" onerror="alert(1)"><strong>safe</strong>' }],
  }
  const html = renderExam('MixedBlock', { block, index: 1, answers: { 3: 'AC' } })
  assert.match(html, /data-import-source="".*原题1/)
  assert.match(html, /<strong>safe<\/strong>/)
  assert.doesNotMatch(html, /<img|onerror|javascript:|Test rationale/)
  assert.equal(occurrences(html, /checked=""/g), 2)
  const reviewed = renderExam('MixedQuestion', {
    question: { ...question, kind: 'indefinite' }, answers: { 3: 'C' }, review: true,
    result: { details: [{ id: 3, status: '待订正' }] },
  })
  assert.equal(occurrences(reviewed, /data-flow-multi="3" disabled=""/g), 4)
  assert.match(reviewed, /data-flow="retry-question"/)
  assert.match(reviewed, /Test rationale/)
  const retry = renderExam('RetryQuestion', { question })
  assert.equal(occurrences(retry, /name="choice"/g), 4)
  assert.doesNotMatch(retry, /Test rationale/)
  for (const kind of ['order', 'fill', 'writing', 'translation']) {
    const current = { ...question, kind, paragraphs: { A: 'First', B: 'Second' } }
    const view = renderExam('MixedQuestion', { question: current, answers: { 3: '<unfinished>' } })
    assert.match(view, /data-flow-answer="3"/)
    assert.match(view, /&lt;unfinished&gt;/)
    assert.doesNotMatch(view, /data-flow="to-essay"|<unfinished>/)
  }
  const local = renderExam('MixedQuestion', {
    question: { ...question, kind: 'writing' }, section: 'math-solution', manualScores: { 3: 12.5 }, pending: true, review: true,
  })
  assert.match(local, /data-flow-manual="3"[^>]*disabled=""[^>]*value="12.5"/)
  const legacy = { id: 'legacy', kind: 'written', schema: 1, blocks: [{ ...block, questions: [{ ...question, kind: 'mc', answer: 'A' }] }], count: 1 }
  const old = renderExam('Packet', { packet: legacy, answers: { 3: 'A' } })
  assert.equal(occurrences(old, /data-hub-question="3"/g), 4)
  assert.match(old, /data-hub="written-submit"/)
  assert.match(renderExam('LegacyBackup', { count: 4, date: '2026-01-02' }), /data-hub="download-legacy"/)
  const oral = { id: 'practice', kind: 'oral', schema: 1, count: 1, items: [{ id: 'task', prompt: 'Hello' }] }
  assert.match(renderExam('Packet', { packet: oral }), /href="#run\/practice\/0"/)
  const controls = renderExam('ExamControls', {
    current: '3', visible: ['3', '5'], mode: 'single', mobile: true, cardOpen: true, wrongOnly: true, canFilter: true,
    flags: new Set(['3']), answers: { 3: 'A' }, answered: 1, total: 4,
  })
  assert.match(controls, /data-exam-mode="split"[^>]*hidden=""/)
  assert.match(controls, /aria-controls="exam-card" aria-expanded="true"/)
  assert.match(controls, /第 3 题，已答，已标记/)
  assert.match(controls, /data-exam-action="wrong" aria-pressed="true"/)
  assert.match(controls, /第 5 题，未答/)
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const fixed = fixedPapers()
  const training = studios()
  responses()
  console.log('React exam views verified', { ...fixed, ...training })
}
