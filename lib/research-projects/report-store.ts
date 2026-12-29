import type { Archived, Db } from './model'

// Keep the compatibility path for a Worker deployed before migration 0037.
// The migrated view handles both indexed and not-yet-indexed projects.
const originalCatalog = `(
SELECT p.id AS project_id,p.owner_id,r.key AS ordinal,
       json_extract(r.value,'$.id') AS report_id,coalesce(json_extract(r.value,'$.at'),'') AS saved_at,
       coalesce(json_extract(r.value,'$.report.title'),'') AS title
FROM research_projects p
CROSS JOIN json_each(CASE WHEN json_valid(p.payload) THEN p.payload END,'$.workbench.reports') r
WHERE p.status IN ('active','archived') AND r.type='object'
  AND typeof(r.key)='integer' AND json_type(r.value,'$.id')='text'
)`
const indexedCatalog = 'research_project_catalog'

export async function withReportCatalog<T>(read: (catalog: string) => Promise<T>): Promise<T> {
  try {
    return await read(indexedCatalog)
  } catch (error) {
    if (!(error instanceof Error) || !/no such table: (?:main\.)?research_project_catalog\b/i.test(error.message))
      throw error
    return read(originalCatalog)
  }
}

export function countReports(db: Db, owner: string) {
  return withReportCatalog((catalog) =>
    db.prepare(`SELECT count(*) AS count FROM ${catalog} WHERE owner_id=?`).bind(owner).first<{ count: number }>(),
  )
}

type Summary = { projectId: string; id: string; version: string; title: string }
export function recentReports(db: Db, owner: string, limit: number) {
  return withReportCatalog((catalog) =>
    db.prepare(
      `SELECT project_id AS projectId,report_id AS id,saved_at AS version,title
       FROM ${catalog} WHERE owner_id=? ORDER BY saved_at DESC,report_id LIMIT ?`,
    ).bind(owner, limit).all<Summary>(),
  )
}

export function searchReports(db: Db, owner: string, term: string) {
  return withReportCatalog(async (catalog) =>
    (await db.prepare(
      `SELECT report_id AS id,title FROM ${catalog}
       WHERE owner_id=? AND instr(lower(title),?)>0 ORDER BY saved_at DESC,report_id LIMIT 30`,
    ).bind(owner, term).all<{ id: string; title: string }>()).results,
  )
}

// Never grant access from an index row. Pin the owner and optional project,
// then load just the original archive and verify its id before returning it.
export async function archivedReport(db: Db, owner: string, id: string, projectId?: string) {
  const row = await withReportCatalog((catalog) =>
    db.prepare(
      `SELECT c.project_id AS projectId,
              json_extract(p.payload,'$.workbench.reports['||c.ordinal||']') AS record
       FROM ${catalog} c JOIN research_projects p ON p.id=c.project_id AND p.owner_id=c.owner_id
       WHERE c.owner_id=? AND c.report_id=? AND p.status IN ('active','archived')
         AND (? IS NULL OR c.project_id=?) LIMIT 1`,
    ).bind(owner, id, projectId ?? null, projectId ?? null).first<{ projectId: string; record: string | null }>(),
  )
  if (!row?.record) return null
  const archive = JSON.parse(row.record) as Archived
  if (archive?.id !== id) return null
  return { archive, projectId: row.projectId }
}
