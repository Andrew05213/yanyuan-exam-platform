import { exportParallel } from '../humanities/parallel-action'
import {
  purposes,
  checkedSpan,
  evidenceHref,
  locate,
  purpose,
  quoteChoices,
  quoteText,
  type QuoteSource as Source,
  type Mark,
  type Purpose,
} from './proof'
import { textDigest } from '../humanities/parallel-bundle'
import { storage } from '../../db/store'
import { domainEntity, entities } from '../../app/literature/atlas/network'
import { readLibrary } from '../references/store'
import { citation } from '../references/core.mjs'
import { passages } from '../humanities/statistics'
import { humanitiesGraph } from '../humanities/graph-source'
import { digest } from '../research-assistant-contract'
import { AccessError } from '../user-access'
import type { Report } from '../research-results/core.mjs'

type Db = ReturnType<typeof storage>
export const kinds = ['reference', 'note', 'text', 'analysis', 'entity', 'ai', 'report'] as const
export type Kind = (typeof kinds)[number]
export type Pointer = { kind: Kind; id: string; revision?: number; passage?: string }
type Review = {
  source: Pointer
  version: string
  view: string
  locator: string
  relevance: string
  evaluation: string
}
type Evidence = {
  id: string
  source: Pointer
  version: string
  side: Purpose
  quote: string
  span?: Mark
  reading?: Dependency & { index: number }
  locator: string
  reason: string
}
type Hypothesis = { id: string; claim: string; revision: string; confirmed: boolean; evidence: Evidence[] }
type Dependency = { source: Pointer; version: string }
type Archived = {
  id: string
  at: string
  report: Report
  links: { title: string; href: string }[]
  manifest?: { schema: 1; sources: Dependency[] }
}
type Bench = {
  materials?: Pointer[]
  entities?: string[]
  theme: string
  purpose: string
  plan: string
  progress: string
  review: Review[]
  hypotheses: Hypothesis[]
  draft: { background: string; method: string; limitations: string; conclusion: string }
  reports: Archived[]
}
type Project = {
  id: string
  ownerId: string
  status: string
  revision: number
  title: string
  question: string
  description: string
  workbench?: Bench
}

export const blank = (): Bench => ({
  theme: '',
  purpose: '',
  plan: '',
  progress: '',
  review: [],
  hypotheses: [],
  draft: { background: '', method: '', limitations: '', conclusion: '' },
  reports: [],
})
const invalid = (message: string) => new AccessError(message, 400)
const missing = () => new AccessError('来源不存在或无权访问。', 404)
function str(v: unknown, max: number, required = false) {
  if (typeof v !== 'string' || v.length > max || v.includes('\0') || (required && !v.trim()))
    throw invalid('请检查字段长度及必填内容。')
  return v.trim()
}
const noteHref = (id: string) => '/reading-notes#note/' + encodeURIComponent(id)
const graphHref = (id: string) =>
  '/?kgFocus=' + encodeURIComponent('project:' + JSON.stringify([id])) + '#knowledge-graph'
