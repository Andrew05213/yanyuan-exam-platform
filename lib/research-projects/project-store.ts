import type { Db, Project } from './model'
import type { ProjectReceipt } from './receipt'
import { eligiblePair, membershipScope, pairArgs, scopeArgs } from './visibility.ts'

export type StoredProject = Project & {
  createdWith?: ProjectReceipt
  lastWrite?: ProjectReceipt
  members: { userId: string; state: string; key: string }[]
  milestones: { id: string; title: string; done: boolean }[]
  links: { ownerId: string; noteId: string }[]
}
export type ReportSummary = { id: string; at: string; report: { title: string }; sources: number | null }

type ReadMode = 'metadata' | 'edit' | 'detail'
type Row = {
  payload: string
  ownerId: string
  status: string
  revision: number
  updatedAt: string
  reportCount: number
  reports: string | null
}

// A single snapshot keeps headings, the revision and the editable fields
// together. On an old or partially backfilled DB, summarize from the original.
const originalReports = `(SELECT json_group_array(json_object(
    'id',json_extract(r.value,'$.id'),'at',coalesce(json_extract(r.value,'$.at'),''),
    'report',json_object('title',coalesce(json_extract(r.value,'$.report.title'),'')),
    'sources',json_array_length(r.value,'$.manifest.sources')))
  FROM json_each(p.payload,'$.workbench.reports') r)`
const indexedReports = `CASE WHEN EXISTS (
    SELECT 1 FROM research_index_state i
    WHERE i.project_id=p.id AND i.owner_id=p.owner_id AND i.revision=p.revision
  ) AND (SELECT count(*) FROM research_project_reports WHERE project_id=p.id AND owner_id=p.owner_id)
    = json_array_length(p.payload,'$.workbench.reports')
  THEN (SELECT json_group_array(json_object(
          'id',report_id,'at',saved_at,'report',json_object('title',title),'sources',source_count))
        FROM (SELECT report_id,saved_at,title,source_count FROM research_project_reports
              WHERE project_id=p.id AND owner_id=p.owner_id ORDER BY ordinal))
  ELSE ${originalReports} END`

export async function readProject(db: Db, actor: string, id: string, mode: ReadMode = 'metadata') {
  const read = (summaries: string) => {
    const metadata = "json_remove(p.payload,'$.workbench')"
    const payload = mode === 'metadata' ? metadata
      : `CASE WHEN p.owner_id=? THEN json_remove(p.payload,'$.workbench.reports') ELSE ${metadata} END`
    const count = mode === 'metadata' ? '0' : `CASE
      WHEN p.owner_id<>? OR json_type(p.payload,'$.workbench.reports') IS NULL THEN 0
      WHEN json_type(p.payload,'$.workbench.reports')='array' THEN json_array_length(p.payload,'$.workbench.reports')
      ELSE -1 END`
    const reports = mode === 'detail' ? `CASE WHEN p.owner_id=? THEN ${summaries} END` : 'NULL'
    return db.prepare(`SELECT ${payload} AS payload,p.owner_id AS ownerId,p.status,p.revision,p.updated_at AS updatedAt,
        ${count} AS reportCount,${reports} AS reports
      FROM research_projects p WHERE p.id=? AND p.status IN ('active','archived') AND (${membershipScope})`)
      .bind(...(mode === 'metadata' ? [] : [actor, actor]), ...(mode === 'detail' ? [actor] : []), id, ...scopeArgs(actor))
      .first<Row>()
  }
  let row: Row | null
  try {
    row = await read(indexedReports)
  } catch (error) {
    if (mode !== 'detail' || !(error instanceof Error) ||
        !/no such table: (?:main\.)?research_(?:index_state|project_reports)\b/i.test(error.message)) throw error
    row = await read(originalReports)
  }
  if (!row) return null
  const project = JSON.parse(row.payload) as StoredProject
  if (!project || typeof project !== 'object' || Array.isArray(project) || row.reportCount < 0 ||
      (project.ownerId !== undefined && project.ownerId !== row.ownerId) ||
      (project.id !== undefined && project.id !== id) ||
      (project.status !== undefined && project.status !== row.status) ||
      (project.revision !== undefined && project.revision !== row.revision))
    throw new Error('Inconsistent project record')
  // Older records can omit fields which are canonical columns of the table.
  project.id = id
  project.ownerId = row.ownerId
  project.revision = row.revision
  project.status = row.status
  if ([project.members, project.milestones, project.links].some((v) => v !== undefined && !Array.isArray(v)) ||
      (project.workbench !== undefined && (!project.workbench || typeof project.workbench !== 'object' ||
        Array.isArray(project.workbench) || Object.hasOwn(project.workbench, 'reports'))))
    throw new Error('Malformed project sections')
  project.members ??= []
  project.milestones ??= []
  project.links ??= []
  // Only newly created reports may enter the write set. Existing reports stay
  // inside SQLite; never serialize this working copy as the whole document.
  if (project.workbench) project.workbench.reports = []
  const reports = row.reports ? JSON.parse(row.reports) as ReportSummary[] : []
  if (mode === 'detail' && reports.length !== row.reportCount) throw new Error('Incomplete archive directory')
  return { project, updatedAt: row.updatedAt, reportCount: row.reportCount, reports }
}

