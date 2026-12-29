import { renderStudy } from './render-study-test.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import { daySummary, preferred, summarizeLocal } from '../lib/study-agenda.ts'

const raw = {
  format: 2,
  answers: { 1: '甲', 2: '', 3: '   ', 4: 'PRIVATE_CONTENT' },
  pending: { receipt: 'PRIVATE_RECEIPT' },
  cloudSaved: true,
  updatedAt: 1,
  position: '4',
  count: 7,
  elapsedSeconds: 88.7,
  flags: ['3', '3', '4'],
}
const pending = summarizeLocal('paper-one', raw)
assert.deepEqual(pending, {
  id: 'paper-one',
  title: undefined,
  count: 7,
  answered: 2,
  flagged: 2,
  pending: true,
  selfReview: false,
  elapsedSeconds: 88,
  updatedAt: 1,
  position: 4,
})
assert.doesNotMatch(JSON.stringify(pending), /PRIVATE_/)
const fixture = (patch) => summarizeLocal('paper-two', { ...raw, pending: null, updatedAt: 2, ...patch })
assert.equal(preferred(pending, fixture({})), pending)
assert.equal(preferred(fixture({}), pending), pending)
assert.equal(fixture({ format: 20 }), null)
assert.equal(fixture({ cloudSaved: false }), null)
assert.equal(fixture({ answers: {}, flags: [], elapsedSeconds: 0 }), null)
assert.equal(fixture({ answers: {}, flags: ['3'], elapsedSeconds: 0 }).flagged, 1)
assert.equal(fixture({ position: 'x', mark: { revision: 1 } }).selfReview, true)
const date = '2026-12-30'
const tasks = [
  { id: 'a', status: 'done', minutes: 20, actualMinutes: 15 },
  { id: 'b', status: 'skipped', minutes: 15 },
  { id: 'c', status: 'partial', minutes: 10, actualMinutes: 3, title: '语文', href: '#packet/p' },
  { id: 'd', status: 'planned', minutes: 10, title: '口试', href: '//untrusted.invalid' },
  { id: 'e', status: 'planned', minutes: 15, title: '作文', href: '#essay/owner' },
]
const reviews = ['a', 'b', 'c', 'd', 'e'].map((id, i) => ({
  id,
  kind: 'error-review',
  due: i === 3 ? '2026-12-31' : date,
  href: i === 4 ? 'javascript:alert(1)' : '#mistake/' + id,
}))
const day = daySummary(date, tasks, reviews)
assert.deepEqual([day.total, day.done, day.skipped, day.open, day.minutes, day.planned], [5, 1, 1, 3, 18, 70])
assert.equal(day.reviews, 1)
assert.equal(day.reviewPath, '#mistake/c')
assert.deepEqual(
  day.next.map((t) => t.href),
  ['#packet/p', null, '#essay/owner'],
)
assert.equal(daySummary(date, [], []).total, 0)

const context = vm.createContext({
  PublicApp: { session: { authenticated: true, userId: 'alpha' } },
  Hub: { packet: null, fmt: String },
  escapeHTML: (v) => String(v).replaceAll('<', '&lt;').replaceAll('>', '&gt;'),
})
for (const name of ['study-agenda', 'workflow-app', 'today'])
  vm.runInContext(readFileSync('public/' + name + '.js', 'utf8'), context)
const StudyFlow = vm.runInContext('StudyFlow', context)
const opening = (data, local) =>
  renderStudy('Opening', { data, local, fmt: String, member: context.PublicApp.session.authenticated })
