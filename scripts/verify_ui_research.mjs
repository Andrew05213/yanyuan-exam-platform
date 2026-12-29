import assert from 'node:assert/strict'
import { renderView, studyViews } from './render-study-views.mjs'
import { appendPage, safeDestination, searchGroups } from '../lib/workspace-search.ts'
import { latestRead, workspaceJSON } from '../lib/workspace-request.ts'
import { blank, graph, pageGraph } from '../lib/knowledge-graph/core.mjs'
const research = studyViews('research')
const search = studyViews('search')
const origin = 'https://workspace.test'
const href = '/literature?work=foo#reader'
for (const bad of ['//external.test', '/\\external.test', '/a/..//external.test', 'javascript:alert(0)', null])
  assert.equal(safeDestination(bad, origin), null)
assert.equal(safeDestination(href, origin), href)
const item = { title: '<img onerror=alert(0)>', description: '出处', href, id: 'one' }
const page = searchGroups({ groups: [{ category: 'literature', items: [item], next: 15 }] })
const more = [{ ...page[0], items: [item, { ...item, id: 'two', href: '//external.test' }], next: null }]
const groups = appendPage(page, page[0], more)
assert.equal(groups[0].items.length, 2)
assert.throws(() => appendPage(page, page[0], page))
assert.throws(() => searchGroups({ groups: [{ ...page[0], category: 'constructor' }] }))
assert.throws(() => searchGroups({ groups: [{ ...page[0], items: [null] }] }))
const results = renderView(search.Results, { groups, origin })
assert.match(results, /&lt;img/)
assert.match(results, /href="\/literature\?work=foo#reader"/)
assert.doesNotMatch(results, /external\.test|<img|data-gs-more/)
const reads = latestRead()
const first = reads.begin()
const second = reads.begin()
assert.ok(first.signal.aborted && !first.current() && second.current())
reads.cancel()
assert.ok(second.signal.aborted && !second.current())
await assert.rejects(() => workspaceJSON(() => assert.fail(), 'https://other.test/api/global-search'))
await assert.rejects(() => workspaceJSON(async (path, init) => {
  assert.equal(init.cache, 'no-store')
  assert.equal(init.credentials, 'same-origin')
  return Response.json({ error: '需要重新核对' }, { status: 409 })
}, '/api/research-projects'), { status: 409, message: '需要重新核对' })

const pending = { action: 'create', title: '对读', question: '比较什么？', requestId: 'same-request' }
assert.equal(research.recoverCreation(JSON.stringify(pending)).pending.requestId, pending.requestId)
for (const raw of ['{', '{}', '{"action":"create","requestId":""}'])
  assert.equal(research.recoverCreation(raw).damaged, raw)
const project = { id: 'p', title: '版本比对', status: 'active', revision: 5, role: 'owner',
  question: '问题', members: [{ id: 'm', state: 'pending' }], milestones: [], links: [] }
const detail = role => renderView(research.ProjectDetail, {
  data: { project: { ...project, role }, notes: [], workbench: {} }, offset: 0, search: '',
  services: { current: () => true },
})
assert.match(detail('owner'), /data-project-workbench/)
assert.match(detail('owner'), /data-action="revoke"/)
assert.doesNotMatch(detail('collaborator'), /data-project-workbench|撤销|删除项目|保存项目信息/)
assert.doesNotMatch(detail('invited'), /我的关联笔记|问题|data-workspace-id|撤销/)
assert.match(detail('invited'), /接受邀请/)
const source = { id: 'text', kind: 'text', passage: 'p1', revision: 1 }
const data = {
  entities: [],
  sources: { [JSON.stringify(source)]: { href: '/humanities', citation: '底本', title: '原文' } },
  bench: { materials: [], review: [], draft: {}, reports: [], hypotheses: [{
    id: 'h', claim: '待证', confirmed: true, revision: '初稿',
    evidence: [{ id: 'e', source, side: 'counter', quote: '<测试>', reason: '有异文' }],
  }] },
  positions: { e: { status: 'exact', href: '/humanities?passage=p1', span: { start: 4, end: 7 } } },
}
const view = () => renderView(research.Workbench, { data, project, graph: '#knowledge-graph' })
assert.match(view(), /data-evidence-open/)
assert.match(view(), /已定位 · UTF-16 \[4, 7\)/)
assert.match(view(), /本人已确认/)
assert.doesNotMatch(view(), /<测试>/)
data.positions.e = { status: 'ambiguous', count: 2 }
assert.match(view(), /有 2 处可能匹配/)
assert.doesNotMatch(view(), /data-evidence-open|本人已确认/)
project.status = 'archived'
assert.doesNotMatch(view(), /data-bench="bench-plan"|移除此证据|data-archive=/)

const resource = { id: 'work', title: '<题名>', author: '某作者', era: '近代', theme: '', version: '1' }
const network = graph({ resources: [resource], notes: [], projects: [], weaknesses: [] }, blank())
const query = { focus: network.nodes.find(n => n.kind === 'resource').id }
const body = renderView(research.GraphBody, { data: { ...pageGraph(network, query), limits: {} }, query })
assert.match(body, /data-kg-svg-node/)
assert.match(body, /&lt;题名&gt;/)
assert.match(body, /data-kg-link/)
assert.doesNotMatch(body, /data-kg-edit-link|<题名>/)
console.log('PASS: scoped requests, stale reads, search paging and escaping, creation replay, membership, evidence locators and private graph.')
