import { documented } from '../app/literature/atlas/documented-links.ts'
import { queryStars } from '../app/literature/atlas/star-domain.ts'
import { relationKey } from '../app/literature/atlas/exchange.ts'
import { withEvidence } from '../app/literature/atlas/network.ts'
import { recordHref, provenance } from '../app/literature/atlas/relation-evidence.ts'

const filter = process.argv[2]
if (process.argv.length > 3 || (filter && filter !== '--exchange'))
  throw Error('Usage: node scripts/report-literary-exchange.mjs [--exchange]')
const newRecords = new Set(documented.map(relationKey))
const directions = new Map()
const records = []
for(let page = 0; ; page++) {
  const { edges, total } = queryStars(new URLSearchParams({ stars: 'exchange', page }))
  for (const edge of edges) directions.set(relationKey(edge), edge.fromLanguage === 'ja' ? '日→中' : '中→日')
  records.push(...edges)
  if (records.length >= total) break
  if (!edges.length) throw Error('Missing exchange page')
}

function row(fields) {
  const quoted = fields.map(value => {
    const clean = String(value ?? '').replace(/[\r\n]+/g, ' ').replaceAll('"', '""')
    return '"' + (/^\s*[=+@-]/.test(clean) ? "'" : '') + clean + '"'
  })
  process.stdout.write(quoted.join(',') + '\r\n')
}
process.stdout.write('\uFEFF')
row(['批次','中日方向','起点','关系','终点','依据','篇章或目录定位','出处','出版者或机构','来源年份','版本',
  '出处链接','辅助核对链接','核对状态','引用边界','起点编号','终点编号','来源编号','站内证据路径'])
for (const edge of filter ? records : documented.map(e => withEvidence(e))) {
  const key = relationKey(edge)
  const { left, right, citation } = edge
  row([newRecords.has(key) ? '本次增补' : '原有记录', directions.get(key), left.name, edge.type, right.name,
    edge.evidence, edge.locator || citation.locator, citation.title, citation.publisher, citation.year,
    citation.version, citation.url, edge.referenceUrl, edge.status, provenance(edge).limit,
    edge.from, edge.to, edge.source, recordHref(edge)])
}
