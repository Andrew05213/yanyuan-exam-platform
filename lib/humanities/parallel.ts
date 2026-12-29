// Stable, input-only method. No locale-specific segmentation, model calls,
// dates or browser state participate in the repeatable part of a reading.
import { passages } from './statistics.ts'
import type { ComparisonDocument } from './comparison.ts'
export const parallelMethod = 'parallel-literal/1' as const
export const decisions = ['pending', 'suggested', 'confirmed', 'no-equivalent', 'omission'] as const
export type Decision = (typeof decisions)[number]
export type ReadingMode = 'cross-language' | 'translation-versions' | 'editions'
export type ReadingRole = 'support' | 'counter' | 'background'
export type VersionPin = { id: string; revision: number; digest: string }
export type ReadingText = ComparisonDocument & {
  metadata: { editionRef?: { version: string; rights: string; reference: string; checkedOn: string } }
}
export type Choice = { ids: string[]; state: Decision }
export type ReadingGroup = { source: string[]; first: Choice; second?: Choice; note: string }
export type QuoteInput = {
  side: number
  passage: string
  start: number
  quote: string
  role: ReadingRole
  comment: string
}
export type Protocol = {
  version: 1
  mode: ReadingMode
  workTitle: string
  question: string
  hypothesis: string
  selection: string
  limits: string
  groups: ReadingGroup[]
  terms: string[]
  scope: 'selected' | 'whole'
  evidence: QuoteInput[]
  note: string
}
type Part = ReturnType<typeof passages>[number]
export const pin = (doc: VersionPin) => ({ id: doc.id, revision: doc.revision, digest: doc.digest })
export function exactPin(a: VersionPin, b: VersionPin) {
  return a.id === b.id && a.revision === b.revision && a.digest === b.digest
}
function valid(value: unknown, max: number, label: string, required = true) {
  if (
    typeof value !== 'string' ||
    value.length > max ||
    (required && !value.trim()) ||
    /[\ud800-\udfff]/u.test(value)
  )
    throw Error(label + '无效或超过 ' + max + ' 字。')
  return value
}
const boundary = (s: string, n: number) =>
  n === 0 || n === s.length || !(s.charCodeAt(n) >= 0xdc00 && s.charCodeAt(n) <= 0xdfff)
