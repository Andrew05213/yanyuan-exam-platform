// Exercise the same progress components and classic bridges as the browser.
// Server rendering is test-only. No real accounts, network calls or storage.
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

const require = createRequire(import.meta.url)
const wrangler = createRequire(require.resolve('wrangler'))
const { buildSync } = require(wrangler.resolve('esbuild'))
const root = fileURLToPath(new URL('../', import.meta.url))
const { text } = buildSync({
  absWorkingDir: root,
  stdin: {
    contents: "export * from './components/study/progress';export {buildLearningReport} from './lib/learning-report.ts'",
    resolveDir: root,
  },
  platform: 'node', bundle: true, packages: 'external', jsx: 'automatic', format: 'cjs', write: false,
}).outputFiles[0]
const entry = { exports: {} }
vm.runInNewContext(text, { require, module: entry, exports: entry.exports, URL })

export function renderProgress(name, props) {
  const component = typeof name === 'string' ? entry.exports[name] : name
  assert.equal(typeof component, 'function')
  return renderToStaticMarkup(createElement(component, props))
}

// Capture actual component calls from the controller. Render only when an
// assertion reads the view, avoiding hundreds of irrelevant SSR passes.
export function attachProgress(context) {
  const previous = context.StudyHome
  context.StudyProgress = entry.exports
  context.StudyHome = {
    ...previous,
    show(host, component, props) {
      if (!Object.values(entry.exports).includes(component)) return previous.show(host, component, props)
      host.progress = { component, props }
    },
  }
}
export function progressMarkup(host) {
  return renderProgress(host.progress.component, host.progress.props)
}