export function ref(v: unknown): Pointer {
  if (!v || typeof v !== 'object') throw invalid('请选择来源。')
  const r = v as Partial<Pointer>
  if (!r.kind || !kinds.includes(r.kind) || typeof r.id !== 'string' || !r.id || r.id.length > 200)
    throw invalid('来源编号无效。')
  if (r.kind !== 'entity' && !/^[\w-]{1,100}$/.test(r.id)) throw invalid('来源编号无效。')
  if (r.kind === 'text') {
    if (
      !Number.isSafeInteger(r.revision) ||
      r.revision! < 1 ||
      typeof r.passage !== 'string' ||
      !/^p[1-9]\d{0,4}$/.test(r.passage)
    )
      throw invalid('请填写文本版本和原文段落，如 p1。')
    return { kind: r.kind, id: r.id, revision: r.revision, passage: r.passage }
  }
  return { kind: r.kind, id: r.id }
}
export function sourceResolver(db: Db, owner: string) {
  const reads = new Map<string, Promise<Source>>()
  let refs: ReturnType<typeof readLibrary> | undefined
  return (ptr: Pointer) => {
    const key = JSON.stringify(ptr)
    let promise = reads.get(key)
    if (!promise) {
      promise = resolveSource(db, owner, ptr, () => (refs ??= readLibrary(db, owner)))
      reads.set(key, promise)
    }
    return promise
  }
}
async function resolveSource(
  db: Db,
  owner: string,
  ptr: Pointer,
  references: () => ReturnType<typeof readLibrary>,
): Promise<Source> {
  const wrap = async (
    title: string,
    details: string,
    href: string,
    text: string,
    rev: unknown,
    canQuote: boolean,
    ai = false,
  ): Promise<Source> => ({
    title,
    citation: details,
    href,
    text,
    version: await digest([ptr, title, rev, text]),
    canQuote,
    ai,
  })
  if (ptr.kind === 'entity') {
    const e = domainEntity(ptr.id)
    if (!e) throw missing()
    return wrap(
      e.name,
      e.alias,
      '/literature?' + new URLSearchParams({ entity: e.id }) + '#relations',
      '',
      e,
      false,
    )
  }
  if (ptr.kind === 'reference') {
    const r = (await references()).state.items.find((r) => r.id === ptr.id)
    if (!r) throw missing()
    return wrap(
      r.title,
      citation(r, 'source'),
      '/?openReference=' + encodeURIComponent(r.id) + '#references',
      '',
      r.revision,
      false,
    )
  }
  if (ptr.kind === 'note') {
    const n = await db
      .prepare(
        "SELECT title,content,revision,locator FROM entries WHERE user_id=? AND id=? AND folder='active'",
      )
      .bind(owner, ptr.id)
      .first<{ title: string; content: string; revision: number; locator: string | null }>()
    if (!n) throw missing()
    return {
      ...(await wrap(
        n.title,
        '私人笔记 · v' + n.revision + (n.locator ? ' · ' + n.locator : ''),
        noteHref(ptr.id),
        n.content,
        n.revision,
        true,
      )),
      revision: n.revision,
      digest: await textDigest(n.content),
    }
  }
  if (ptr.kind === 'text') {
    const n = await db
      .prepare(
        'SELECT v.metadata,v.digest,c.body FROM dh_text_versions v JOIN dh_content c USING(user_id,digest) WHERE v.user_id=? AND v.text_id=? AND v.revision=?',
      )
      .bind(owner, ptr.id, ptr.revision)
      .first<{ metadata: string; digest: string; body: string }>()
    if (!n) throw missing()
    const p = passages(n.body).find((p) => p.id === ptr.passage)
    if (!p) throw missing()
    const m = JSON.parse(n.metadata)
    if ((await textDigest(n.body)) !== n.digest) throw missing()
    return {
      ...(await wrap(
        m.title,
        [m.author, m.source, 'v' + ptr.revision, ptr.passage, p.chapter].filter(Boolean).join(' · '),
        '/humanities?' + new URLSearchParams({ id: ptr.id, revision: String(ptr.revision), passage: p.id }),
        p.text,
        n.digest,
        true,
      )),
      offset: p.start,
      digest: n.digest,
      revision: ptr.revision,
    }
  }
  if (ptr.kind === 'analysis') {
    // A pinned source may predate both the graph's 100 runs and its 300 versions.
    const result = await db
      .prepare(
        "SELECT id,text_id,revision,kind,created_at,result FROM dh_analyses WHERE user_id=? AND id=? AND kind IN ('statistics','literary-review','comparison')",
      )
      .bind(owner, ptr.id)
      .first<{
        id: string
        text_id: string
        revision: number
        kind: string
        created_at: string
        result: string
      }>()
    if (!result) throw missing()
    const comparison = result.kind === 'comparison'
    const saved = comparison ? JSON.parse(result.result) : null
    const parallel = saved?.algorithm === 'parallel-literal/1'
    const primary = { id: result.text_id, revision: result.revision }
    const pins = comparison ? (parallel ? saved.reading?.documents : saved?.documents) : [primary]
    if (
      !Array.isArray(pins) ||
      (comparison && ![2, 3].includes(pins.length)) ||
      pins[0]?.id !== primary.id ||
      pins[0]?.revision !== primary.revision
    )
      throw missing()
    const documents: { id: string; revision: number }[] = []
    let primaryTitle = ''
    for (const pin of pins) {
      if (
        !pin ||
        typeof pin.id !== 'string' ||
        !/^[\w-]{1,100}$/.test(pin.id) ||
        !Number.isSafeInteger(pin.revision)
      )
        throw missing()
      const row = await db
        .prepare(
          "SELECT json_extract(v.metadata,'$.title') AS title,v.digest,c.body FROM dh_text_versions v JOIN dh_content c USING(user_id,digest) WHERE v.user_id=? AND v.text_id=? AND v.revision=?",
        )
        .bind(owner, pin.id, pin.revision)
        .first<{ title: string; digest: string; body: string }>()
      if (
        !row ||
        typeof row.title !== 'string' ||
        !row.title.trim() ||
        (comparison && row.digest !== pin.digest) ||
        (await textDigest(row.body)) !== row.digest
      )
        throw missing()
      if (!documents.length) primaryTitle = row.title.trim().slice(0, 200)
      documents.push({ id: pin.id, revision: pin.revision })
    }
    if (parallel) {
      if (saved.digest !== (await textDigest(JSON.stringify(saved.reading)))) throw missing()
      return wrap(
        saved.reading.protocol.workTitle,
        result.created_at +
          ' · ' +
          saved.algorithm +
          ' · ' +
          saved.reading.protocol.groups.length +
          ' 组 · ' +
          saved.digest,
        '/humanities?run=' + encodeURIComponent(ptr.id),
        '',
        [saved.digest, result.created_at],
        false,
      )
    }
    // Keep the exact archived graph shape and key order for existing source versions.
    const names: Record<string, string> = {
      statistics: '词频与关键词',
      'literary-review': '个人文学解读',
      comparison: '跨语言比较',
    }
    const title = typeof saved?.workTitle === 'string' ? saved.workTitle.trim().slice(0, 200) : ''
    const run = {
      id: result.id,
      textId: primary.id,
      revision: primary.revision,
      kind: result.kind,
      title: title || primaryTitle + ' · ' + names[result.kind],
      createdAt: result.created_at,
      documents,
    }
    return wrap(
      run.title,
      run.createdAt + ' · 数字人文成果',
      '/humanities?run=' + encodeURIComponent(run.id),
      '',
      run,
      false,
    )
  }
  if (ptr.kind === 'report') {
    const found = await archivedReport(db, owner, ptr.id)
    if (!found) throw missing()
    return wrap(
      found.report.title,
      '本人归档报告 · ' + found.at.slice(0, 10),
      '/?' + new URLSearchParams({ openProject: found.projectId, openReport: ptr.id }) + '#projects',
      '',
      found.at,
      false,
    )
  }
  const run = await db
    .prepare('SELECT version,payload FROM private_research_runs WHERE user_id=? AND id=?')
    .bind(owner, ptr.id)
    .first<{ payload: string; version: string }>()
  if (!run) throw missing()
  const record = JSON.parse(run.payload)
  return wrap(
    record.title,
    'AI 研究任务 · 建议待人工复核',
    '/?openResearch=' + encodeURIComponent(ptr.id) + '#deep-research',
    '',
    run.version,
    false,
    true,
  )
}