function acceptedPin(doc: ReadingText) {
  if (
    !doc ||
    !/^[A-Za-z0-9_-]{1,100}$/.test(valid(doc.id, 100, '文本编号')) ||
    !Number.isSafeInteger(doc.revision) ||
    doc.revision < 1 ||
    !/^[a-f0-9]{64}$/.test(valid(doc.digest, 64, '文本摘要'))
  )
    throw Error('文本版本不完整。')
  valid(doc.body, 32000, '原文')
  const m = doc.metadata
  if (!m || !['zh', 'ja', 'en'].includes(m.language)) throw Error('请先核对所有文本语种。')
  const e = m.editionRef
  const edition = e
    ? {
        version: valid(e.version, 120, '书目版本'),
        rights: valid(e.rights, 500, '权利记录'),
        reference: valid(e.reference, 600, '书目来源'),
        checkedOn: valid(e.checkedOn, 40, '核对日期'),
      }
    : undefined
  return {
    ...pin(doc),
    language: m.language,
    title: valid(m.title, 180, '标题'),
    author: valid(m.author, 180, '作者', false),
    translator: valid(m.translator ?? '', 180, '译者', false),
    source: valid(m.source, 500, '来源'),
    ...(edition ? { edition } : {}),
  }
}
export function validateMode(documents: ReadingText[], mode: ReadingMode) {
  if (
    !['cross-language', 'translation-versions', 'editions'].includes(mode) ||
    documents.length !== (mode === 'translation-versions' ? 3 : 2)
  )
    throw Error('请选择与研究方式一致的文本数量。')
  const refs = documents.map(acceptedPin)
  if (new Set(refs.map((d) => d.id + '@' + d.revision)).size !== refs.length) throw Error('请选择不同版本。')
  const [a, b, c] = refs.map((d) => d.language)
  if ((mode === 'editions') !== (a === b) || (c && b !== c)) throw Error('请核对原文和对照版本的语种。')
  return refs
}
// Exact offsets are UTF-16 offsets into the immutable body. They remain
// compatible with textareas, API literary evidence and the original reader.
export function anchor(
  doc: ReadingText,
  passage: string,
  start: number,
  quote: string,
  parts = passages(doc.body),
) {
  const p = parts.find((row) => row.id === passage)
  valid(quote, 1200, '引文')
  const end = start + quote.length,
    body = doc.body
  if (
    !p ||
    !Number.isSafeInteger(start) ||
    start < p.start ||
    end > p.start + p.text.length ||
    !boundary(body, start) ||
    !boundary(body, end) ||
    body.slice(start, end) !== quote
  )
    throw Error('引文与原段位置不符。请回原文重新选取。')
  let left = Math.max(0, start - 32),
    right = Math.min(body.length, end + 32)
  if (!boundary(body, left)) left--
  if (!boundary(body, right)) right++
  return {
    ...pin(doc),
    passage,
    start,
    end,
    quote,
    prefix: body.slice(left, start),
    suffix: body.slice(end, right),
  }
}
export type QuoteAnchor = ReturnType<typeof anchor>
export function locateQuote(doc: ReadingText, quote: string, limit = 20) {
  valid(quote, 1200, '引文')
  const candidates: QuoteAnchor[] = []
  let count = 0
  for (const p of passages(doc.body)) {
    let start = 0
    while ((start = p.text.indexOf(quote, start)) !== -1) {
      count++
      if (candidates.length < limit) candidates.push(anchor(doc, p.id, p.start + start, quote, [p]))
      start++ // include overlapping candidates so ambiguity is never hidden
    }
  }
  return { candidates, count }
}
export function reviewAnchor(value: QuoteAnchor, doc: ReadingText) {
  if (doc.id !== value.id) return { state: 'other' as const, candidates: [], count: 0 }
  if (exactPin(value, doc)) {
    try {
      const match = anchor(doc, value.passage, value.start, value.quote)
      if (value.end === match.end && match.prefix === value.prefix && match.suffix === value.suffix)
        return { state: 'exact' as const, candidates: [match], count: 1 }
    } catch {}
    return { state: 'invalid' as const, candidates: [], count: 0 }
  }
  const match = locateQuote(doc, value.quote)
  return {
    state:
      match.count === 1
        ? ('candidate' as const)
        : match.count
          ? ('ambiguous' as const)
          : ('missing' as const),
    ...match,
  }
}

function compareParts(parts: Part[], ids: unknown, visited: Set<string>, allowEmpty: boolean) {
  if (!Array.isArray(ids) || ids.length > 24 || (!allowEmpty && !ids.length))
    throw Error('每侧每组最多 24 段，原文不得留空。')
  let last = -1
  const rows = ids.map((id) => {
    if (typeof id !== 'string' || !/^p[1-9][0-9]{0,4}$/.test(id)) throw Error('无效段号。')
    const index = Number(id.slice(1)) - 1
    const part = parts[index]
    if (!part || part.id !== id) throw Error('所选段落不存在。')
    if (visited.has(id) || index <= last) throw Error('同一版本每段只能使用一次，组内按段号排列。')
    visited.add(id)
    last = index
    return part
  })
  return rows
}
function literal(parts: Part[], term: string) {
  let count = 0
  const hits: { passage: string; start: number; end: number }[] = []
  for (const p of parts) {
    let next = 0
    while ((next = p.text.indexOf(term, next)) >= 0) {
      count++
      const start = p.start + next
      if (hits.length < 20) hits.push({ passage: p.id, start, end: start + term.length })
      next += term.length
    }
  }
  return { term, count, hits, truncated: count > hits.length }
}