// Paths come exclusively from server code. Changes are immutable in core.mjs
// and changes.ts; preserve unknown legacy fields and sections we did not read.
function projectPatch(before: StoredProject, after: StoredProject) {
  const paths: string[] = []
  const values: string[] = []
  function set(path: string, value: unknown) {
    if (value === undefined) throw new Error('Missing project field')
    paths.push(`'${path}',json(?)`)
    values.push(JSON.stringify(value))
  }
  function change(path: string, oldValue: unknown, newValue: unknown) {
    if (oldValue === newValue) return
    if (Array.isArray(oldValue) && Array.isArray(newValue)) {
      if (newValue.length === oldValue.length + 1 && oldValue.every((v, i) => v === newValue[i]))
        return set(path + '[#]', newValue[oldValue.length])
      if (oldValue.length === newValue.length) {
        const index = oldValue.findIndex((v, i) => v !== newValue[i])
        if (index < 0) return
        if (oldValue.every((v, i) => i === index || v === newValue[i]))
          return set(`${path}[${index}]`, newValue[index])
      }
    }
    set(path, newValue)
  }
  for (const key of ['title', 'question', 'description', 'status', 'revision', 'members', 'milestones', 'links'] as const)
    change('$.' + key, before[key], after[key])
  if (after.lastWrite) set('$.lastWrite', after.lastWrite)
  const base = !after.lastWrite && before.lastWrite ? "json_remove(p.payload,'$.lastWrite')" : 'p.payload'
  const work = after.workbench
  if (work && !before.workbench) set('$.workbench', work)
  if (work && before.workbench) {
    for (const key of ['materials', 'entities', 'theme', 'purpose', 'plan', 'progress', 'review', 'hypotheses', 'draft'] as const)
      change('$.workbench.' + key, before.workbench[key], work[key])
    // Keep newest-first order without returning the old array to the Worker.
    // json_extract returns a valid minified array. The final json() validates
    // the combined array, retaining duplicate identities and legacy fields.
    if (work.reports.length) {
      if (work.reports.length !== 1 || before.workbench.reports.length)
        throw new Error('Unexpected archive replacement')
      paths.push(`'$.workbench.reports',json('[' || json(?) || CASE
        WHEN json_array_length(p.payload,'$.workbench.reports')>0
        THEN ',' || substr(json_extract(p.payload,'$.workbench.reports'),2) ELSE ']' END)`)
      values.push(JSON.stringify(work.reports[0]))
    }
  }
  return { sql: `json_set(${base},${paths.join(',')})`, values }
}

export async function writeProject(db: Db, actor: string, before: StoredProject, after: StoredProject, now: string) {
  if (after.id !== before.id || after.ownerId !== before.ownerId || after.revision !== before.revision + 1)
    throw new Error('Invalid project transition')
  const patch = projectPatch(before, after)
  const work = after.workbench !== undefined
  if (work && actor !== before.ownerId) return false
  let scope = `p.id=? AND p.owner_id=? AND p.status=? AND p.revision=? AND (${membershipScope})`
  const guard = [before.id, before.ownerId, before.status, before.revision, ...scopeArgs(actor)]
  // A legacy writer can revoke or downgrade a role without bumping the
  // revision. An invitation alone cannot authorize a collaborator's edit.
  if (actor === before.ownerId && after.members !== before.members) {
    const invitation = after.members.find((m) => m.state === 'pending' && !before.members.includes(m))
    if (invitation) {
      scope += ' AND EXISTS (' + eligiblePair + ')'
      guard.push(...pairArgs(actor, invitation.userId, true))
    }
  }
  if (actor !== before.ownerId) {
    if (before.title !== after.title || before.question !== after.question || before.description !== after.description ||
        before.status !== after.status || before.milestones !== after.milestones) return false
    const member = before.members.find((m) => m.userId === actor && m.state === 'active')
      ?? before.members.find((m) => m.userId === actor && m.state === 'pending')
    if (!member || (member.state === 'pending' && after.links.length > before.links.length)) return false
    scope += " AND EXISTS (SELECT 1 FROM json_each(p.payload,'$.members') m WHERE m.type='object'" +
      " AND json_extract(m.value,'$.userId')=? AND json_extract(m.value,'$.state')=?"
    guard.push(actor, member.state)
    if (member.key !== undefined) {
      scope += " AND json_extract(m.value,'$.key')=?"
      guard.push(member.key)
    }
    scope += ')'
  }
  if (after.links.length > before.links.length) {
    const note = after.links.at(-1)
    if (note?.ownerId !== actor) return false
    scope += " AND EXISTS (SELECT 1 FROM entries WHERE user_id=? AND id=? AND folder='active')"
    guard.push(actor, note.noteId)
  }
  // Do not let a metadata-only read accidentally replace an existing workbench.
  // Check the exact encoded size including old archives and the new receipt,
  // under the same compare-and-set as the write, with one materialized patch.
  const result = work
    ? await db.prepare(`WITH candidate AS MATERIALIZED (
          SELECT ${patch.sql} AS updated FROM research_projects p WHERE ${scope}
          ${before.workbench ? '' : "AND json_type(p.payload,'$.workbench') IS NULL"}
        )
        UPDATE research_projects SET payload=(SELECT updated FROM candidate),status=?,revision=?,updated_at=?
        WHERE id=? AND (SELECT length(CAST(updated AS BLOB)) FROM candidate)<=850000`)
        .bind(...patch.values, ...guard, after.status, after.revision, now, before.id).run()
    : await db.prepare(`UPDATE research_projects AS p SET payload=${patch.sql},status=?,revision=?,updated_at=?
        WHERE ${scope}`)
        .bind(...patch.values, after.status, after.revision, now, ...guard).run()
  return !!result.meta.changes
}
