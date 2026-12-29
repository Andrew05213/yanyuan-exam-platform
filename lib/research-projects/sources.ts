import { domainEntity } from '../../app/literature/atlas/network'
import { textDigest } from '../humanities/parallel-bundle'
import { passages } from '../humanities/statistics'
import { citation } from '../references/core.mjs'
import { readLibrary } from '../references/store'
import { digest } from '../research-assistant-contract'
import { analysisSource } from './analysis-source'
import { missing, type Db, type Pointer } from './model'
import type { QuoteSource as Source } from './proof'
import { archivedReport } from './report-store'

const noteHref = (id: string) => '/reading-notes#note/' + encodeURIComponent(id)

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
    const run = await analysisSource(db, owner, ptr.id)
    return wrap(
      run.title,
      run.citation,
      '/humanities?run=' + encodeURIComponent(ptr.id),
      '',
      run.revision,
      false,
    )
  }
  if (ptr.kind === 'report') {
    const found = await archivedReport(db, owner, ptr.id)
    if (!found) throw missing()
    return wrap(
      found.archive.report.title,
      '本人归档报告 · ' + found.archive.at.slice(0, 10),
      '/?' + new URLSearchParams({ openProject: found.projectId, openReport: ptr.id }) + '#projects',
      '',
      found.archive.at,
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
