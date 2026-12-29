import type { Archived, Db } from './model'

export async function archivedReport(db: Db, owner: string, id: string) {
  const row = await db
    .prepare(
      "SELECT p.id AS projectId,r.value AS record FROM research_projects p,json_each(p.payload,'$.workbench.reports') r WHERE p.owner_id=? AND p.status!='deleted' AND json_extract(r.value,'$.id')=? LIMIT 1",
    )
    .bind(owner, id)
    .first<{ projectId: string; record: string }>()
  if (!row) return null
  return { ...(JSON.parse(row.record) as Archived), projectId: row.projectId }
}