async function archivedReport(db: Db, owner: string, id: string) {
  const row = await db
    .prepare(
      "SELECT p.id AS projectId,r.value AS record FROM research_projects p,json_each(p.payload,'$.workbench.reports') r WHERE p.owner_id=? AND p.status!='deleted' AND json_extract(r.value,'$.id')=? LIMIT 1",
    )
    .bind(owner, id)
    .first<{ projectId: string; record: string }>()
  if (!row) return null
  return { ...(JSON.parse(row.record) as Archived), projectId: row.projectId }
}

export async function options(db: Db, owner: string, kind: Kind, query: string, projectId: string) {
  const term = str(query, 120).normalize('NFKC').toLowerCase()
  const matches = (s: string) => s.normalize('NFKC').toLowerCase().includes(term)
  switch (kind) {
    case 'entity':
      return entities
        .filter((e) => matches(e.name + ' ' + e.alias))
        .slice(0, 30)
        .map((e) => ({ id: e.id, title: e.name }))
    case 'reference':
      return (await readLibrary(db, owner)).state.items
        .filter((r) => matches(r.title + ' ' + r.authors.join(' ')))
        .slice(0, 30)
        .map((r) => ({ id: r.id, title: r.title }))
    case 'report':
      return (
        await db
          .prepare(
            "SELECT json_extract(r.value,'$.id') AS id,json_extract(r.value,'$.report.title') AS title FROM research_projects p,json_each(p.payload,'$.workbench.reports') r WHERE p.owner_id=? AND p.status!='deleted' AND instr(lower(json_extract(r.value,'$.report.title')),?)>0 ORDER BY json_extract(r.value,'$.at') DESC,id LIMIT 30",
          )
          .bind(owner, term)
          .all()
      ).results
    case 'note':
      return (
        await db
          .prepare(
            "SELECT id,title FROM entries WHERE user_id=? AND folder='active' AND instr(lower(title),?)>0 ORDER BY updated_at DESC,id LIMIT 30",
          )
          .bind(owner, term)
          .all()
      ).results
    case 'text':
      return (
        await db
          .prepare(
            "SELECT text_id AS id,revision,json_extract(metadata,'$.title') AS title FROM dh_text_versions WHERE user_id=? AND instr(lower(json_extract(metadata,'$.title')),?)>0 ORDER BY created_at DESC,revision DESC LIMIT 30",
          )
          .bind(owner, term)
          .all()
      ).results
    case 'analysis':
      return (await humanitiesGraph(db, owner)).input.analyses
        .filter((a) => matches(a.title))
        .slice(0, 30)
        .map((a) => ({ id: a.id, title: a.title }))
    case 'ai':
      return (
        await db
          .prepare(
            "SELECT id,json_extract(payload,'$.title') AS title FROM private_research_runs WHERE user_id=? AND json_extract(payload,'$.projectId')=? ORDER BY updated_at DESC,id LIMIT 20",
          )
          .bind(owner, projectId)
          .all()
      ).results
  }
}
export async function benchView(db: Db, p: Project, owner: string) {
  const bench = p.workbench ?? blank(),
    pointers = new Map<string, Pointer>()
  for (const pointer of bench.materials ?? []) pointers.set(JSON.stringify(pointer), pointer)
  for (const item of [...bench.review, ...bench.hypotheses.flatMap((h) => h.evidence)])
    pointers.set(JSON.stringify(item.source), item.source)
  const lookup = sourceResolver(db, owner)
  const audited = await Promise.all(
    Array.from(pointers, async ([key, ptr]) => {
      try {
        const { text: _, ...info } = await lookup(ptr)
        return [key, info] as const
      } catch (e) {
        if (e instanceof AccessError && e.status === 404) return [key, null] as const
        throw e
      }
    }),
  )
  const positions: Record<
    string,
    {
      status: 'missing' | 'ambiguous' | 'candidate' | 'invalid' | 'exact' | 'linked'
      href?: string
      span?: Mark
      count?: number
    }
  > = {}
  for (const h of bench.hypotheses) {
    for (const ev of h.evidence) {
      try {
        const src = await lookup(ev.source)
        if (ev.reading && (await lookup(ev.reading.source)).version !== ev.reading.version) {
          positions[ev.id] = { status: 'invalid' }
          continue
        }
        const span = checkedSpan(src, ev)
        positions[ev.id] = { status: span ? 'exact' : 'linked', href: evidenceHref(src, span), span }
      } catch (error) {
        if (!(error instanceof AccessError)) throw error
        if (error.status === 404) {
          positions[ev.id] = { status: 'missing' }
          continue
        }
        if (!ev.quote) {
          positions[ev.id] = { status: 'invalid' }
          continue
        }
        const src = await lookup(ev.source)
        if (!src.canQuote) {
          positions[ev.id] = { status: 'invalid' }
          continue
        }
        const { count } = quoteChoices(src, ev.quote)
        positions[ev.id] = { status: count > 1 ? 'ambiguous' : count ? 'candidate' : 'missing', count }
      }
    }
  }
  return {
    positions,
    entities: (bench.entities ?? []).flatMap((id) => {
      const e = domainEntity(id)
      return e ? [{ id: e.id, title: e.name }] : []
    }),
    bench: {
      ...bench,
      reports: bench.reports.map(({ id, at, report, manifest }) => ({
        id,
        at,
        report: { title: report.title },
        sources: manifest?.sources.length ?? null,
      })),
    },
    sources: Object.fromEntries(audited),
  }
}
export async function benchChange(
  db: Db,
  p: Project,
  b: Record<string, unknown>,
  origin: string,
): Promise<Bench> {
  if (p.status !== 'active') throw new AccessError('请恢复项目后编辑。', 409)
  const state = p.workbench ?? blank()
  const owner = p.ownerId,
    lookup = sourceResolver(db, owner)
  const hypothesis = () => {
    const h = state.hypotheses.find((h) => h.id === b.hypothesis)
    if (!h) throw invalid('初步判断不存在。')
    return h
  }
  switch (b.action) {
    case 'bench-attach-source': {
      const ptr = ref(b.source),
        current = state.materials ?? []
      await lookup(ptr)
      if (current.some((item) => JSON.stringify(item) === JSON.stringify(ptr))) return state
      if (current.length >= 20) throw invalid('每个项目最多直接关联 20 份资料。')
      return { ...state, materials: [...current, ptr] }
    }
    case 'bench-detach-source':
      return {
        ...state,
        materials: (state.materials ?? []).filter(
          (item) => JSON.stringify(item) !== JSON.stringify(ref(b.source)),
        ),
      }
    case 'bench-attach-entity': {
      const entity = str(b.entity, 200, true)
      if (!domainEntity(entity)) throw missing()
      const current = state.entities ?? []
      if (!current.includes(entity) && current.length >= 30) throw invalid('每个项目最多关联 30 个文学实体。')
      return { ...state, entities: Array.from(new Set([...current, entity])) }
    }
    case 'bench-detach-entity':
      return { ...state, entities: (state.entities ?? []).filter((id) => id !== b.entity) }
    case 'bench-plan':
      return {
        ...state,
        theme: str(b.theme, 160),
        purpose: str(b.purpose, 1600),
        plan: str(b.plan, 2400),
        progress: str(b.progress, 1200),
      }
    case 'bench-review': {
      const ptr = ref(b.source),
        found = await lookup(ptr)
      const key = JSON.stringify(ptr),
        rest = state.review.filter((r) => JSON.stringify(r.source) !== key)
      if (rest.length >= 20) throw invalid('每个项目最多 20 条文献综述。')
      return {
        ...state,
        review: [
          ...rest,
          {
            source: ptr,
            version: found.version,
            view: str(b.view, 1000, true),
            locator: str(b.locator, 240),
            relevance: str(b.relevance, 700),
            evaluation: str(b.evaluation, 700),
          },
        ],
      }
    }
    case 'bench-unlink-review':
      return {
        ...state,
        review: state.review.filter((r) => JSON.stringify(r.source) !== JSON.stringify(ref(b.source))),
      }
    case 'bench-hypothesis': {
      const claim = str(b.claim, 1000, true)
      if (state.hypotheses.length >= 12) throw invalid('每个项目最多 12 项初步判断。')
      return {
        ...state,
        hypotheses: [
          ...state.hypotheses,
          { id: crypto.randomUUID(), claim, revision: '', confirmed: false, evidence: [] },
        ],
      }
    }
    case 'bench-update-hypothesis': {
      const h = hypothesis(),
        revision = str(b.judgment, 1400),
        confirmed = b.confirmed === true
      if (confirmed && (!revision || !h.evidence.some((e) => e.side === 'support')))
        throw invalid('确认判断前请填写修正判断，并登记至少一条支持证据。')
      if (confirmed)
        for (const ev of h.evidence) {
          checkedSpan(await lookup(ev.source), ev)
          if (ev.reading && (await lookup(ev.reading.source)).version !== ev.reading.version)
            throw new AccessError('对读记录已变化，请核对。', 409)
        }
      return {
        ...state,
        hypotheses: state.hypotheses.map((item) => (item === h ? { ...h, revision, confirmed } : item)),
      }
    }
    case 'bench-from-reading': {
      if (
        b.confirm !== true ||
        typeof b.run !== 'string' ||
        !Array.isArray(b.indexes) ||
        !b.indexes.length ||
        b.indexes.length > 12 ||
        new Set(b.indexes).size !== b.indexes.length
      )
        throw invalid('请确认所选引文。')
      const { reading } = await exportParallel(owner, b.run, true)
      if ((await textDigest(JSON.stringify(reading))) !== b.digest)
        throw new AccessError('原对读记录已经变化，请刷新核对。', 409)
      const analysis: Pointer = { kind: 'analysis', id: b.run }
      const original = await lookup(analysis)
      const existing = b.hypothesis !== undefined ? hypothesis() : null
      if (!existing && state.hypotheses.length >= 12) throw invalid('每个项目最多 12 项初步判断。')
      const h: Hypothesis = existing ?? {
        id: crypto.randomUUID(),
        claim: str(b.claim, 1000, true),
        revision: '',
        confirmed: false,
        evidence: [],
      }
      const evidence = [...h.evidence]
      for (const index of b.indexes) {
        const q = reading.evidence[index]
        if (!Number.isSafeInteger(index) || !q) throw invalid('请重新选择引文。')
        if (evidence.some((e) => e.reading?.source.id === analysis.id && e.reading.index === index))
          throw new AccessError('该判断已登记此处引文。', 409)
        if (evidence.length >= 12) throw invalid('每个判断最多 12 条证据。')
        const source = ref({ kind: 'text', id: q.id, revision: q.revision, passage: q.passage })
        const found = await lookup(source)
        if (found.digest !== q.digest) throw new AccessError('引文版本已变化。', 409)
        evidence.push({
          id: crypto.randomUUID(),
          source,
          version: found.version,
          side: purpose(q.role),
          quote: q.quote,
          reason: q.comment,
          locator: q.passage + ' · v' + q.revision,
          span: locate(found, q.quote, q.start, found.version),
          reading: { source: analysis, version: original.version, index },
        })
      }
      const updated = { ...h, confirmed: false, evidence }
      return {
        ...state,
        hypotheses: existing
          ? state.hypotheses.map((item) => (item === existing ? updated : item))
          : [...state.hypotheses, updated],
      }
    }
    case 'bench-evidence': {
      const h = hypothesis(),
        ptr = ref(b.source)
      const found = await lookup(ptr),
        quote = quoteText(b.quote),
        reason = str(b.reason, 1000, true),
        locator = str(b.locator, 240)
      if (found.ai || ptr.kind === 'entity')
        throw invalid('请用可核对的笔记、原文、分析记录或文献支持判断。AI 任务与人物资料可放入综述。')
      const span = locate(found, quote, b.start, b.sourceVersion)
      if (ptr.kind === 'text' && !quote) throw invalid('请从原文段落填写逐字引文。')
      if (ptr.kind === 'reference' && !locator) throw invalid('书目记录请注明使用的页码、章节或刊物位置。')
      const side = purpose(b.side)
      if (h.evidence.length >= 12) throw invalid('每个判断最多 12 条证据。')
      const row: Evidence = {
        id: crypto.randomUUID(),
        source: ptr,
        version: found.version,
        side,
        quote,
        reason,
        locator,
        span,
      }
      return {
        ...state,
        hypotheses: state.hypotheses.map((item) =>
          item === h ? { ...h, confirmed: false, evidence: [...h.evidence, row] } : item,
        ),
      }
    }
    case 'bench-remove-evidence': {
      const h = hypothesis()
      return {
        ...state,
        hypotheses: state.hypotheses.map((item) =>
          item === h
            ? { ...h, confirmed: false, evidence: h.evidence.filter((e) => e.id !== b.evidence) }
            : item,
        ),
      }
    }
    case 'bench-drop-hypothesis':
      return { ...state, hypotheses: state.hypotheses.filter((h) => h !== hypothesis()) }
    case 'bench-draft':
      return {
        ...state,
        draft: {
          background: str(b.background, 2400),
          method: str(b.method, 2400),
          limitations: str(b.limitations, 1800),
          conclusion: str(b.conclusion, 2400),
        },
      }
    case 'bench-archive': {
      const snapshot = await createReport(db, p, owner, origin)
      if (state.reports.length >= 10) throw invalid('每个项目最多保存 10 个报告版本。')
      const archive = { ...snapshot, id: crypto.randomUUID(), at: new Date().toISOString() }
      const reviewed = await checkArchive(db, owner, archive)
      return { ...state, reports: [{ ...archive, report: reviewed }, ...state.reports] }
    }
    default:
      throw invalid('研究工作台操作无效。')
  }
}
async function createReport(db: Db, p: Project, owner: string, origin: string) {
  const state = p.workbench ?? blank(),
    selected = state.hypotheses.filter((h) => h.confirmed)
  if (!p.question.trim() || !selected.length || !state.draft.conclusion.trim())
    throw invalid('归档前请保存研究问题、至少一项有证据的确认判断和结论。')
  const lookup = sourceResolver(db, owner)
  const sections: Report['sections'] = [],
    links: { title: string; href: string }[] = [],
    numbers = new Map<string, number>()
  const add = (heading: string, ...paragraphs: string[]) =>
    sections.push({ heading, paragraphs: paragraphs.filter(Boolean) })
  const manifest = new Map<string, Dependency>()
  function cite(ptr: Pointer, info: Source, span?: Mark) {
    const href = evidenceHref(info, span)
    manifest.set(JSON.stringify(ptr), { source: ptr, version: info.version })
    const key = JSON.stringify([ptr, href])
    let n = numbers.get(key)
    if (n === undefined) {
      n = links.length + 1
      numbers.set(key, n)
      links.push({
        title:
          info.title +
          ' · ' +
          info.citation +
          (span ? ' · UTF-16 [' + span.start + ', ' + span.end + ')' : ''),
        href: new URL(href, origin).href,
      })
    }
    return '[' + n + ']'
  }
  add('研究问题', p.question, state.theme, state.purpose)
  add('研究背景', state.draft.background || p.description)
  add('分析过程', state.plan, state.progress, state.draft.method)
  for (const item of state.review) {
    const info = await lookup(item.source).catch((e) => {
      if (e instanceof AccessError && e.status === 404) return null
      throw e
    })
    if (!info || info.version !== item.version)
      throw new AccessError('综述引用已变化。请核对并重新保存综述条目。', 409)
    add(
      info.ai ? 'AI 研读记录' : '文献综述',
      info.title + ' ' + cite(item.source, info),
      item.view,
      item.locator,
      item.relevance,
      item.evaluation,
    )
  }
  for (const h of selected) {
    const contents = [h.claim, '修正判断 · ' + h.revision]
    for (const ev of h.evidence) {
      const info = await lookup(ev.source)
      const span = checkedSpan(info, ev)
      let method = ''
      if (ev.reading) {
        const run = await lookup(ev.reading.source)
        if (run.version !== ev.reading.version) throw new AccessError('对读记录已变化，请核对。', 409)
        method = '对读引文 ' + (ev.reading.index + 1) + ' ' + cite(ev.reading.source, run)
      }
      contents.push(
        [
          purposes[ev.side],
          cite(ev.source, info, span),
          ev.locator,
          method,
          ev.quote && '「' + ev.quote + '」',
          ev.reason,
        ]
          .filter(Boolean)
          .join(' · '),
      )
    }
    add('主要发现', ...contents)
  }
  add('不足与局限', state.draft.limitations || '尚未填写。')
  add('结论', state.draft.conclusion)
  for (const pointer of state.materials ?? []) {
    const info = await lookup(pointer).catch((e) => {
      if (e instanceof AccessError && e.status === 404) return null
      throw e
    })
    if (info) add('项目关联资料', info.title + ' ' + cite(pointer, info))
  }
  add('参考资料', ...links.map((link, i) => '[' + (i + 1) + '] ' + link.title + '\n' + link.href))
  const report = { title: p.title, subtitle: '私人研究报告', metadata: ['项目修订 ' + p.revision], sections }
  return { report, links, manifest: { schema: 1 as const, sources: Array.from(manifest.values()) } }
}

