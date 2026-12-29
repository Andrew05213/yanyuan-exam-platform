import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

// Exercise the actual classic entry points and render their TSX props.
// The fixtures hold no credentials, browser storage, network or recording provider.
const require = createRequire(import.meta.url)
const wrangler = createRequire(require.resolve('wrangler'))
const { buildSync } = require(wrangler.resolve('esbuild'))
const { text } = buildSync({
  absWorkingDir: fileURLToPath(new URL('../', import.meta.url)),
  entryPoints: ['components/study/feedback/index.tsx'],
  bundle: true,
  platform: 'node',
  packages: 'external',
  format: 'cjs',
  jsx: 'automatic',
  write: false,
}).outputFiles[0]
const entry = { exports: {} }
vm.runInNewContext(text, { require, module: entry, exports: entry.exports })
const views = entry.exports
const render = (view, props) => renderToStaticMarkup(createElement(view, props))
const read = (name) => readFileSync(new URL('../public/' + name, import.meta.url), 'utf8')
const data = JSON.parse(read('schools.json'))
const materials = JSON.parse(read('workflows.json'))
const school = data.schools.find((s) => s.id === 'pku')
const nodes = new Map()
const $ = (name) => {
  if (!nodes.has(name)) nodes.set(name, { value: '', textContent: '', focus() {}, dispatchEvent() {} })
  return nodes.get(name)
}
const screen = $('#screen')
const session = { userId: '', authenticated: false }
const downloads = []
const Hub = {
  data, routeToken: 1, school: school.id, answers: {},
  schoolById: (id) => data.schools.find((s) => s.id === id),
  schoolLabel: (s) => s.short,
  languageFor: () => school.defaultLanguageId,
  typesFor: () => Object.keys(data.types),
  fmt: (seconds) => String(seconds),
  dateText: String,
  safeUrl: (url) => url?.startsWith('https://') ? url : '',
  timer: { remaining: 45, hideSource: true },
  download: (...args) => downloads.push(args),
}
const flow = { data: materials, manualScores: {}, aiGrades: {} }
const context = vm.createContext({
  $, Hub, Event, URLSearchParams, StudyFlow: flow,
  StudyHome: {
    show(node, view, props) {
      node.props = props
      node.output = render(view, props)
    },
    clear(node) { node.props = null; node.output = '' },
  },
  StudyFeedback: views,
  PublicApp: { session, signin: () => '/signin-with-chatgpt?return_to=writing' },
  StudySession: { current: () => session.authenticated },
  document: { querySelector: $, querySelectorAll: () => [] },
  WorkflowEngine: { countWords: (value) => value.split(/\s+/).filter(Boolean).length },
  EssayDraft: { display() {}, changed() {} },
  location: { hash: '#oral' },
  toast() {},
})
for (const file of ['hub-engine', 'ai-grading', 'oral-audio-analysis', 'oral-workspace',
  'essay-review', 'essay-photos', 'writing-workspace', 'writing']) {
  vm.runInContext(read(file + '.js'), context, { filename: file + '.js' })
}
const { grade, oral, audio, writing, review } = vm.runInContext(
  '({grade: AIGrading, oral: OralWorkspace, audio: OralAudioAnalysis, writing: WritingUI, review: EssayReview})',
  context,
)

// Guests can take a public exercise, retain edits only for its material, and download their work.
writing.renderGuest()
assert.match(screen.output, /guest-writing-answer/)
assert.doesNotMatch(screen.output, /essay-photo-files|data-ai-grade|essay-review-json/)
assert.match(screen.output, /id="guest-writing-download" disabled/)
screen.props.onAnswer('<draft>')
screen.props.onChoice('translation', 0)
assert.equal(screen.props.answer, '')
assert.match(screen.output, /展开参考译文/)
screen.props.onChoice('writing', 0)
assert.equal(screen.props.answer, '<draft>')
assert.match(screen.output, /&lt;draft&gt;/)
screen.props.onDownload(screen.props.answer)
assert.match(downloads[0][1], /我的作答：\n<draft>$/)
assert.ok(downloads[0][1].startsWith(materials.writings[0].questions[0].stem))

