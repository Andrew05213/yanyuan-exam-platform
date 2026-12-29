import type { Db } from './model'
import { membershipScope, scopeArgs } from './visibility.ts'

type DirectoryRow = {
  id: string
  status: string
  revision: number
  updatedAt: string
  title: string
  question: string | null
  role: 'owner' | 'invited' | 'collaborator'
}

// This matches the partial index on the original table, not a stored grant.
// A pending or stale directory row can only cost a JSON lookup, never access.
const shared = `p.status='active' AND CASE WHEN json_valid(p.payload)
  THEN json_array_length(p.payload,'$.members')>0 ELSE 0 END`

function directoryQuery(indexed: boolean) {
  const join = indexed
    ? 'LEFT JOIN research_project_directory d ON d.project_id=p.id AND d.owner_id=p.owner_id AND d.revision=p.revision'
    : ''
  const field = (name: 'title' | 'question') => {
    const original = `json_extract(p.payload,'$.${name}')`
    return indexed ? `CASE WHEN d.project_id IS NULL THEN ${original} ELSE d.${name} END` : original
  }
  // Keep owner and shared lookup paths separate: an OR over both would have
  // to scan and decode the membership of unrelated private projects.
  return `SELECT * FROM (
    SELECT p.id,p.status,p.revision,p.updated_at AS updatedAt,
      ${field('title')} AS title,${field('question')} AS question,'owner' AS role
    FROM research_projects p ${join}
    WHERE p.owner_id=? AND p.status IN ('active','archived')
    UNION ALL
    SELECT p.id,p.status,p.revision,p.updated_at AS updatedAt,
      ${field('title')} AS title,NULL AS question,
      CASE WHEN EXISTS(SELECT 1 FROM json_each(p.payload,'$.members') m WHERE m.type='object'
        AND json_extract(m.value,'$.userId')=? AND json_extract(m.value,'$.state')='active')
      THEN 'collaborator' ELSE 'invited' END AS role
    FROM research_projects p ${join}
    WHERE p.owner_id<>? AND ${shared} AND (${membershipScope})
  ) WHERE (?='' OR instr(lower(title),lower(?))>0)
    ORDER BY updatedAt DESC,id LIMIT 51 OFFSET ?`
}

export async function projectDirectory(db: Db, actor: string, search: string, offset: number) {
  const read = async (indexed: boolean) => (
    await db.prepare(directoryQuery(indexed))
      .bind(actor, actor, actor, ...scopeArgs(actor), search, search, offset)
      .all<DirectoryRow>()
  ).results
  let rows: DirectoryRow[]
  try {
    rows = await read(true)
  } catch (error) {
    if (!(error instanceof Error) || !/no such table: (?:main\.)?research_project_directory\b/i.test(error.message))
      throw error
    rows = await read(false)
  }
  return {
    projects: rows.slice(0, 50).map(({ question, ...row }) =>
      row.role === 'owner' && question !== null ? { ...row, question } : row,
    ),
    next: rows.length > 50 ? offset + 50 : null,
  }
}
