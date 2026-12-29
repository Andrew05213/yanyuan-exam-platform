import { textDigest } from '../humanities/parallel-bundle'
import { missing, type Db } from './model'

type AnalysisSource = { title: string; citation: string; revision: unknown }

export async function analysisSource(db: Db, owner: string, id: string): Promise<AnalysisSource> {
  // A pinned source may predate both the graph's 100 runs and its 300 versions.
  const result = await db
    .prepare(
      "SELECT id,text_id,revision,kind,created_at,result FROM dh_analyses WHERE user_id=? AND id=? AND kind IN ('statistics','literary-review','comparison')",
    )
    .bind(owner, id)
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
    return {
      title: saved.reading.protocol.workTitle,
      citation: result.created_at +
        ' · ' +
        saved.algorithm +
        ' · ' +
        saved.reading.protocol.groups.length +
        ' 组 · ' +
        saved.digest,
      revision: [saved.digest, result.created_at],
    }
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
  return { title: run.title, citation: run.createdAt + ' · 数字人文成果', revision: run }
}