oral.bank()
assert.equal(screen.props.cards.length, 18)
assert.match(screen.output, /id="hub-oral-results"/)
const first = screen.props.cards[0]
const link = '#task/' + school.id + '/' + first.id + '/' + school.defaultLanguageId
assert.ok(screen.output.includes('href="' + link + '"'))
screen.props.onMore()
assert.equal(screen.props.cards.length, Math.min(36, screen.props.count))
assert.equal(screen.props.schoolId, school.id)
$('#hub-oral-school').value = screen.props.schoolId
$('#hub-oral-level').value = 'all'
$('#hub-oral-type').value = 'all'
$('#oral-time').value = '0'
$('#hub-oral-query').value = 'missing-fixture-7ea134'
oral.filter()
assert.match(screen.output, /没有符合条件的任务/)
assert.match(screen.output, /data-hub="random-task" disabled/)
screen.props.onReset()
assert.equal(screen.props.cards.length, 18)

const item = { ...first, type: 'zh-en', text: '<reading>', source: { url: 'javascript:alert(1)' } }
const draft = Hub.draft = {
  item, targetLanguageId: school.defaultLanguageId, literatureWorkId: 'work_1',
  answer: 'test', reflection: '<notes>', nextStep: '', audioId: 'asset&A',
}
oral.task(item, school.id, null, draft, null, true)
assert.match(screen.output, /访客练习/)
assert.match(screen.output, /data-hub="attempt-export"/)
assert.doesNotMatch(screen.output, /<audio|oral-analysis-consent|data-ai-grade|javascript:|asset&amp;A|save-attempt/)
assert.match(screen.output, /&lt;reading&gt;/)
assert.match(screen.output, /href="\/literature\?work=work_1#reader"/)
assert.match(screen.output, /参考译文/)
assert.match(screen.output, /id="hub-hide-source"[^>]*checked/)

session.userId = 'learner'
session.authenticated = true
grade.enabled = true
const assessment = {
  answer: draft.answer,
  assessment: { score: 0, summary: '<criterion>', criteria: [
    { name: 'Test', score: 0, max: 20, reason: 'Explanation', evidence: '<quote>', improvement: 'Try again' },
  ] },
}
draft.aiAssessment = assessment
oral.task(item, school.id, { packetId: 'run1', index: 0, total: 2 }, draft, 0, false)
assert.match(screen.output, /id="hub-oral-player"[^>]*src="\/api\/oral-audio\?id=asset%26A"/)
assert.match(screen.output, /id="oral-analysis-consent"/)
assert.match(screen.output, /data-audio-analyze="" disabled/)
assert.match(screen.output, /href="#run\/run1\/1"/)
assert.match(screen.output, /历史录入分数 0 \/ 100/)
assert.match(screen.output, /&lt;quote&gt;/)
const oralPanel = screen.props.grade
let updates = 0
const unsubscribe = oralPanel.subscribe(() => updates++)
draft.answerNeedsReview = true
grade.buttons()
assert.equal(updates, 1)
assert.match(render(views.GradePanel, oralPanel), /data-ai-grade="oral"[^>]*disabled/)
assert.doesNotMatch(render(views.GradePanel, oralPanel), /ai-grading-result/)
unsubscribe()
draft.answerNeedsReview = false
draft.answer = 'changed answer'
grade.buttons()
assert.equal(updates, 1)
assert.doesNotMatch(render(views.GradePanel, oralPanel), /ai-grading-result/)

flow.aiGrades.q = assessment
flow.manualScores.q = 0
Hub.answers.q = assessment.answer
const mixed = grade.props('translation', { score: 0, maxScore: 8, questionId: 'q', assessment })
assert.match(render(views.GradePanel, mixed), /历史录入分数：0 \/ 8/)
assert.match(render(views.GradePanel, mixed), /AI 评分 0 \/ 100/)
delete flow.aiGrades.q
delete flow.manualScores.q
Hub.answers.q = 'new'
grade.buttons()
assert.doesNotMatch(render(views.GradePanel, mixed), /ai-grading-result|ai-grading-history/)
Hub.answers.q = assessment.answer
grade.buttons()
assert.doesNotMatch(render(views.GradePanel, mixed), /ai-grading-result|ai-grading-history/)

