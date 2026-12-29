import { mainnetNodes, mainnetEdges, queryStars } from '../app/literature/atlas/star-domain.ts'
import { entities, relations } from '../app/literature/atlas/network.ts'
import { readingSelection } from '../app/literature/atlas/reading-selection.ts'
import { measureSelectedWorks } from '../app/literature/atlas/selection-metrics.ts'
import { entryArticles, featureArticle, passageParts } from '../app/literature/atlas/star-articles.ts'
import { editorial } from '../app/literature/atlas/star-index.ts'

const data = measureSelectedWorks(mainnetNodes, mainnetEdges)
const byId = new Map(mainnetNodes.map((n) => [n.id, n]))
const works = [...data.owners.keys()].map((id) => byId.get(id))
const countBy = (values, key) =>
  Object.fromEntries(
    Array.from(Map.groupBy(values, key), ([name, items]) => [name, items.length]).sort((a, b) => b[1] - a[1]),
  )
const ownersByLanguage = Map.groupBy(works, (n) => n.originalLanguage ?? n.language ?? '未记')
const authorCountsByLanguage = Object.fromEntries(
  [...ownersByLanguage]
    .map(([language, originals]) => [
      language,
      new Set(originals.flatMap((n) => [...data.owners.get(n.id)])).size,
    ])
    .sort((a, b) => b[1] - a[1]),
)
const translationTypes = new Set(['翻译', '译自', '主要参考译本', '选译收录'])
const connectionTypesByWork = [...data.owners.keys()].map((id) => [...(data.literaryTypes.get(id) ?? [])])
const translationCoverage = {
  withTranslation: connectionTypesByWork.filter((types) => types.some((type) => translationTypes.has(type)))
    .length,
  withOtherLiteraryConnection: connectionTypesByWork.filter((types) =>
    types.some((type) => !translationTypes.has(type)),
  ).length,
  translationOnly: connectionTypesByWork.filter(
    (types) => types.length > 0 && types.every((type) => translationTypes.has(type)),
  ).length,
}
const articleLinks = (entries) =>
  new Set(
    entries
      .flatMap((p) => passageParts(p))
      .filter((part) => typeof part !== 'string')
      .map((part) => part.id),
  ).size
const era = (work) => {
  const year = data.creditYears.get(work.id)
  if (year === undefined) return '署名关系未记年份'
  if (year < 1800) return '1800 年前'
  if (year < 1900) return '19 世纪'
  if (year < 2000) return '20 世纪'
  return '21 世纪'
}
// Count distinct, traversable neighbors separately from source records.
// A second citation for the same pair must not create a second destination.
function connectivity(nodes, edges) {
  const adjacent = new Map(nodes.map((n) => [n.id, new Set()]))
  for (const { from, to } of edges) {
    if (from === to) continue
    adjacent.get(from).add(to)
    adjacent.get(to).add(from)
  }
  const degrees = Array.from(adjacent.values(), (peers) => peers.size).sort((a, b) => a - b)
  const small = degrees.filter((x) => x < 3)
  const seen = new Set(),
    sizes = []
  for (const id of adjacent.keys()) {
    if (seen.has(id)) continue
    const queue = new Set([id])
    for (const n of queue) {
      seen.add(n)
      for (const peer of adjacent.get(n)) queue.add(peer)
    }
    sizes.push(queue.size)
  }
  return {
    nodes: nodes.length,
    records: edges.length,
    distinctPairs: degrees.reduce((s, x) => s + x, 0) / 2,
    medianNeighbors:
      (degrees[Math.floor((degrees.length - 1) / 2)] + degrees[Math.floor(degrees.length / 2)]) / 2,
    zeroToTwo: countBy(small, (n) => n),
    oneByKind: countBy(
      nodes.filter((n) => adjacent.get(n.id).size === 1),
      (n) => n.kind,
    ),
    components: sizes.length,
    largest: Math.max(...sizes),
    atMostFive: sizes.filter((x) => x <= 5).length,
  }
}
const firstPages = Object.fromEntries(
  queryStars(new URLSearchParams({ stars: 'overview' })).clusters.map(({ id: lang }) => {
    const hits = queryStars(new URLSearchParams({ stars: 'cluster', lang }))
    const ids = new Set(hits.nodes.map((n) => n.id))
    const internal = mainnetEdges.filter((e) => ids.has(e.from) && ids.has(e.to)).length
    return [lang, { members: hits.total, firstPage: ids.size, internalEdges: internal }]
  }),
)
const translationPairs = mainnetEdges
  .filter((e) => e.type === '译自')
  .flatMap(({ from, to }) => {
    const source = byId.get(to),
      target = byId.get(from)
    const a = source.originalLanguage ?? source.language,
      b = target.versionLanguage ?? target.language
    return a && b && a !== 'und' && b !== 'und' && a !== b ? [[a, b]] : []
  })
