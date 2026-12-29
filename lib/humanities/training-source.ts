import { textDigest } from './parallel-bundle'
import { checkArchive, legacySourceNotice } from '../research-projects/workbench'
import { storage } from '../../db/store'
import { AccessError } from '../user-access'

export type TrainingKind = 'text' | 'report'
type TrainingSource = {
  title: string
  content: string
  version: string
  language: string | null
  notice?: string
}
export async function trainingSource(
  owner: string,
  kind: TrainingKind,
  id: string,
  revision: string,
): Promise<TrainingSource> {
  const db = storage()
  if (!/^[a-zA-Z0-9_-]{1,100}$/.test(id)) throw new AccessError('来源不可用。', 404)
  let row: TrainingSource | null
  if (kind === 'text') {
    const pinned = await db
      .prepare(
        "SELECT v.digest,json_extract(v.metadata,'$.title') AS title,c.body AS content,CAST(v.revision AS TEXT) AS version,json_extract(v.metadata,'$.language') AS language FROM dh_text_versions v JOIN dh_content c USING(user_id,digest) WHERE v.user_id=? AND v.text_id=? AND v.revision=?",
      )
      .bind(owner, id, revision)
      .first<TrainingSource & { digest: string }>()
    if (pinned && (await textDigest(pinned.content)) !== pinned.digest)
      throw new AccessError('原文内容与版本摘要不符，请先复核资料。', 409)
    row = pinned
  } else {
    const record = await db
      .prepare(
        "SELECT r.value AS report FROM research_projects p,json_each(p.payload,'$.workbench.reports') r WHERE p.owner_id=? AND p.status!='deleted' AND json_extract(r.value,'$.id')=? LIMIT 1",
      )
      .bind(owner, id)
      .first<{ report: string }>()
    if (record) {
      const archive = JSON.parse(record.report)
      const reviewed = await checkArchive(db, owner, archive)
      const sections = reviewed.sections.filter(
        (s: { heading: string }) => s.heading !== '参考资料' && s.heading !== 'AI 研读记录',
      )
      row = {
        ...(reviewed !== archive.report ? { notice: legacySourceNotice } : {}),
        title: reviewed.title,
        version: archive.at,
        language: null,
        content: sections
          .flatMap((s: { heading: string; paragraphs: string[] }) => [s.heading, ...s.paragraphs])
          .join('\n'),
      }
    } else row = null
  }
  if (!row) throw new AccessError('来源不存在或无权访问。', 404)
  if (row.version !== revision) throw new AccessError('来源版本已变化，请重新选择。', 409)
  return row
}
