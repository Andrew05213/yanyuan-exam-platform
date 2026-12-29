import { exportParallel } from '../humanities/parallel-action'
import { textDigest } from '../humanities/parallel-bundle'
import { AccessError } from '../user-access'
import { invalid, ref, str, type Bench, type Evidence, type Hypothesis, type Pointer } from './model'
import { checkedSpan, locate, purpose, quoteText } from './proof'
import type { sourceResolver } from './sources'

export async function changeHypotheses(
  state: Bench,
  owner: string,
  lookup: ReturnType<typeof sourceResolver>,
  b: Record<string, unknown>,
): Promise<Bench> {
  const hypothesis = () => {
    const h = state.hypotheses.find((h) => h.id === b.hypothesis)
    if (!h) throw invalid('初步判断不存在。')
    return h
  }
  switch (b.action) {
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
    default:
      throw invalid('研究工作台操作无效。')
  }
}
