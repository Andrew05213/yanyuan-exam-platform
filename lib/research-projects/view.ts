import { domainEntity } from '../../app/literature/atlas/network'
import { AccessError } from '../user-access'
import { blank, type Db, type Pointer, type Project } from './model'
import { checkedSpan, evidenceHref, quoteChoices, type Mark, type QuoteSource } from './proof'
import { sourceResolver } from './sources'
import type { ReportSummary } from './project-store'

export const projectGraph = (id: string) =>
  '/?kgFocus=' + encodeURIComponent('project:' + JSON.stringify([id])) + '#knowledge-graph'

// Project detail needs the locator but must never embed the source body.
function sourceMetadata(source: QuoteSource): Omit<QuoteSource, 'text'> {
  const { title, citation, href, version, canQuote, ai, offset, digest, revision } = source
  return { title, citation, href, version, canQuote, ai, offset, digest, revision }
}

export async function benchView(db: Db, p: Project, owner: string, reports?: ReportSummary[]) {
  const bench = p.workbench ?? blank(),
    pointers = new Map<string, Pointer>()
  for (const pointer of bench.materials ?? []) pointers.set(JSON.stringify(pointer), pointer)
  for (const item of [...bench.review, ...bench.hypotheses.flatMap((h) => h.evidence)])
    pointers.set(JSON.stringify(item.source), item.source)
  const lookup = sourceResolver(db, owner)
  const audited = await Promise.all(
    Array.from(pointers, async ([key, ptr]) => {
      try {
        const info = sourceMetadata(await lookup(ptr))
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
      reports: reports ?? bench.reports.map(({ id, at, report, manifest }) => ({
        id,
        at,
        report: { title: report.title },
        sources: manifest?.sources.length ?? null,
      })),
    },
    sources: Object.fromEntries(audited),
  }
}