const accessByLanguage = Object.fromEntries(
  [...ownersByLanguage].map(([lang, items]) => [
    lang,
    {
      works: items.length,
      withoutLiteraryLink: items.filter((w) => !data.neighbors.has(w.id)).length,
      translationOnly: items.filter(
        (w) =>
          data.literaryTypes.has(w.id) &&
          [...data.literaryTypes.get(w.id)].every((t) => translationTypes.has(t)),
      ).length,
      multipleDestinations: items.filter((w) => data.neighbors.get(w.id)?.size >= 2).length,
    },
  ]),
)
const gapList = process.argv.includes('--gaps')
  ? [...ownersByLanguage].flatMap(([language, items]) =>
      items
        .filter((w) => !data.neighbors.has(w.id))
        .map((w) => ({
          language,
          id: w.id,
          title: w.name,
          authors: [...data.owners.get(w.id)].map((id) => byId.get(id).name),
          path: '/literature?' + new URLSearchParams({ star: w.id }) + '#stars',
        })),
    )
  : undefined
const reading = connectivity(mainnetNodes, mainnetEdges)
const sourced = relations.filter(
  (e) => !(editorial(e) || e.status.includes('待复核') || e.type === '目录署名'),
)
console.log(
  JSON.stringify(
    {
      fullCatalog: {
        workRecords: entities.filter((n) => n.kind === '作品').length,
        thereofQuotaExcludedSeriesParts: mainnetNodes.filter(
          (n) => n.kind === '作品' && !data.selectedWorks.has(n.id) && n.genre === '系列分部',
        ).length,
        evidencedFacts: new Set(sourced.map((e) => JSON.stringify([e.from, e.to, e.type]))).size,
      },
      readingGraph: {
        nodes: mainnetNodes.length,
        edges: mainnetEdges.length,
        weakComponents: reading.components,
        largestWeakComponent: reading.largest,
        byRelationType: countBy(mainnetEdges, (edge) => edge.type),
      },
      connectivity: {
        catalog: connectivity(entities, relations),
        reading,
        firstPages,
        accessByLanguage,
        gapList,
        crossLanguage: translationPairs.length,
        languagePairs: new Set(translationPairs.map((p) => [...p].sort().join('|'))).size,
        translationsByDirection: countBy(translationPairs, (p) => p.join('>')),
      },
      selection: data.summary,
      translationCoverage,
      creditedWorksByLanguage: countBy(works, (n) => n.originalLanguage ?? n.language ?? '未记'),
      creditedAuthorsByOriginalLanguage: authorCountsByLanguage,
      creditedWorksByGenre: countBy(works, (n) => n.genre ?? '未记'),
      creditedWorksByRecordedCreditEra: countBy(works, era),
      creditedAuthorsByRecordedRegion: countBy(
        [...data.creditedAuthors].map((id) => byId.get(id)),
        (n) => n.country || n.region || '未记',
      ),
      explicitReadingPicks: Object.fromEntries(
        Object.entries(readingSelection).map(([area, ids]) => [
          area,
          {
            worksInGraph: ids.filter((id) => data.selectedWorks.has(id)).length,
            creditedWorks: ids.filter((id) => data.owners.has(id)).length,
            withLiteraryConnection: ids.filter((id) => data.owners.has(id) && data.neighbors.has(id)).length,
          },
        ]),
      ),
      prose: {
        entries: Object.keys(entryArticles).length,
        directedParagraphLinks: Object.values(entryArticles).reduce(
          (sum, paragraphs) => sum + articleLinks(paragraphs),
          0,
        ),
        overviewLinks: articleLinks(featureArticle.flatMap((section) => section.paragraphs)),
      },
    },
    null,
    2,
  ),
)
