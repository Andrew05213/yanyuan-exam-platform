import type { storage } from '../db/store'
import { works } from '../app/literature/data'
import { validMaterialId } from '../app/literature/materials'
import { readingId } from './literature-reading-desk'

const titles = new Map(works.map((w) => [w.id, w.title]))
const projectId = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i
const name = (s: unknown) => (typeof s === 'string' ? s.trim().slice(0, 200) : '')

// Only return the owner's navigable metadata. The full integration page
// additionally needs learning records, notes and references. Home does not.
export async function researchHome(db: ReturnType<typeof storage>, owner: string) {
  const [projects, desks, readings] = await Promise.all([
    db
      .prepare(
        `SELECT id,updated_at AS updatedAt,json_extract(payload,'$.title') AS title,
       json_extract(payload,'$.question') AS question
       FROM research_projects
       WHERE owner_id=? AND status='active' AND json_valid(payload)
       ORDER BY updated_at DESC,id LIMIT 12`,
      )
      .bind(owner)
      .all<{ id: string; updatedAt: string; title: string; question: string }>(),

    // Reading desks have no modification timestamp. Prefer actual work
    // activity, never infer "last read" from revision, insertion or rowid.
    db
      .prepare(
        `SELECT d.work_id AS workId,d.revision,a.seen_at AS seenAt,
        json_extract(d.payload,'$.position') AS passage,
        json_array_length(d.payload,'$.passages') AS total,
        (SELECT CAST(p.key AS INTEGER)+1 FROM json_each(d.payload,'$.passages') p
          WHERE p.type='object' AND json_extract(p.value,'$.id')=json_extract(d.payload,'$.position')
          LIMIT 1) AS ordinal,
        CASE WHEN m.id IS NULL THEN NULL WHEN json_valid(m.data) THEN json_extract(m.data,'$.title') ELSE '' END AS overrideTitle
        FROM literature_reading_desks d
        LEFT JOIN materials m ON m.user_id=d.user_id AND m.id=d.work_id
        LEFT JOIN workspace_activity a ON a.owner_id=d.user_id AND a.kind='work' AND a.revision=0 AND a.target_id=d.work_id
        WHERE d.user_id=? AND coalesce(m.deleted,0)=0 AND json_valid(d.payload)
        ORDER BY a.seen_at DESC,d.work_id LIMIT 16`,
      )
      .bind(owner)
      .all<{
        workId: string
        revision: number
        seenAt: string | null
        passage: string
        total: number
        ordinal: number
        overrideTitle: string | null
      }>(),

    // A comparison is a continuation only while every pinned source exists.
    db
      .prepare(
        `SELECT a.id,a.created_at AS createdAt,json_extract(a.result,'$.workTitle') AS title
        FROM dh_analyses a
        WHERE a.user_id=? AND a.kind='comparison' AND json_valid(a.result)
        AND json_array_length(a.result,'$.documents') IN (2,3)
        AND NOT EXISTS(
          SELECT 1 FROM json_each(a.result,'$.documents') j WHERE j.type<>'object' OR NOT EXISTS(
            SELECT 1 FROM dh_text_versions v JOIN dh_content c USING(user_id,digest)
            WHERE v.user_id=a.user_id AND v.text_id=json_extract(j.value,'$.id')
            AND v.revision=json_extract(j.value,'$.revision') AND v.digest=json_extract(j.value,'$.digest')
          )
        )
        ORDER BY a.created_at DESC,a.id LIMIT 3`,
      )
      .bind(owner)
      .all<{ id: string; createdAt: string; title: string }>(),
  ])
  return {
    projects: projects.results
      .filter((p) => projectId.test(p.id) && name(p.title))
      .slice(0, 4)
      .map((p) => ({
        id: p.id,
        title: name(p.title),
        question: typeof p.question === 'string' ? p.question.trim().slice(0, 1000) : '',
        updatedAt: p.updatedAt,
      })),
    positions: desks.results
      .flatMap((d) => {
        const title = d.overrideTitle === null ? titles.get(d.workId) : name(d.overrideTitle)
        if (
          !title ||
          !validMaterialId(d.workId) ||
          !readingId(d.passage) ||
          !Number.isSafeInteger(d.revision) ||
          d.revision < 1 ||
          !Number.isInteger(d.ordinal) ||
          d.ordinal < 1 ||
          d.ordinal > d.total ||
          d.total > 40
        )
          return []
        return [
          {
            workId: d.workId,
            title,
            revision: d.revision,
            passage: d.passage,
            ordinal: d.ordinal,
            total: d.total,
            seenAt: d.seenAt,
          },
        ]
      })
      .slice(0, 3),
    comparisons: readings.results
      .filter((r) => readingId(r.id) && name(r.title))
      .map((r) => ({
        id: r.id,
        title: name(r.title),
        createdAt: r.createdAt,
      })),
  }
}
export type ResearchOverview = Awaited<ReturnType<typeof researchHome>>
