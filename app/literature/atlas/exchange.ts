import type { Entity, Relation, Source } from './network.ts'
import type { Crossing } from './documented-links.ts'
import { normalizeSearch } from '../world-literature.ts'

export const relationKey = (r: Pick<Relation, 'from' | 'to' | 'type'>) => JSON.stringify([r.from, r.to, r.type])

// The order follows the record, including translation → original. A country's
// name, the interface language and the language of a source cannot prove it.
export function exchangeIndex(nodes: Entity[], edges: Relation[], pairs: readonly Crossing[], sources: Source[]) {
  const byId = new Map(nodes.map(n => [n.id, n]))
  const bySource = new Map(sources.map(s => [s.id, s]))
  const explicit = new Map(pairs.map(([a,b,from,to,type]) => [relationKey({from,to,type}), [a,b]] as const))
  const language = (n: Entity) => n.kind === '作品' ? n.originalLanguage ?? n.language
    : n.kind === '译本' ? n.versionLanguage ?? n.language : undefined
  const entries = edges.flatMap(edge => {
    const left = byId.get(edge.from)!, right = byId.get(edge.to)!
    const [from, to] = explicit.get(relationKey(edge)) ?? [language(left), language(right)]
    if (!((from === 'ja' && to === 'zh') || (from === 'zh' && to === 'ja'))) return []
    const source = bySource.get(edge.source)!
    const text = normalizeSearch([left.name,left.alias,right.name,right.alias,edge.type,edge.locator,
      edge.evidence,source.title,source.editor,source.publisher].join(' '))
    return [{ from, edge, text }]
  })
  const exchangeTypes = [...new Set(entries.map(item => item.edge.type))]
  function query(params: URLSearchParams, pageSize: number) {
    const type = params.get('type'), from = params.get('lang')
    const page = Number(params.get('page') ?? '0')
    if (!Number.isSafeInteger(page) || page < 0 || page > 100000 ||
        (type && !exchangeTypes.includes(type)) || (from && from !== 'zh' && from !== 'ja'))
      throw Error('中日文献筛选条件无效')
    const words = normalizeSearch(params.get('q') ?? '').split(/\s+/).filter(Boolean)
    const matched = entries.filter(e => (!type || e.edge.type === type) &&
      (!from || e.from === from) && words.every(w => e.text.includes(w)))
    const offset = page * pageSize
    return { total: matched.length, records: matched.slice(offset, offset+pageSize), exchangeTypes }
  }
  return { query, total: entries.length, exchangeTypes }
}
