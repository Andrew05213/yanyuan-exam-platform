'use client'
import { researchRequest } from '@/lib/research-session'
import { WorkspaceContext } from '../../../components/workspace-chrome'
import { useEffect, useState } from 'react'
import { entityHref, graphHref, readerHref } from './identity'
import { definitions, type Entity } from './network'
import { languageTrails, readingThemes } from './language-trails'
import { ProjectLink } from './project-link'
import { EditionLinks, PathReview, RelationEvidence, TraceNote } from './relation-view'
import { provenance, recordHref, type DocumentedRelation } from './relation-evidence'

type Snapshot = { focus: Entity; destination?: Entity; edges: DocumentedRelation[]; total: number }
const movementStarts = [
  ['romanticism', '浪漫主义'],
  ['symbolism', '法国象征主义'],
  ['imagism', '意象主义'],
  ['dada', '达达主义'],
  ['japan-naturalism', '日本自然主义'],
  ['shirakaba', '白桦派'],
]
const relationTypes = [
  ...Object.keys(definitions),
  '小说举例',
  '文学史归类',
  '理论阐述',
  '诗歌革新',
  '小说革新',
]
const recordFields = ['recordTo', 'recordSource', 'recordType', 'recordYear']
const defaultView = {
  id: 'author:tagore',
  target: '',
  type: '',
  since: '',
  direction: 'both',
  page: 0,
  record: '',
}
function currentView() {
  if (typeof window === 'undefined') return defaultView
  const q = new URLSearchParams(location.search),
    pairs = new URLSearchParams()
  for (const k of recordFields) for (const v of q.getAll(k)) pairs.append(k, v)
  const id = q.get('entity') || 'author:tagore'
  if (pairs.size)
    return {
      ...defaultView,
      id: q.getAll('entity').length === 1 ? q.get('entity') || 'invalid' : 'invalid',
      record: pairs.toString(),
    }
  return {
    id,
    target: q.get('relatedTo') || '',
    type: q.get('relationType') || '',
    since: q.get('since') || '',
    direction: q.get('direction') || 'both',
    page: Math.max(0, Number.parseInt(q.get('relationPage') || '0') || 0),
    record: '',
  }
}
function viewHref(v: typeof defaultView) {
  const q = new URLSearchParams({ entity: v.id })
  if (v.target) q.set('relatedTo', v.target)
  if (v.type) q.set('relationType', v.type)
  if (v.since) q.set('since', v.since)
  if (v.direction !== 'both') q.set('direction', v.direction)
  if (v.page) q.set('relationPage', String(v.page))
  return '/literature?' + q + '#relations'
}
export function Relations() {
  const [view, setView] = useState(currentView),
    [search, searchFor] = useState(''),
    [country, region] = useState('')
  const [result, show] = useState<{ query: string; data?: Snapshot; error?: string }>()
  const searchQuery = new URLSearchParams({ search, country }).toString()
  const [matches, recordHits] = useState<{ query: string; hits: Entity[]; error?: string }>()
  const hits = matches?.query === searchQuery ? matches.hits : []
  const searchError = matches?.query === searchQuery ? matches.error : ''
  const { id, target, type, since, page, direction, record } = view
  useEffect(() => {
    const sync = () => {
      if (location.hash === '#relations') setView(currentView())
    }
    window.addEventListener('popstate', sync)
    return () => window.removeEventListener('popstate', sync)
  }, [])
  const q = new URLSearchParams(record)
  q.set('id', id)
  if (!record) {
    q.set('target', target)
    q.set('type', type)
    q.set('since', since)
    q.set('direction', direction)
    q.set('page', String(page))
  }
  const query = q.toString()
  useEffect(() => {
    const ctrl = new AbortController()
    researchRequest('/api/literature/domain?' + searchQuery, {
      signal: ctrl.signal,
    })
      .then(async (r) => {
        if (!r.ok) throw Error()
        return r.json<{ nodes: Entity[] }>()
      })
      .then((d) => {
        if (!ctrl.signal.aborted) recordHits({ query: searchQuery, hits: d.nodes })
      })
      .catch(() => {
        if (!ctrl.signal.aborted)
          recordHits({ query: searchQuery, hits: [], error: '查找未完成，请调整条件或重试。' })
      })
    return () => ctrl.abort()
  }, [searchQuery])
  useEffect(() => {
    const ctrl = new AbortController()
    researchRequest('/api/literature/domain?' + query, { signal: ctrl.signal })
      .then(async (r) => {
        if (!r.ok) throw Error()
        return r.json<Snapshot>()
      })
      .then((data) => {
        if (!ctrl.signal.aborted) show({ query, data })
      })
      .catch(() => {
        if (!ctrl.signal.aborted)
          show({
            query,
            error: record ? '未能唯一定位此条记录，请重新核对出处。' : '未能读取关系，请检查实体与筛选条件。',
          })
      })
    return () => ctrl.abort()
  }, [query, record])
  const data = result?.query === query ? result.data : undefined
  const error = result?.query === query ? result.error : ''
  function change(patch: Partial<typeof view>, replace = false) {
    const next = { ...view, page: 0, record: '', ...patch }
    const href = viewHref(next)
    if (replace) history.replaceState(null, '', href)
    else if (location.pathname + location.search + location.hash !== href) history.pushState(null, '', href)
    setView(next)
  }
  function select(id: string) {
    change({ id, target: '' })
  }
  function openGuide(id: string) {
    region('')
    searchFor('')
    change({ ...defaultView, id })
  }
  const languageGuide = id.startsWith('guide:language:') ? id.slice('guide:language:'.length) : ''
  const themeGuide = id.startsWith('guide:theme:') ? id.slice('guide:theme:'.length) : ''
  return (
    <section data-domain className="atlas-detail-panel">
      <h2>文学关系网络</h2>
      <a href="/literature#stars">探索文学知识星图</a> ·{' '}
      <a href="/literature#transmission">查看思想传播路径</a>
      {record ? (
        <p>
          <a href={entityHref(id)}>返回起点的全部关系</a>
        </p>
      ) : (
        <>
          <div className="movement-starts">
            <label>
              按语种读文学脉络{' '}
              <select
                value={languageGuide}
                onChange={(e) => {
                  if (e.target.value) openGuide('guide:language:' + e.target.value)
                }}
              >
                <option value="" disabled>
                  选择语种
                </option>
                {languageTrails.map((trail) => (
                  <option key={trail.language} value={trail.language}>
                    {trail.label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              按主题跨语种对读{' '}
              <select
                value={themeGuide}
                onChange={(e) => {
                  if (e.target.value) openGuide('guide:theme:' + e.target.value)
                }}
              >
                <option value="" disabled>
                  选择主题
                </option>
                {readingThemes.map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <nav aria-label="文学脉络入口" className="movement-starts">
            {movementStarts.map(([key, label]) => (
              <button
                type="button"
                key={key}
                aria-pressed={id === 'school:' + key}
                onClick={() => openGuide('school:' + key)}
              >
                {label}
              </button>
            ))}
          </nav>
          <div className="relation-filter">
            <label>
              查找中文名、原名或作品
              <input maxLength={160} value={search} onChange={(e) => searchFor(e.target.value)} />
            </label>
            <label>
              国家或地区
              <input maxLength={100} value={country} onChange={(e) => region(e.target.value)} />
            </label>
          </div>
          {searchError && <p role="alert">{searchError}</p>}
          <p>
            {hits.map((n) => (
              <button key={n.id} onClick={() => select(n.id)}>
                {n.name}
              </button>
            ))}
          </p>
          <div className="relation-filter">
            <label>
              关系
              <select value={type} onChange={(e) => change({ type: e.target.value })}>
                <option value="">全部</option>
                {relationTypes.map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
            </label>
            <label>
              起始年份
              <input type="number" value={since} onChange={(e) => change({ since: e.target.value }, true)} />
            </label>
            <label>
              查阅方向
              <select
                data-relation-direction
                value={direction}
                onChange={(e) => change({ direction: e.target.value })}
              >
                <option value="both">双向查阅</option>
                <option value="out">只顺着记录箭头</option>
                <option value="in">只逆着记录箭头</option>
              </select>
            </label>
            <label>
              查询到搜索结果的路径
              <select value={target} onChange={(e) => change({ target: e.target.value })}>
                <option value="">只看相邻节点</option>
                {target && !hits.some((h) => h.id === target) && (
                  <option value={target}>{data?.destination?.name || target}</option>
                )}
                {hits
                  .filter((n) => n.id !== id)
                  .map((n) => (
                    <option value={n.id} key={n.id}>
                      {n.name} · {n.kind}
                    </option>
                  ))}
              </select>
            </label>
          </div>
          <p>箭头保留资料的记录方向。按关系年代筛选时，年代未载的条目不参与检索。</p>
        </>
      )}
      <h3>{data?.focus?.name}</h3>
      <p role="status">
        {error ||
          (!data
            ? '读取中…'
            : data.edges.length
              ? ''
              : target
                ? '六步内没有符合所选方向与条件的路径。'
                : '当前筛选下无记录')}
      </p>
      {data && (
        <>
          {data.focus.workId && (
            <p>
              <a href={readerHref(data.focus.workId)}>打开作品研习</a>
            </p>
          )}
          <p>
            <a href={graphHref(id)}>在私人图谱中查看和建立关联</a> ·{' '}
            <a href={'/humanities?' + new URLSearchParams({ entity: id })}>打开此实体的私人数字人文成果</a>
          </p>
          {!record && <EditionLinks ids={[id]} />}
          <WorkspaceContext kind="entity" id={id} />
          {(data.focus.kind === '流派' || languageGuide || themeGuide) &&
            !target &&
            !record &&
            data.edges.length > 0 && (
              <div className="movement-neighbors" aria-label="流派的相邻节点">
                {data.edges.map((r) => {
                  const peer = r.from === id ? r.right : r.left
                  return (
                    <button type="button" key={recordHref(r)} onClick={() => select(peer.id)}>
                      <small>
                        {peer.kind} · {r.type}
                      </small>
                      <strong>{peer.name}</strong>
                    </button>
                  )
                })}
              </div>
            )}
          {target && data.edges.length > 0 && <PathReview start={id} end={target} edges={data.edges} />}
          {data.edges.map((r) => (
            <article key={recordHref(r)} data-relation-row>
              <button onClick={() => select(r.from)}>{r.left.name}</button> — {r.type} →{' '}
              <button onClick={() => select(r.to)}>{r.right.name}</button>
              <details open={record ? true : undefined}>
                <summary>
                  {provenance(r).kind} · {r.status} · 查看依据
                </summary>
                <RelationEvidence edge={r} permalink={!record} />
              </details>
            </article>
          ))}
          {record && <TraceNote key={record} records={data.edges} />}
          {!target && !record && (
            <p>
              <button disabled={!page} onClick={() => change({ page: page - 1 })}>
                上一页
              </button>
              <button disabled={20 * (page + 1) >= data.total} onClick={() => change({ page: page + 1 })}>
                下一页
              </button>
            </p>
          )}
          {!record && <ProjectLink key={query} entity={data.focus} records={data.edges} />}
        </>
      )}
    </section>
  )
}
