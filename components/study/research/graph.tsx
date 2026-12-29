import { useEffect, useRef, useState, type FormEvent } from 'react'
import type { GraphPage, Node as GraphNode } from '../../../lib/knowledge-graph/core.mjs'
import { latestRead, workspaceJSON, type WorkspaceRequest } from '../../../lib/workspace-request'
import { isList, isRecord } from '../../../lib/value-guards'
import { Association } from './association'
import { kinds, relations, colors, manual, graphHref } from './graph-links'

type GraphResult = GraphPage & { limits: Record<string, boolean>; version: string | null }
type Session = { request: WorkspaceRequest; current(): boolean }
const defaults = { q: '', kind: '', offset: 0, focus: '', relation: '', edgeOffset: 0, suggestionOffset: 0 }
type Query = typeof defaults
type Values = Record<string, unknown>
type Services = {
  data: GraphResult
  query: Query
  load(update: Partial<Query>, message?: string): void
  write(action: string, values: Values, update?: Partial<Query>): void
  associate(body: Values, signal: AbortSignal): Promise<unknown>
}
type State = { query: Query; message?: string; error?: string; data?: GraphResult }
const sources: Record<string, string> = {
  notes: '笔记', projects: '项目', resources: '自建资料', wrongRecords: '错题记录',
  wrongTags: '错题知识点', trainingRecords: '训练档案', trainingImports: '训练来源',
  studyPlanDays: '学习计划历史', studyTasks: '学习计划任务', examImports: '原始试卷',
  questionSets: '个人题库', researchRuns: '深度研究任务', humanities: '数字人文文本与成果',
}

function isPage(data: unknown): data is GraphResult {
  return isRecord(data) && isRecord(data.limits) && isList(data.nodes) && isList(data.suggestions) &&
    isList(data.dismissed) && isList(data.inactive) && (data.version === null || typeof data.version === 'string') &&
    (data.focus === null || (isRecord(data.focus) && isRecord(data.focus.node) &&
      isList(data.focus.edges) && isList(data.focus.neighbors)))
}
const problem = (error: unknown) => error instanceof Error ? error.message : '操作失败，请重试。'
function post(request: WorkspaceRequest, body: Values, signal: AbortSignal) {
  return workspaceJSON(request, '/api/knowledge-graph', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal,
  })
}

export function GraphWorkspace({ focus, services }: { focus: string; services: Session }) {
  const [state, setState] = useState<State>({ query: { ...defaults, focus } })
  const [reads] = useState(latestRead)
  const [busy, setBusy] = useState(false)
  const writing = useRef(false)
  const { query, data, message, error } = state
  useEffect(() => {
    const ticket = reads.begin()
    const params = new URLSearchParams()
    for (const [name, value] of Object.entries(query)) params.set(name, String(value))
    void workspaceJSON(services.request, '/api/knowledge-graph?' + params, { signal: ticket.signal })
      .then(value => {
        if (!ticket.current() || !services.current()) return
        if (!isPage(value)) throw Error('图谱数据不完整，请重新读取。')
        setState(previous => ({ ...previous, data: value }))
      }).catch(cause => {
        if (!ticket.current() || !services.current()) return
        if (isRecord(cause) && cause.status === 404 && query.focus)
          setState({ query: { ...query, focus: '', edgeOffset: 0 } })
        else setState({ query, error: problem(cause) })
      })
    return () => reads.cancel()
  }, [query, reads, services])

  function load(update: Partial<Query>, feedback?: string) {
    if (!services.current() || writing.current) return
    reads.cancel()
    setState({ query: { ...query, ...update }, message: feedback })
  }
  async function write(action: string, values: Values, update: Partial<Query> = {}) {
    if (writing.current || !data || !services.current()) return
    writing.current = true
    setBusy(true)
    const task = reads.begin()
    try {
      await post(services.request, { ...values, action, version: data.version }, task.signal)
      if (task.current() && services.current()) setState({ query: { ...query, ...update }, message: '已保存。' })
    } catch (cause) {
      if (task.current() && services.current()) setState({ query, data, message: problem(cause) })
    } finally {
      writing.current = false
      setBusy(false)
    }
  }
  const associate = (body: Values, signal: AbortSignal) => post(services.request, body, signal)
  return <>
    <section className="page-heading"><h1>知识图谱</h1><p>本人资料、笔记与研究关系</p></section>
    <section className="kg-workspace">
      {error ? <><p className="kg-alert" role="alert">{error}</p>
        <button type="button" className="btn secondary" data-kg-retry="" onClick={() => load({})}>重试</button></>
        : data ? <>
          <fieldset disabled={busy} style={{ display: 'contents' }} aria-label="图谱操作">
            <GraphBody data={data} query={query} load={load} write={write} associate={associate} />
          </fieldset>
          <p role="status" data-kg-message="">{busy ? '正在保存…' : message}</p>
        </> : <p role="status">读取私人图谱…</p>}
    </section>
  </>
}

