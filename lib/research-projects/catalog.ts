import { entities } from '../../app/literature/atlas/network'
import { humanitiesGraph } from '../humanities/graph-source'
import { readLibrary } from '../references/store'
import { str, type Db, type Kind } from './model'

export async function options(db: Db, owner: string, kind: Kind, query: string, projectId: string) {
  const term = str(query, 120).normalize('NFKC').toLowerCase()
  const matches = (s: string) => s.normalize('NFKC').toLowerCase().includes(term)
  switch (kind) {
    case 'entity':
      return entities
        .filter((e) => matches(e.name + ' ' + e.alias))
        .slice(0, 30)
        .map((e) => ({ id: e.id, title: e.name }))
    case 'reference':
      return (await readLibrary(db, owner)).state.items
        .filter((r) => matches(r.title + ' ' + r.authors.join(' ')))
        .slice(0, 30)
        .map((r) => ({ id: r.id, title: r.title }))
    case 'report':
      return (
        await db
          .prepare(
            "SELECT json_extract(r.value,'$.id') AS id,json_extract(r.value,'$.report.title') AS title FROM research_projects p,json_each(p.payload,'$.workbench.reports') r WHERE p.owner_id=? AND p.status!='deleted' AND instr(lower(json_extract(r.value,'$.report.title')),?)>0 ORDER BY json_extract(r.value,'$.at') DESC,id LIMIT 30",
          )
          .bind(owner, term)
          .all()
      ).results
    case 'note':
      return (
        await db
          .prepare(
            "SELECT id,title FROM entries WHERE user_id=? AND folder='active' AND instr(lower(title),?)>0 ORDER BY updated_at DESC,id LIMIT 30",
          )
          .bind(owner, term)
          .all()
      ).results
    case 'text':
      return (
        await db
          .prepare(
            "SELECT text_id AS id,revision,json_extract(metadata,'$.title') AS title FROM dh_text_versions WHERE user_id=? AND instr(lower(json_extract(metadata,'$.title')),?)>0 ORDER BY created_at DESC,revision DESC LIMIT 30",
          )
          .bind(owner, term)
          .all()
      ).results
    case 'analysis':
      return (await humanitiesGraph(db, owner)).input.analyses
        .filter((a) => matches(a.title))
        .slice(0, 30)
        .map((a) => ({ id: a.id, title: a.title }))
    case 'ai':
      return (
        await db
          .prepare(
            "SELECT id,json_extract(payload,'$.title') AS title FROM private_research_runs WHERE user_id=? AND json_extract(payload,'$.projectId')=? ORDER BY updated_at DESC,id LIMIT 20",
          )
          .bind(owner, projectId)
          .all()
      ).results
  }
}