export const projectGraph = graphHref

// Old owner archives remain readable as historical records. New archives
// carry the exact, deduplicated source versions for reuse and export.
export const legacySourceNotice = '旧归档缺少完整的来源版本清单。仅核对了报告归属，请人工复核出处。'
export async function checkArchive(db: Db, owner: string, archive: Archived) {
  const lookup = sourceResolver(db, owner),
    checked = new Set<string>()
  let legacy = false
  const unavailable = () =>
    new AccessError('引用已变动、无法访问或依赖过多。先在项目中复核来源，再重新归档。原报告仍可查看。', 409)
  async function check(report: Archived, chain: Set<string>) {
    if (chain.has(report.id)) throw unavailable()
    if (checked.has(report.id)) return
    if (report.manifest === undefined) {
      legacy = true
      return
    }
    if (
      report.manifest.schema !== 1 ||
      !Array.isArray(report.manifest.sources) ||
      !report.manifest.sources.length
    )
      throw unavailable()
    const path = new Set(chain)
    path.add(report.id)
    if (path.size > 30) throw unavailable()
    for (const item of report.manifest.sources) {
      const ptr = ref(item.source)
      const key = JSON.stringify([ptr, item.version])
      if (checked.has(key)) continue
      if (checked.size > 120) throw unavailable()
      const found = await lookup(ptr)
      if (found.version !== item.version) throw unavailable()
      if (ptr.kind === 'report') {
        const parent = await archivedReport(db, owner, ptr.id)
        if (!parent) throw unavailable()
        await check(parent, path)
      }
      checked.add(key)
    }
    checked.add(report.id)
  }
  try {
    await check(archive, new Set())
  } catch (e) {
    if (e instanceof AccessError) throw unavailable()
    throw e
  }
  if (!legacy) return archive.report
  return {
    ...archive.report,
    metadata: [...new Set([...(archive.report.metadata ?? []), legacySourceNotice])],
  }
}