function Options({ values, labels }: { values: string[]; labels: Record<string, string> }) {
  return <>{values.map(id => <option key={id} value={id}>{labels[id]}</option>)}</>
}
function fields(event: FormEvent<HTMLFormElement>) {
  event.preventDefault()
  return Object.fromEntries(new FormData(event.currentTarget))
}
function NodeButton({ node, services }: { node: GraphNode; services: Services }) {
  return <button className="kg-node" type="button" data-kg-node={node.id} aria-current={node.id === services.query.focus}
    onClick={() => services.load({ focus: node.id, edgeOffset: 0, relation: '' })}>
    <strong>{node.title}</strong><small>{kinds[node.kind]} · {node.source}</small>
  </button>
}

export function GraphBody(services: Services) {
  const { data, query, write, load } = services
  const limits = Object.keys(data.limits).filter(k => data.limits[k]).map(k => sources[k] || k)
  return <>
    <section className="kg-panel">
      <div className="kg-bar"><strong>{data.nodeCount} 个节点 · {data.edgeCount} 条关系</strong>
        <span className="kg-muted">仅本人可见。历史错题记录不代表当前能力。</span>
      </div>
      {!!limits.length && <p className="kg-alert">{limits.join('、')} 只展示部分记录，请在原模块查看其余内容。</p>}
      <form data-kg-search="" onSubmit={event => {
        const { q, kind } = fields(event)
        load({ q: String(q), kind: String(kind), offset: 0 })
      }}>
        <label>搜索资料、笔记或概念<input name="q" type="search" maxLength={200} defaultValue={query.q} /></label>
        <label>节点类别<select name="kind" defaultValue={query.kind}><option value="">全部节点</option>
          <Options labels={kinds} values={Object.keys(kinds)} />
        </select></label>
        <div className="kg-bar"><button className="btn primary">搜索</button>
          <button type="button" className="btn secondary" data-kg-reset=""
            onClick={() => load({ ...defaults, focus: query.focus })}>重置筛选</button>
        </div>
      </form>
    </section>
    <div className="kg-grid">
      <section className="kg-panel"><h2>节点索引</h2><p className="kg-muted">匹配 {data.total} 项</p>
        <div className="kg-list">
          {data.nodes.length ? data.nodes.map(node => <NodeButton key={node.id} node={node} services={services} />) :
            <p>没有匹配的节点。</p>}
        </div>
        <div className="kg-bar">
          {query.offset > 0 && <button className="btn secondary" data-kg-prev=""
            onClick={() => load({ offset: Math.max(0, query.offset - 40) })}>上一页</button>}
          {data.nextOffset !== null && <button className="btn secondary" data-kg-next=""
            onClick={() => load({ offset: data.nextOffset ?? 0 })}>下一页</button>}
        </div>
        <details open><summary>创建自定义概念</summary>
          <form data-kg-concept="" onSubmit={event => write('concept-create', fields(event))}>
            <label>名称<input name="title" required maxLength={200} /></label>
            <label>说明<textarea name="description" maxLength={1000} /></label>
            <button className="btn primary">创建概念</button>
          </form>
        </details>
      </section>
      <section className="kg-panel" data-kg-detail=""><Detail {...services} /></section>
    </div>
    <section className="kg-panel" data-kg-suggestions=""><Suggestions {...services} /></section>
  </>
}