const result = $('#oral-analysis-result')
const feedback = {
  confidence: 'medium', transcript: '<voice>', summary: 'Record', score: 0,
  dimensions: [{ name: 'Test', score: 0, reason: 'Reason', evidence: [
    { words: '<yes>', observation: 'A', advice: 'B', startSeconds: 0, endSeconds: 1 },
    { words: 'untimed', observation: 'C', advice: 'D' },
  ] }],
}
const metrics = { durationSeconds: 2, wordsPerMinute: null }
audio.show({ status: 'succeeded', result: { audioId: draft.audioId, feedback, metrics, scope: 'Test' } })
assert.match(result.output, /&lt;voice&gt;/)
assert.match(result.output, /data-audio-seek="0"/)
assert.match(result.output, /无可靠时间定位/)
assert.doesNotMatch(result.output, /英文语速/)
const player = $('#hub-oral-player')
player.play = async () => {}
result.props.onSeek(0)
assert.equal(player.currentTime, 0)
draft.audioId = 'other'
result.props.onSeek(1)
result.props.onTranscript()
assert.equal(player.currentTime, 0)
assert.equal($('#hub-answer').value, '')
audio.show({ status: 'succeeded', result: { audioId: 'asset&A', feedback, metrics } })
assert.equal(audio.transcript, null)
assert.equal(result.output, '')
assert.match(result.textContent, /旧录音/)
audio.show({ status: 'succeeded', result: { feedback: { pronunciation: '<legacy>' }, metrics } })
assert.match(result.output, /历史声音反馈/)
assert.match(result.output, /&lt;legacy&gt;/)

writing.draft = { ...writing.blank(), originalText: '<essay>', selfReview: { notes: '<note>', next: 'goal' } }
writing.renderEditor()
assert.match(screen.output, /&lt;essay&gt;/)
assert.match(screen.output, /&lt;note&gt;/)
assert.match(screen.output, /id="essay-confirm"/)
assert.match(screen.output, /id="essay-review-json"/)
assert.match(screen.output, /id="essay-topic"/)
assert.equal((screen.output.match(/<optgroup/g) || []).length, 2)
assert.match($('#essay-photos').output, /上传原稿照片/)
const image = { id: 'page&1', filename: '<file>', ocrLines: [{ text: '<line>' }] }
writing.draft.images = [image]
writing.showImages(true)
assert.match($('#essay-photos').output, /&lt;line&gt;/)
assert.match($('#essay-photos').output, /attachments\?id=page%261/)
assert.match($('#essay-photos').output, /data-flow="undo-photo"/)
assert.match(render(views.PhotoCrop, { image }), /data-crop-apply="" disabled/)
const preview = render(views.StagedPhotos, {
  items: [{ id: 'test', src: 'https://invalid.example/private', name: '<private>', mime: 'image/png' }],
  busy: false, uploading: false, retry: false, replace: false,
})
assert.doesNotMatch(preview, /invalid.example/)
assert.match(preview, /&lt;private&gt;/)

const firstReview = {
  total: null, summary: '<first>', dimensions: [], priorities: [], sentences: [], paragraphs: [],
  vocabulary: [], optimizedText: '',
}
writing.draft.firstReview = firstReview
writing.renderEditor()
assert.doesNotMatch(screen.output, /id="essay-original"[^>]*readOnly/i)
assert.doesNotMatch($('#essay-photos').output, /essay-crop-select|remove-essay-image|undo-photo/)
const latestReview = { ...firstReview, total: 0, summary: '<second>' }
Object.assign(writing.draft, { textConfirmed: true, latestReview, reviews: [firstReview, latestReview] })
writing.renderEditor()
assert.match(screen.output, /id="essay-original"[^>]*readOnly/i)
assert.match(screen.output, /首次 暂评/)
assert.match(screen.output, /本次 0\/100/)
assert.match(screen.output, /&lt;first&gt;/)
assert.match(screen.output, /&lt;second&gt;/)
assert.match(screen.output, /data-flow="duplicate-essay"/)
assert.match(screen.output, /data-flow="essay-plan"/)

// A late file read cannot replace a new editor, even for the same revision.
writing.record = { id: 'essay', revision: 1 }
let resolve
const file = { size: 100, text: () => new Promise((done) => { resolve = done }) }
review.file(writing, { files: [file], value: 'review.json' })
nodes.set('#essay-review-json', { value: '' })
resolve('stale')
await new Promise((done) => setImmediate(done))
assert.equal($('#essay-review-json').value, '')

session.userId = 'next'
grade.buttons()
assert.doesNotMatch(render(views.GradePanel, oralPanel), /data-ai-grade|ai-grading-result/)
console.log('PASS: React oral bank, guest and saved tasks, transcript and score invalidation, writing, OCR and review history.')
