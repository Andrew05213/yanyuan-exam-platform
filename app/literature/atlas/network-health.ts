import type { Entity, Relation, Source } from './network.ts'

type NodeId = Pick<Entity, 'id'>
type RecordEdge = Pick<Relation, 'from' | 'to' | 'type' | 'source' | 'status' | 'evidence' | 'locator' | 'review'> & {
  projected?: boolean
}
type Citation = Pick<Source, 'id' | 'url' | 'title' | 'locator'>

const present = (value?: string) => typeof value === 'string' && value.trim().length > 0
const ratio = (numerator: number, denominator: number) => denominator ? numerator / denominator : 0

// Check the stored address only. An offline audit cannot confirm that a
// publisher is online, a passage matches, or a historical claim is true.
function address(source: Citation) {
  if (!present(source.title) || !present(source.url)) return
  try {
    if (source.url.startsWith('https://')) {
      const url = new URL(source.url)
      if (url.hostname && !url.username && !url.password) return 'external'
    } else if (source.url.startsWith('/literature?')) {
      const url = new URL(source.url, 'https://atlas.invalid')
      if (url.searchParams.get('entity') || url.searchParams.get('work')) return 'internal'
    }
  } catch {
    return
  }
}

function topology(neighbors: Map<string, Set<string>>) {
  const degrees: number[] = []
  const seen = new Set<string>()
  let isolated = 0
  let singleNeighbor = 0
  let total = 0
  let components = 0
  let largestComponent = 0
  for (const [node, adjacent] of neighbors) {
    degrees.push(adjacent.size)
    total += adjacent.size
    if (adjacent.size === 0) isolated++
    if (adjacent.size === 1) singleNeighbor++
    if (seen.has(node)) continue

    // Traverse backwards and forwards. Count isolated vertices as components.
    components++
    const queue = [node]
    seen.add(node)
    for (let i = 0; i < queue.length; i++) {
      for (const next of neighbors.get(queue[i]) ?? []) {
        if (seen.has(next)) continue
        queue.push(next)
        seen.add(next)
      }
    }
    largestComponent = Math.max(largestComponent, queue.length)
  }
  degrees.sort((a, b) => a - b)
  const n = degrees.length
  const medianNeighbors = n ? (degrees[Math.floor((n - 1) / 2)] + degrees[Math.floor(n / 2)]) / 2 : 0
  return {
    neighborPairs: total / 2,
    isolated, singleNeighbor, medianNeighbors, meanNeighbors: ratio(total, n),
    components, largestComponent,
  }
}

// Supply the canonical relations, never search paths. A shared author or
// collection is a two-step walk, not a new direct relation between works.
export function measureNetworkHealth(
  nodes: readonly NodeId[],
  edges: readonly RecordEdge[],
  sources: readonly Citation[],
) {
  const neighbors = new Map<string, Set<string>>()
  for (const node of nodes) {
    if (!present(node.id) || neighbors.has(node.id)) throw Error('实体 ID 缺失或重复')
    neighbors.set(node.id, new Set())
  }
  const citations = new Map<string, { address: ReturnType<typeof address>; located: boolean }>()
  for (const source of sources) {
    if (!present(source.id) || citations.has(source.id)) throw Error('来源 ID 缺失或重复')
    citations.set(source.id, { address: address(source), located: present(source.locator) })
  }

  const distinct = new Set<string>()
  const eligible = new Set<string>()
  let records = 0
  let projections = 0
  let selfLoops = 0
  let sourced = 0
  let external = 0
  let located = 0
  let edgeLocated = 0
  let usableRecords = 0
  let editorial = 0
  let pending = 0
  let sourceChecked = 0
  for (const edge of edges) {
    if (edge.projected || /^同一?(?:作者|作家|选集)$/.test(edge.type)) {
      projections++
      continue
    }
    const left = neighbors.get(edge.from)
    const right = neighbors.get(edge.to)
    if (!left || !right || !present(edge.type)) throw Error('关系端点或类型无效')
    records++
    if (edge.from === edge.to) selfLoops++
    const guide = edge.type === '主题对读' || edge.type === '导读节点'
    const provisional = edge.type === '目录署名' || !present(edge.status) || edge.status.includes('待复核')
    if (guide) editorial++
    else if (provisional) pending++

    // Keep failed records in the denominator. Only documented, locatable
    // evidence contributes to the distinct graph and its connected components.
    const citation = citations.get(edge.source)
    if (!citation?.address) continue
    sourced++
    if (citation.address === 'external') external++
    if (present(edge.locator)) edgeLocated++
    else if (!citation.located) continue
    located++
    if (!present(edge.evidence)) continue
    usableRecords++
    const key = JSON.stringify([edge.from, edge.to, edge.type])
    distinct.add(key)
    if (!guide && !provisional && citation.address === 'external') {
      eligible.add(key)
      if (edge.review === 'source-checked') sourceChecked++
    }
    if (edge.from !== edge.to) {
      left.add(edge.to)
      right.add(edge.from)
    }
  }
  return {
    nodes: nodes.length, records, distinctRelations: distinct.size, ...topology(neighbors),
    meanDegree: ratio(2 * records, nodes.length),
    sourced, external, located, edgeLocated,
    sourceRate: ratio(sourced, records), locatorRate: ratio(located, records),
    usableRecords, editorial, pending, eligibleRelations: eligible.size, sourceChecked,
    selfLoops, projections,
  }
}

export type NetworkHealth = ReturnType<typeof measureNetworkHealth>

// Measured at #153 (38cca08). Retain raw counts so ratios need no rounding.
export const networkHealthBaseline = {
  catalog: {
    nodes: 7710, records: 10998, distinctRelations: 10974, neighborPairs: 10952,
    isolated: 1, singleNeighbor: 2531, medianNeighbors: 2, components: 207, largestComponent: 6481,
    sourced: 10998, external: 10873, located: 10998, edgeLocated: 10250,
    editorial: 82, pending: 189, eligibleRelations: 10715, sourceChecked: 10545,
  },
  mainnet: {
    nodes: 1251, records: 1324, distinctRelations: 1324, neighborPairs: 1324,
    isolated: 0, singleNeighbor: 470, medianNeighbors: 2, components: 150, largestComponent: 483,
    sourced: 1324, external: 1324, located: 1324, edgeLocated: 951,
    editorial: 0, pending: 0, eligibleRelations: 1324, sourceChecked: 1242,
  },
} as const