type Focus = NonNullable<GraphPage['focus']>
function Diagram({ focus, load }: { focus: Focus; load: Services['load'] }) {
  const [zoom, setZoom] = useState(1)
  const [hidden, setHidden] = useState(false)
  const count = Math.max(1, focus.neighbors.length)
  const points = [focus.node, ...focus.neighbors].map((node, i) => {
    const angle = (i - 1) * 2 * Math.PI / count - Math.PI / 2
    return { node, x: 300 + (i ? 215 * Math.cos(angle) : 0), y: 210 + (i ? 155 * Math.sin(angle) : 0) }
  })
  const map = new Map(points.map(point => [point.node.id, point]))
  return <>
    <div className="kg-bar">
      <button className="btn secondary" data-kg-zoom-out="" aria-label="缩小图谱"
        onClick={() => setZoom(value => Math.max(.7, value - .2))}>−</button>
      <button className="btn secondary" data-kg-zoom-reset="" onClick={() => setZoom(1)}>重置缩放</button>
      <button className="btn secondary" data-kg-zoom-in="" aria-label="放大图谱"
        onClick={() => setZoom(value => Math.min(2, value + .2))}>＋</button>
      <button className="btn secondary" data-kg-list-toggle="" aria-expanded={!hidden}
        onClick={() => setHidden(value => !value)}>切换图谱/列表</button>
    </div>
    <div className="kg-svg" data-kg-svg="" hidden={hidden}>
      <svg viewBox="0 0 600 420" width={Math.round(zoom * 100) + '%'} role="group" aria-label="当前节点的局部知识图谱">
        {focus.edges.map(edge => {
          const a = map.get(edge.from)
          const b = map.get(edge.to)
          return a && b && <line key={edge.id} x1={a.x} y1={a.y} x2={b.x} y2={b.y}
            stroke={edge.manual ? '#aa8c4d' : '#a0aebd'} strokeWidth={1.5} strokeDasharray={edge.stale ? '5 4' : undefined} />
        })}
        {points.map(({ node, x, y }, index) => {
          const choose = () => load({ focus: node.id, relation: '', edgeOffset: 0 })
          const color = colors[node.kind] || '#426D9B'
          return <g key={node.id} role="button" tabIndex={0} aria-label={node.title} data-kg-svg-node={node.id}
            onClick={choose} onKeyDown={event => {
              if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); choose() }
            }}>
            <circle cx={x} cy={y} r={index ? 19 : 27} fill={color} fillOpacity={.2} stroke={color} strokeWidth={2} />
            <circle cx={x} cy={y} r={index ? 5 : 9} fill={color} />
            <text x={x} y={y + 32} fill="#193852" textAnchor="middle" fontSize={12}>
              {Array.from(node.title).slice(0, 12).join('')}
            </text>
            <title>{node.title}</title>
          </g>
        })}
      </svg>
    </div>
  </>
}