function richContent() {
  const formula = '<img src="math/1eb1f71dfbd3a79c.svg" style="width:13.167em;height:1em;position:fixed" alt="x &lt; y" onload="bad()">'
  const markup = renderProgress('RichText', {
    html: '<strong onclick="bad()">甲&amp;乙</strong><br><span style="color:red"><i>i</i><b>b</b><em>e</em><sup>2</sup><sub>3</sub></span>&#x6708;' +
      formula + '<img src="https://example.invalid/1.svg" alt="外图"><img src="math/../x.svg"><a href="javascript:bad()">链接</a>',
  })
  assert.match(markup, /<strong>甲&amp;乙<\/strong><br\/><span><i>i<\/i><b>b<\/b><em>e<\/em><sup>2<\/sup><sub>3<\/sub><\/span>月/)
  assert.match(markup, /class="formula" src="math\/1eb1f71dfbd3a79c.svg" alt="x &lt; y"/)
  assert.match(markup, /width:13.167em;height:1em/)
  assert.match(markup, /外图链接/)
  assert.doesNotMatch(markup, /javascript|example.invalid|onclick|onload|bad\(|position|color:red|\.\.\//i)
  assert.equal(renderProgress('RichText', { text: '<b>未标注</b>' }), '&lt;b&gt;未标注&lt;/b&gt;')
  assert.equal(renderProgress('Paragraphs', { text: '甲\n乙\n\n丙' }), '<p>甲<br/>乙</p><p>丙</p>')
  const bank = JSON.parse(readFileSync(new URL('../public/bank.json', import.meta.url), 'utf8'))
  const formulas = []
  JSON.stringify(bank, (key, value) => {
    if (typeof value === 'string' && value.includes('<img')) formulas.push(value)
    return value
  })
  assert.ok(formulas.length > 0)
  for (const html of formulas) {
    const expected = [...html.matchAll(/src="(math\/[a-f0-9]+\.svg)"/g)].map(match => match[1])
    const result = renderProgress('RichText', { html })
    assert.deepEqual([...result.matchAll(/src="(math\/[a-f0-9]+\.svg)"/g)].map(match => match[1]), expected)
  }
}

function reviews() {
  const entry = {
    qid: 2, selected: '首次所选', correct: 'AC',
    question: { id: 2, kind: 'multiple', answer: 'AC', stem: '<题干>', analysis: '参考解析', options: ['甲', '乙', '丙', '丁'] },
    context: { title: '原材料', text: '原文', sourceUrl: 'javascript:unsafe()' },
  }
  const fill = { qid: 3, selected: '上轮记录', correct: 'key', question: { kind: 'fill', stem: '补充', accepted: ['key'] } }
  const props = {
    id: 'set_1', snapshot: { entries: [entry, fill], packet: { title: '试卷' }, sourceAttemptId: 'attempt_1' },
    feedback: () => ({ method: ['方法'], learningPoints: ['词语'], optionAnalysis: '依据' }),
    redo: true, answers: { 2: 'BC' }, reflection: '<草稿>', warning: '未确认', pending: true,
    cloud: '另一设备', blocked: true, onAction() {},
  }
  const blind = renderProgress('MistakeRecord', props)
  assert.equal(blind.match(/type="checkbox"/g).length, 4)
  assert.equal(blind.match(/checked=""/g).length, 2)
  assert.match(blind, /data-redo-answer="3"/)
  assert.match(blind, /1 \/ 2 题已答/)
  assert.match(blind, /重试上次提交/)
  assert.match(blind, /另一设备/)
  assert.match(blind, /&lt;草稿&gt;/)
  assert.match(blind, /导出本机原件/)
  assert.doesNotMatch(blind, /首次所选|上轮记录|参考解析|参考答案|flow-error-choice|javascript:/)
  const analysis = renderProgress('MistakeRecord', { ...props, redo: false })
  assert.match(analysis, /#attempt\/attempt_1\/q\/2/)
  assert.match(analysis, /首次所选/)
  assert.match(analysis, /参考解析/)
  assert.match(analysis, /&lt;题干&gt;/)
  assert.doesNotMatch(analysis, /javascript:|data-redo-answer/)
  const original = renderProgress('ReviewReceipt', { title: '旧记录', parent: 'group', questions: [] })
  assert.match(original, /旧快照结构不足/)
  assert.match(original, /#mistake\/group\/redo/)
  assert.match(original, /id="review-file"/)
  const receipt = renderProgress('ReviewReceipt', {
    title: '复习记录', parent: 'group', summary: '答对 1 · 答错 0 · 未答 0',
    questions: [{ id: '3', q: fill.question, answer: 'key', outcome: '正确' }],
  })
  assert.match(receipt, /本轮作答 · key/)
  assert.match(receipt, /参考答案 · key/)
  assert.match(receipt, /class="review-summary"/)
  const guest = renderProgress('GuestCorrections', {
    packet: { id: 'guest', title: '游客试卷' }, missed: 2, signin: '/signin-with-chatgpt',
  })
  assert.match(guest, /#packet\/guest/)
  assert.doesNotMatch(guest, /#mistake\/|#saved/)
}

async function queue() {
  const date = '2026-01-02'
  const rows = [
    { id: 't1', kind: 'note-review', title: 'Note', sourceId: 'n', due: date, href: '/reading-notes#note/n' },
    { id: 't2', kind: 'error-review', title: '错题', sourceId: 'g', due: '2026-01-03', href: '#mistake/g' },
  ]
  const { visibleQueue } = entry.exports
  assert.equal(visibleQueue(rows, date, 'g', { kind: 'all', due: 'all', query: '' })[0].id, 't2')
  assert.equal(visibleQueue(rows, date, 'g', { kind: 'all', due: 'due', query: 'nOTe' })[0].id, 't1')
  assert.equal(visibleQueue(rows, date, 'g', { kind: 'note-review', due: 'future', query: '' }).length, 0)
  const body = { isConnected: true, querySelector() { return null } }
  const session = { userId: 'owner' }
  const ctx = {
    crypto, URLSearchParams, PublicApp: { session },
    StudySession: { current: () => true, request: async () => ({ ok: true, json: async () => ({ tags: [] }) }) },
    StudyPlanner: { sourceHref: row => row.href },
  }
  attachProgress(ctx)
  const source = readFileSync(new URL('../public/review-schedule.js', import.meta.url), 'utf8')
  const schedule = vm.runInNewContext(source + '\nReviewSchedule', ctx)
  const requests = []
  const planner = {
    serial: 1, tab: 'review', controller: new AbortController(), root: { querySelector: () => body },
    data: { candidates: rows, more: { errors: true }, today: date, date, reviewHistory: [] },
    reviewSource: 'g', mutate(action, params) { requests.push({ action, params }) },
  }
  schedule.render(planner, body)
  const props = body.progress.props
  const markup = progressMarkup(body)
  assert.match(markup, /data-review-target=""/)
  assert.match(markup, /#mistake\/g\/redo/)
  assert.match(markup, /\/reading-notes#note\/n/)
  assert.equal(markup.match(/data-review-reschedule=/g).length, 2)
  const past = renderProgress('ReviewQueue', { ...props, date: '2026-01-01' })
  assert.doesNotMatch(past, /data-review-reschedule=/)
  props.onReschedule('t2', '2026-01-05')
  props.onReschedule('t2', '2026-01-05')
  assert.equal(requests[0].action, 'reschedule')
  assert.equal(requests[0].params.reviewError, 'g')
  assert.equal(requests[0].params.requestId, requests[1].params.requestId)
  props.onReschedule('t1', '2026-01-06')
  assert.equal(requests[2].params.reviewNote, 'n')
  let pages = 0
  ctx.StudySession.request = async () => ({
    ok: true,
    json: async () => (++pages === 1 ? { date, items: [rows[1]], next: 40 } :
      { date, items: [{ ...rows[1], id: 't3', sourceId: 'extra' }], next: null }),
  })
  await props.onMore('error-review')
  assert.equal(pages, 2)
  assert.equal(body.progress.props.rows.length, 3)
  assert.equal(body.progress.props.more['error-review'], false)
  session.userId = 'other'
  props.onReschedule('t2', '2026-01-07')
  assert.equal(requests.length, 3)
}

function report() {
  const data = entry.exports.buildLearningReport([])
  const topic = {
    subject: '文学', tag: '物哀', uniqueWrong: 2, observations: 3,
    first: { answered: 2, correct: 0 }, repeat: { answered: 0, correct: 0 },
    sources: [{ id: 'paper', kind: 'written-attempt', qid: 7 }, { id: 'group', kind: 'error-set' }],
  }
  const props = {
    report: {
      ...data, tags: [topic], recordsUsed: 2, truncated: true,
      coverage: { recordLimit: 2000, byteLimit: 8000000, total: 3, outsideWindow: 1, skipped: 0 },
      studyReferences: [{ ...topic, materials: [{ id: 'genji', title: '源氏', href: '/literature?work=genji#reader' }] }],
    },
    date: () => '日期未记录',
  }
  const html = renderProgress('ReportWorkspace', props)
  assert.match(html, /#attempt\/paper\/q\/7/)
  assert.match(html, /#mistake\/group\/redo/)
  assert.match(html, /\/literature\?work=genji#reader/)
  assert.match(html, /报告仅覆盖部分档案/)
  assert.match(html, /data-report-action="practice"/)
  assert.match(html, /data-report-action="plan"/)
  assert.match(html, /人工 无有效评分/)
  assert.match(html, /口试与作文评分历史/)
  const training = renderProgress('ReportTraining', {
    ...topic, initialSchool: 'pku', schools: [{ id: 'pku', label: '样例', sections: [{ id: 'mc', label: '单选' }] }],
    tiers: [{ id: 'tier-1', label: '基础' }],
  })
  assert.match(training, /data-rp-preview=/)
  assert.match(training, /data-rp-repeat=/)
  assert.doesNotMatch(training, /确认生成专项训练卷/)
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  richContent()
  reviews()
  await queue()
  report()
  console.log('PASS: real progress components, formula allowlist, blind review, protected queue replay and report links.')
}