const values = new Map([
  [StudyFlow.draftKey('one'), JSON.stringify(raw)],
  [StudyFlow.draftKey('two'), JSON.stringify({ ...raw, pending: null, updatedAt: 19 })],
  ['yanyuan-draft-v1:beta:three', JSON.stringify({ ...raw, title: 'PRIVATE_B', updatedAt: 300 })],
])
context.localStorage = {
  length: values.size,
  key: (i) => [...values.keys()][i],
  getItem: (key) => values.get(key),
}
assert.equal(StudyFlow.latestDraft(null).id, 'one')
const fork = StudyFlow.draftKey('one') + ':conflict'
context.sessionStorage = {
  length: 1,
  key: () => fork,
  getItem: () => JSON.stringify({ ...raw, pending: null, updatedAt: 22, title: '本页' }),
}
assert.equal(StudyFlow.latestDraft(null).title, '本页')
assert.equal(StudyFlow.latestDraft(null).pending, false)
assert.match(opening(null, StudyFlow.latestDraft(null)), /冲突副本/)
context.sessionStorage = { length: 1, key: () => fork, getItem: () => '{bad' }
assert.equal(StudyFlow.latestDraft(null).id, 'two')
const html = opening(null, { ...pending, title: '<img src=x>' })
assert.match(html, /核对交卷回执/)
assert.match(html, /停在第 4 题/)
assert.match(html, /标记 2 题/)
assert.doesNotMatch(html, /<img|PRIVATE_/)
assert.match(opening({ resume: fixture({}) }, null), /云端草稿/)
assert.match(opening({ latestPacket: { id: 'ok', title: '卷' } }, null), /最近的训练卷/)
context.PublicApp.session.authenticated = false
assert.equal(StudyFlow.latestDraft(null), null)
assert.match(opening(null, null), /#library/)
const shortcuts = renderStudy('StudyPaths', {})
for (const target of ['studio', 'oral', 'saved', 'schools', 'exam-imports', 'mistakes', 'report']) {
  assert.ok(shortcuts.includes('href="#' + target + '"'))
}
assert.equal((shortcuts.match(/<article/g) || []).length, 3)
const research = renderStudy('WorkspaceLinks', {
  items: [
    ['today', '首页'],
    ['projects', '研究项目'],
    ['notes', '笔记'],
  ],
  current: 'notes',
})
assert.match(research, /href="\/#today"/)
assert.match(research, /href="\/#projects"/)
assert.match(research, /href="\/reading-notes" aria-current="page"/)
const agenda = renderStudy('Plan', { day: { ...day, truncated: true } })
assert.match(agenda, /完成 1\/5 项/)
assert.match(agenda, /href="#mistake\/c"/)
assert.match(agenda, /data-learn-jump="study-planner-root"/)
assert.doesNotMatch(agenda, /untrusted|javascript/i)
assert.match(renderStudy('Plan', { day: null }), /前往重试/)
const visits = []
const bridge = vm.runInContext('Today', context)
bridge.view = { plan: (row) => visits.push(row), leave: () => visits.push('leave') }
bridge.date = date
bridge.plan({ date: '2026-12-31', plan: { tasks }, candidates: reviews })
bridge.plan({ date, plan: { tasks }, candidates: reviews })
bridge.planFailed('2026-12-31')
bridge.planFailed(date)
bridge.leave()
bridge.plan({ date, plan: { tasks }, candidates: reviews })
assert.deepEqual(
  visits.map((row) => row?.total ?? row),
  [5, null, 'leave'],
)
assert.equal(bridge.date, null)
console.log(
  'PASS: real home rendering, pending receipt before later work, owner-only summaries, agenda states, unsafe links, time, draft position and flag counts.',
)

const ordered = daySummary(
  '2026-10-04',
  [],
  [
    { kind: 'error-review', due: '2026-10-03', href: '#mistake/newer' },
    { kind: 'error-review', due: '2026-10-01', href: '#mistake/older' },
  ],
)
assert.equal(ordered.reviews, 2)
assert.equal(ordered.reviewPath, '#mistake/older')

// A pre-format local draft may be resumed only if the current context owns it.
const legacy = { answers: { 1: 'A' } }
const latest = { id: 'recent', title: '最近一次' }
const recent = summarizeLocal('recent', legacy, latest)
assert.equal(recent.title, latest.title)
assert.deepEqual([recent.flagged, recent.elapsedSeconds, recent.count, recent.position], [0, 0, null, null])
assert.equal(summarizeLocal('other', legacy, latest), null)
const open = summarizeLocal('open', { ...legacy, title: '字'.repeat(200) }, latest, 'open')
assert.equal(open.title, '字'.repeat(180))
assert.equal(preferred(null, recent), recent)
assert.equal(preferred(recent, open), recent)
assert.equal(preferred(open, fixture({ updatedAt: 1 })).updatedAt, 1)
assert.equal(preferred(pending, fixture({ pending: {}, updatedAt: 3 })).updatedAt, 3)
assert.deepEqual(daySummary(date, null, { items: [] }), daySummary(date, [], []))
assert.deepEqual(daySummary(date, [null, { status: 'planned', minutes: -1 }], false).next,
  [{ title: '学习任务', status: '待完成', minutes: 0, href: null }])
