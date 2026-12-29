import type { Report } from '../research-results/core.mjs'
import { AccessError } from '../user-access'
import {
  blank,
  invalid,
  ref,
  type Archived,
  type Db,
  type Dependency,
  type Pointer,
  type Project,
} from './model'
import { checkedSpan, evidenceHref, purposes, type Mark, type QuoteSource as Source } from './proof'
import { archivedReport } from './report-store'
import { sourceResolver } from './sources'

export async function createReport(db: Db, p: Project, owner: string, origin: string) {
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
        await check(parent.archive, path)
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