export function parallelReading(documents: ReadingText[], input: Protocol) {
  if (!input || input.version !== 1 || !Array.isArray(documents)) throw Error('无法识别对读记录版本。')
  const refs = validateMode(documents, input.mode)
  const paragraphs = documents.map((doc) => passages(doc.body))
  const used = documents.map(() => new Set<string>())
  if (!Array.isArray(input.groups) || !input.groups.length || input.groups.length > 60)
    throw Error('每次记录 1 到 60 组，可从任意段开始。')
  let prior = -1
  const groups = input.groups.map((g, i) => {
    const source = compareParts(paragraphs[0], g?.source, used[0], false)
    if (source[0].start <= prior) throw Error('请按原文顺序整理分组。')
    prior = source.at(-1)!.start
    const note = valid(g.note, 600, '第 ' + (i + 1) + ' 组说明', false)
    const target = (c: Choice | undefined, side: number): Choice => {
      if (!c || !decisions.includes(c.state)) throw Error('对照状态无效。')
      const parts = compareParts(paragraphs[side], c.ids, used[side], true)
      if (!!parts.length !== (c.state === 'confirmed' || c.state === 'suggested'))
        throw Error('有对应段时请标为建议或已核实，空缺时请标注原因。')
      if ((c.state === 'no-equivalent' || c.state === 'omission') && !note.trim())
        throw Error('请写明判断无对应或缺译的依据。')
      if (c.state === 'omission' && input.mode === 'editions')
        throw Error('同语种异本请记录无对应段及具体异文。')
      return { ids: parts.map((p) => p.id), state: c.state }
    }
    if (documents.length === 2 && g.second !== undefined) throw Error('未选择第二份对照文本。')
    return {
      source: source.map((p) => p.id),
      first: target(g.first, 1),
      ...(documents[2] ? { second: target(g.second, 2) } : {}),
      note,
    }
  })
  if (
    !Array.isArray(input.terms) ||
    input.terms.length > 12 ||
    new Set(input.terms).size !== input.terms.length
  )
    throw Error('最多填写 12 个不同的检索词。')
  const terms = input.terms.map((t) => {
    if (/[\r\n]/.test(valid(t, 80, '检索词'))) throw Error('每个检索词限一行。')
    return t
  })
  if (!['selected', 'whole'].includes(input.scope)) throw Error('请选择统计范围。')
  if (!Array.isArray(input.evidence) || input.evidence.length > 60) throw Error('每次最多标记 60 条引文。')
  const evidence = input.evidence.map((item) => {
    if (
      !item ||
      !Number.isSafeInteger(item.side) ||
      !used[item.side]?.has(item.passage) ||
      !['support', 'counter', 'background'].includes(item.role)
    )
      throw Error('引文需来自选中的段落并说明用途。')
    const fixed = anchor(documents[item.side], item.passage, item.start, item.quote, paragraphs[item.side])
    return { ...fixed, side: item.side, role: item.role, comment: valid(item.comment, 1000, '引文说明') }
  })
  const protocol: Protocol = {
    version: 1,
    mode: input.mode,
    workTitle: valid(input.workTitle, 180, '作品或课题'),
    question: valid(input.question, 600, '研究问题'),
    hypothesis: valid(input.hypothesis, 1000, '假设', false),
    selection: valid(input.selection, 1000, '选材理由'),
    limits: valid(input.limits, 1200, '限制', false),
    groups,
    terms,
    scope: input.scope,
    evidence: evidence.map(({ side, passage, start, quote, role, comment }) => ({
      side,
      passage,
      start,
      quote,
      role,
      comment,
    })),
    note: valid(input.note, 4000, '阶段记录', false),
  }
  const results = refs.map((ref, i) => {
    const parts = paragraphs[i],
      selected = parts.filter((p) => used[i].has(p.id))
    const scope = input.scope === 'whole' ? parts : selected
    const characters = scope.reduce((n, p) => n + Array.from(p.text).length, 0)
    const metrics = terms.map((t) => literal(scope, t))
    return {
      ...ref,
      paragraphCount: parts.length,
      selected: selected.length,
      measured: scope.length,
      characters,
      metrics,
    }
  })
  const status = documents.slice(1).map((_, i) => {
    const values = groups.map((g) => (i ? g.second! : g.first).state)
    return Object.fromEntries(
      decisions.map((state) => [state, values.filter((v) => v === state).length]),
    ) as Record<Decision, number>
  })
  return { algorithm: parallelMethod, protocol, documents: results, status, evidence }
}
export type ParallelReading = ReturnType<typeof parallelReading>
