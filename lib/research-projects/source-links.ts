import type { Db, Pointer } from './model'

// Match only a target the caller already resolved for this owner. Keep the
// version predicate for original documents and do not return any source text.
const indexed = `
  SELECT s.project_id,s.owner_id,s.revision FROM research_project_sources s
  WHERE s.owner_id=?1 AND s.kind=?2 AND s.source_id=?3
  UNION ALL
  SELECT e.project_id,e.owner_id,e.revision FROM research_project_evidence e
  WHERE e.owner_id=?1 AND e.kind=?2 AND e.source_id=?3
  UNION ALL
  SELECT d.project_id,d.owner_id,d.revision FROM research_project_dependencies d
  WHERE d.owner_id=?1 AND d.kind=?2 AND d.source_id=?3`

// Resolve only pending projects from their original JSON. A previous Worker
// can also serve this schema, since writes trigger the same projection.
const originals = `
  SELECT p.id FROM pending p WHERE EXISTS (
    SELECT 1 FROM json_each(p.payload,'$.workbench.materials') m
      WHERE m.type='object' AND json_extract(m.value,'$.kind')=?2 AND json_extract(m.value,'$.id')=?3
        AND (?4 IS NULL OR json_extract(m.value,'$.revision')=?4)
    UNION ALL
    SELECT 1 FROM json_each(p.payload,'$.workbench.review') r
      WHERE r.type='object' AND json_extract(r.value,'$.source.kind')=?2 AND json_extract(r.value,'$.source.id')=?3
        AND (?4 IS NULL OR json_extract(r.value,'$.source.revision')=?4)
    UNION ALL
    SELECT 1 FROM json_each(p.payload,'$.workbench.hypotheses') h,
      json_each(CASE WHEN h.type='object' THEN h.value END,'$.evidence') e
      WHERE e.type='object' AND json_extract(e.value,'$.source.kind')=?2 AND json_extract(e.value,'$.source.id')=?3
        AND (?4 IS NULL OR json_extract(e.value,'$.source.revision')=?4)
    UNION ALL
    SELECT 1 FROM json_each(p.payload,'$.workbench.reports') a,
      json_each(CASE WHEN a.type='object' THEN a.value END,'$.manifest.sources') d
      WHERE d.type='object' AND json_extract(d.value,'$.source.kind')=?2 AND json_extract(d.value,'$.source.id')=?3
        AND (?4 IS NULL OR json_extract(d.value,'$.source.revision')=?4)
    UNION ALL
    SELECT 1 FROM json_each(p.payload,'$.workbench.entities') j
      WHERE ?2='entity' AND j.type='text' AND j.value=?3
  )`

const projects = `SELECT p.id,CASE WHEN json_valid(p.payload) THEN p.payload END AS payload FROM research_projects p
  WHERE p.owner_id=?1 AND p.status IN ('active','archived')`
const oldQuery = `WITH pending AS (${projects} ) ${originals}`
const currentQuery = `
  WITH pending AS (
    ${projects} AND NOT EXISTS (
      SELECT 1 FROM research_index_state i WHERE i.project_id=p.id AND i.owner_id=p.owner_id AND i.revision=p.revision
    )
  )
  SELECT p.id FROM (${indexed}) refs
  JOIN research_index_state i ON i.project_id=refs.project_id AND i.owner_id=refs.owner_id
  JOIN research_projects p ON p.id=i.project_id AND p.owner_id=i.owner_id AND p.revision=i.revision
  WHERE p.status IN ('active','archived') AND (?4 IS NULL OR refs.revision=?4)
  UNION ${originals}`

export async function projectsUsingSource(db: Db, owner: string, target: Pointer) {
  const lookup = (query: string) =>
    db.prepare(query).bind(owner, target.kind, target.id, target.revision ?? null).all<{ id: string }>()
  try {
    return (await lookup(currentQuery)).results.map((row) => row.id)
  } catch (error) {
    if (
      !(error instanceof Error) ||
      !/no such table: (?:main\.)?research_(?:index_state|project_(?:sources|evidence|dependencies))\b/i.test(error.message)
    )
      throw error
    return (await lookup(oldQuery)).results.map((row) => row.id)
  }
}