function Links({ focus, services }: { focus: Focus; services: Services }) {
  const { write } = services
  const nodes = new Map(focus.neighbors.map(node => [node.id, node]))
  return <div className="kg-edges">{focus.edges.length ? focus.edges.map(edge => {
    const outgoing = edge.from === focus.node.id
    const target = nodes.get(outgoing ? edge.to : edge.from)
    const term = (!edge.manual && edge.kind) || relations[edge.relation] || edge.relation
    const direction = edge.relation === 'related_to' ? '双向相关' : outgoing ? '当前节点 → 关联节点' : '关联节点 → 当前节点'
    const citation = !edge.manual && edge.citation
    return <article className="kg-edge" key={edge.id}>
      <span>{term} · {direction} · {edge.source}{edge.stale && ' · 来源版本变化，请复核'}</span>
      {target && <NodeButton node={target} services={services} />}
      {edge.note && <p>{edge.note}</p>}
      {citation && !edge.manual && <p>
        {/^https?:\/\//i.test(citation.url) ? <a href={citation.url}>{citation.title}</a> : citation.title} · {' '}
        {[citation.publisher, citation.year, citation.locator, edge.year && '事件 ' + edge.year].filter(Boolean).join(' · ')}
      </p>}
      {edge.manual && <details><summary>编辑或删除关系</summary>
        <form data-kg-edit-link={edge.id} className="kg-fields" onSubmit={event => {
          const { direction, relation, note } = fields(event)
          const reverse = direction === 'reverse'
          write('link-update', { id: edge.id, from: reverse ? edge.to : edge.from, to: reverse ? edge.from : edge.to, relation, note })
        }}>
          <label>关系<select name="relation" defaultValue={edge.relation}>
            <Options labels={relations} values={manual} />
          </select></label>
          <label>方向<select name="direction">
            <option value="same">保持原方向</option><option value="reverse">反转方向</option>
          </select></label>
          <label>说明 / 引用定位<textarea name="note" maxLength={1000} defaultValue={edge.note} /></label>
          <button className="btn secondary">保存关系</button>
        </form>
        <button className="btn secondary" data-kg-delete-link={edge.id}
          onClick={() => { if (confirm('删除这条人工关系？')) write('link-delete', { id: edge.id }) }}>删除关系</button>
      </details>}
    </article>
  }) : <p>没有当前筛选下的关系。</p>}</div>
}

function Detail(services: Services) {
  const { data, load, query, write } = services
  const focus = data.focus
  const linkForm = useRef<HTMLFormElement>(null)
  if (!focus) return <>
    <h2>知识网络</h2><p>选择一个节点，查看它的关系和来源。每条关系都标明资料出处或个人判断。</p>
    <p><a href="/literature">文学与研究资料</a> · <a href="/reading-notes">读书笔记</a> · <a href="#today">今日学习</a></p>
  </>
  const n = focus.node
  const href = graphHref(n)
  const targets = [...new Map([...data.nodes, ...focus.neighbors]
    .filter(node => node.id !== n.id).map(node => [node.id, node])).values()]
  const conceptId = n.kind === 'concept' ? JSON.parse(n.id.slice(n.id.indexOf(':') + 1))[0] : null
  return <>
    <h2>{n.title}</h2><p className="kg-muted">{kinds[n.kind]} · {n.source}</p>
    {n.detail && <p>{n.detail}</p>}{href && <p><a href={href}>打开原模块</a></p>}
    <Diagram focus={focus} load={load} />
    <label>关系类别<select data-kg-relation="" defaultValue={query.relation}
      onChange={event => load({ relation: event.currentTarget.value, edgeOffset: 0 })}>
      <option value="">全部关系</option><Options labels={relations} values={Object.keys(relations)} />
    </select></label>
    <p className="kg-muted">邻接关系 {focus.total} 条，本页最多 16 条。</p>
    <Links focus={focus} services={services} />
    <div className="kg-bar">
      {query.edgeOffset > 0 && <button className="btn secondary" data-kg-edge-prev=""
        onClick={() => load({ edgeOffset: Math.max(0, query.edgeOffset - 16) })}>上一组关系</button>}
      {focus.nextOffset !== null && <button className="btn secondary" data-kg-edge-next=""
        onClick={() => load({ edgeOffset: focus.nextOffset ?? 0 })}>下一组关系</button>}
    </div>
    <details open><summary>添加人工确认的关系</summary>
      <p className="kg-muted">先搜索目标节点，再从下方选择。请在引用时填写出处或定位。</p>
      {targets.length ? <form data-kg-link="" ref={linkForm}
        onSubmit={event => write('link-create', { ...fields(event), from: n.id })}>
        <label>目标节点<select name="to">{targets.map(t =>
          <option key={t.id} value={t.id}>{t.title} · {kinds[t.kind]}</option>)}</select></label>
        <label>关系<select name="relation"><Options labels={relations} values={manual} /></select></label>
        <label>说明 / 引用定位<textarea name="note" maxLength={1000} /></label>
        <button className="btn primary">保存关系</button>
      </form> : <p>请先搜索其他节点。</p>}
    </details>
    {conceptId && <details><summary>编辑自定义概念</summary>
      <form data-kg-edit-concept="" onSubmit={event => write('concept-update', { id: conceptId, ...fields(event) })}>
        <label>名称<input name="title" required maxLength={200} defaultValue={n.title} /></label>
        <label>说明<textarea name="description" maxLength={1000} defaultValue={n.detail} /></label>
        <button className="btn secondary">保存概念</button>
      </form>
      <button className="btn secondary" data-kg-delete-concept="" onClick={() => {
        if (confirm('删除概念及其人工关系？原始资料不受影响。'))
          write('concept-delete', { id: conceptId }, { focus: '', edgeOffset: 0 })
      }}>删除概念及人工关联</button>
    </details>}
    {n.kind === 'domain_entity' && <Association node={n} targets={targets.filter(t => t.kind === 'domain_entity')}
      send={services.associate} form={linkForm} />}
  </>
}

function Suggestions({ data, query, load, write }: Services) {
  function card(item: GraphPage['suggestions'][number], dismissed: boolean) {
    const button = (action: string, label: string) => <button type="button"
      className={'btn ' + (action === 'suggestion-confirm' ? 'primary' : 'secondary')}
      data-kg-suggestion={action} data-id={item.id}
      onClick={() => write(action, { id: item.id }, { suggestionOffset: 0 })}>{label}</button>
    return <article key={item.id} className="kg-edge">
      <strong>{item.fromTitle} ↔ {item.toTitle}</strong>
      <p>{item.reason}。可据此比较，传承、因果或支持关系仍需另行举证。</p>
      <div className="kg-bar">{dismissed ? button('suggestion-restore', '恢复建议') : <>
        {button('suggestion-confirm', '确认相关')}{button('suggestion-dismiss', '拒绝建议')}
      </>}</div>
    </article>
  }
  return <>
    <h2>待审核关联建议</h2>
    <p className="kg-muted">当前 {data.suggestionTotal} 条建议，已拒绝 {data.dismissedTotal} 条。
      {data.limitedSuggestions && '候选按主题与总数限制截断。'}</p>
    <div className="kg-edges">
      {data.suggestions.length ? data.suggestions.map(item => card(item, false)) : <p>本页暂无建议。</p>}
    </div>
    <details><summary>已拒绝的建议</summary>
      <div className="kg-edges">{data.dismissed.map(item => card(item, true))}</div>
    </details>
    <div className="kg-bar">
      {query.suggestionOffset > 0 && <button className="btn secondary" data-kg-sug-prev=""
        onClick={() => load({ suggestionOffset: Math.max(0, query.suggestionOffset - 12) })}>上一页建议</button>}
      {data.nextSuggestionOffset !== null && <button className="btn secondary" data-kg-sug-next=""
        onClick={() => load({ suggestionOffset: data.nextSuggestionOffset ?? 0 })}>下一页建议</button>}
    </div>
    <details><summary>来源失效的人工关系（{data.inactive.length}）</summary>
      <p className="kg-muted">来源已归档、删除或超出本次查询范围。旧标题和说明已隐藏，仍可删除人工关系。</p>
      {data.inactive.map(link => <div key={link.id} className="kg-edge">{relations[link.relation]} · 来源不可用{' '}
        <button className="btn secondary" data-kg-inactive={link.id} onClick={() => {
          if (confirm('删除这条来源不可用的人工关系？')) write('link-delete', { id: link.id })
        }}>删除关系</button>
      </div>)}
    </details>
  </>
}
