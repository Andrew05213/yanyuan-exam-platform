import type { Entity, Relation, Source } from './network.ts'
import { relatedEditions, editionLocation } from '../../../lib/humanities/editions.ts'

export type DocumentedRelation = Relation & {
  left: Entity
  right: Entity
  citation: Omit<Source, 'version' | 'accessedAt'> & { version?: string | null; accessedAt?: string | null }
  definition?: string
  when?: string
}

export function identityFields(edge: Relation) {
  return {
    entity: edge.from,
    recordTo: edge.to,
    recordType: edge.type,
    recordSource: edge.source,
    recordYear: edge.year === undefined ? 'unknown' : String(edge.year),
  }
}
export function recordHref(edge: Relation) {
  return '/literature?' + new URLSearchParams(identityFields(edge)) + '#relations'
}

// Neither direction of travel nor the order of texts in a modern bibliography
// implies the direction, date or extent of a historical influence.
export function walk<T extends Relation>(start: string, edges: T[], end: string) {
  let at = start
  const route = edges.map((edge) => {
    if (edge.from !== at && edge.to !== at) throw Error('路径不连续')
    const back = edge.from !== at
    at = back ? edge.from : edge.to
    return { edge, back }
  })
  if (at !== end) throw Error('路径终点不符')
  return route
}

export function provenance(edge: Relation) {
  if (['主题对读', '导读节点'].includes(edge.type))
    return {
      kind: '编辑选读',
      limit: '按主题或语种安排的阅读线索，不足以证明历史接触。',
    }
  if (edge.type === '目录署名' || edge.status.includes('待复核'))
    return {
      kind: '待核线索',
      limit: '请先核对原始记录，再引用具体事实。',
    }
  if (['文学影响', '思想影响', '形式借鉴'].includes(edge.type))
    return {
      kind: '影响主张',
      limit: '仅限出处所述范围。还需核对年代、可接触的版本与具体用例，并检查其他解释。',
    }
  if (['译自', '翻译', '译本版本', '译本书目', '主要参考译本', '选译收录', '翻译接受'].includes(edge.type))
    return {
      kind: '译介记录',
      limit:
        edge.type === '译自'
          ? '记录从译本指向原作。具体底本和逐句对应须另查。'
          : '请核对译者、版本和实际选段，区分书目记录与文本证据。',
    }
  if (['选本收录', '结集收录', '译篇收录', '附录收录'].includes(edge.type))
    return { kind: '编选记录', limit: '目录可证收录。共同入选无法证明作品间的借鉴或影响。' }
  if (['用典', '书中阅读', '书中评论', '列为参考', '提及篇目', '创作自述', '征引研究', '引用', '改编', '引入', '回应', '题献', '评论与推介', '阅读引介'].includes(edge.type))
    return {
      kind: '文本关联',
      limit: '请循出处核对原句、篇章和上下文。摘要不能代替原文引证。',
    }
  if (['自述亲近', '接受', '文学接受', '指导阅读', '文学交往', '赠阅', '交往'].includes(edge.type))
    return {
      kind: '阅读与交往',
      limit: '阅读、接触或致意的记录，尚需具体文本支持写作影响的判断。',
    }
  if (['审美对照', '同代并行', '思想关联', '形式关联', '流派关联'].includes(edge.type))
    return {
      kind: '研究对照',
      limit: '共同特征可用于比较。传播或接受需要独立证据。',
    }
  if (
    edge.status.includes('书目') ||
    ['创作', '传统署名', '编纂', '作序', '出版', '版本收录', '结集收录'].includes(edge.type)
  )
    return {
      kind: '署名与书目',
      limit: '只用于核对所载角色或版本信息。',
    }
  return { kind: '文献记录', limit: '按资料记载的具体关系理解，勿沿路径推断影响。' }
}

export function traceDates(edge: DocumentedRelation) {
  return { event: edge.when || String(edge.year ?? '未载'), source: edge.citation.year || '未载' }
}

export function editionLinks(ids: string[]) {
  const result = new Map<string, { href: string; label: string }>()
  for (const id of ids) {
    for (const pair of relatedEditions(id)) {
      for (const version of pair.versions.slice(1)) {
        if (pair.entity !== id && pair.versions[0].entity !== id && version.entity !== id) continue
        const href = editionLocation(pair.id, version.id)
        if (href)
          result.set(href, {
            href,
            label:
              '《' +
              pair.work +
              '》 · ' +
              version.credit +
              ' · ' +
              (version.fragments ? '对读节选' : '仅译本书目'),
          })
      }
    }
  }
  return [...result.values()]
}

export function traceText(
  records: DocumentedRelation[],
  role: string,
  judgment: string,
  limits: string,
  start = records[0]?.from,
) {
  let current = start
  const lines = records.map((e, index) => {
    const c = e.citation,
      dates = traceDates(e),
      scope = provenance(e)
    const reverse = e.to === current
    current = reverse ? e.from : e.to
    return [
      String(index + 1) + '. ' + e.left.name + ' — ' + e.type + ' → ' + e.right.name,
      (reverse ? '逆向查阅' : '顺向查阅') +
        ' · ' +
        scope.kind +
        ' · ' +
        e.status +
        ' · 关系年代 ' +
        dates.event +
        ' · 出处年代 ' +
        dates.source,
      e.evidence,
      scope.limit,
      [c.publisher, c.editor, c.title, c.version, e.locator || c.locator].filter(Boolean).join(' · '),
      c.url,
      e.referenceUrl,
      recordHref(e),
    ]
      .filter(Boolean)
      .join('\n')
  })
  return [
    '个人判断 · ' + role,
    judgment.trim(),
    '反例或限制 · ' + limits.trim(),
    '按查阅顺序列出，箭头保留资料记载方向。各条关系须单独核实，不沿路径推断因果。',
    ...lines,
  ].join('\n\n')
}
