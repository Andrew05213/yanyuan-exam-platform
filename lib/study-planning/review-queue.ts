import type { storage } from '../../db/store'
import { bad, day, safeId, type Source } from './workspace'
type Db = ReturnType<typeof storage>
type Kind = 'error-review' | 'note-review'
type Item = {
  id: string
  title: string
  due: string
  level: number
  revision: string | null
  at: string | null
}
export async function candidateId(kind: string, sourceId: string) {
  const raw = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(kind + ':' + sourceId))
  return (
    kind +
    '-' +
    Array.from(new Uint8Array(raw))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('')
  )
}
export function requestedError(id: unknown) {
  if (id == null || id === '') return ''
  if (!safeId(id) || id.length > 90) throw bad()
  return id
}
// Older sites can read and reschedule without the additive mapping. A direct
// source is still looked up by owner. Never infer an owner from a task key.
export async function hasReviewSource(db: Db) {
  const fields = await db.prepare('PRAGMA table_info(study_review_reschedules)').all<{ name: string }>()
  return fields.results.some((f) => f.name === 'source_id')
}
export async function reviewQueue(
  db: Db,
  uid: string,
  date: string,
  focus = '',
  page?: { kind: Kind; offset: number },
  noteFocus = '',
) {
  const indexed = await hasReviewSource(db)
  async function read(kind: Kind, limit: number) {
    if (page && page.kind !== kind) return { items: [] as Source[], more: false }
    const isNote = kind === 'note-review'
    const table = isNote
      ? "SELECT id,title,review_on initial_due,updated_at FROM entries WHERE user_id=?1 AND folder='active' AND length(trim(content))>0 AND review_on IS NOT NULL AND review_on<>''"
      : "SELECT id,title,?2 initial_due,updated_at FROM archive_records WHERE owner_id=?1 AND kind='error-set'"
    // All sort keys originate in private tables. A linked target and current
    // plan sources stay reachable even outside the first page. A scheduled
    // review that is due takes precedence over unscheduled recent additions.
    const mapping = indexed ? 'o.source_id' : 'NULL'
    const sql = `WITH live AS (${table}),
      feedback AS (
        SELECT e.source_id,e.task_id,e.level,e.due,e.occurred_at
        FROM study_review_events e
        WHERE e.user_id=?1 AND e.day<=?2 AND e.kind=?3
        AND e.day=(SELECT max(m.day) FROM study_review_events m WHERE m.user_id=?1 AND m.task_id=e.task_id AND m.day<=?2)
      ),
      scheduled AS (
        SELECT coalesce(${mapping},hint.source_id) source_id,o.task_id,o.due,o.version,o.updated_at FROM study_review_reschedules o LEFT JOIN feedback hint ON hint.task_id=o.task_id
        WHERE o.user_id=?1 AND o.day<=?2 AND o.task_id LIKE ?3||'-%'
      ),
      pinned AS (
        SELECT json_extract(t.value,'$.sourceId') id FROM study_day_plans p,json_each(p.payload,'$.tasks') t
        WHERE p.user_id=?1 AND p.day=?2 AND json_extract(t.value,'$.kind')=?3
      ),
      effective AS (
        SELECT l.id,l.title,l.updated_at,coalesce(f.level,0) level,f.occurred_at AS at,o.version AS revision,
        CASE WHEN o.due IS NOT NULL AND (f.occurred_at IS NULL OR o.updated_at>=f.occurred_at) THEN o.due
             ELSE coalesce(f.due,l.initial_due) END due,
        CASE WHEN f.source_id IS NOT NULL OR o.source_id IS NOT NULL THEN 1 ELSE 0 END intentional
        FROM live l LEFT JOIN feedback f ON f.source_id=l.id
        LEFT JOIN scheduled o ON o.source_id=l.id
      )
      SELECT id,title,due,level,at,revision FROM effective
      ORDER BY CASE WHEN ?4=1 THEN 0 WHEN id=?5 THEN 0 WHEN id IN (SELECT id FROM pinned) THEN 1 ELSE 2 END,
        CASE WHEN due<=?2 AND intentional=1 THEN 0 WHEN due<=?2 THEN 1 ELSE 2 END,
        due ASC,${isNote ? '' : 'updated_at DESC,'}id
      LIMIT ?6 OFFSET ?7`
    const result = await db
      .prepare(sql)
      .bind(uid, date, kind, page ? 1 : 0, isNote ? noteFocus : focus, limit + 1, page?.offset ?? 0)
      .all<Item>()
    const rows = result.results.slice(0, limit).filter((r) => safeId(r.id))
    const ids = await Promise.all(rows.map((r) => candidateId(kind, r.id)))
    // Old adjustments did not store the source ID. Resolve their opaque task
    // IDs only after checking the current owner's visible page of sources.
    const old = await db
      .prepare(
        `SELECT task_id AS id,due,version,updated_at AS at FROM study_review_reschedules
      WHERE user_id=? AND day<=? AND task_id IN (SELECT value FROM json_each(?))${indexed ? ' AND source_id IS NULL' : ''}`,
      )
      .bind(uid, date, JSON.stringify(ids))
      .all<{ id: string; due: string; version: string; at: string }>()
    const oldById = new Map(old.results.map((o) => [o.id, o]))
    const items: Source[] = []
    rows.forEach((r, i) => {
      const id = ids[i],
        legacy = oldById.get(id)
      const due = legacy && (!r.at || legacy.at >= r.at) ? legacy.due : r.due
      try {
        day(due)
      } catch {
        return
      }
      items.push({
        id,
        kind,
        sourceId: r.id,
        title: r.title.trim().slice(0, 200) || '未命名任务',
        due,
        subject: isNote ? '研究' : '其他',
        track: isNote ? '阅读研究' : '通用训练',
        href: (isNote ? '/reading-notes#note/' : '#mistake/') + encodeURIComponent(r.id),
        sourceLabel: isNote ? '到期笔记' : '已保存错题组',
        priority: isNote ? 2 : 1,
        minutes: isNote ? 15 : 20,
        level: r.level,
        rescheduleVersion: legacy?.version ?? r.revision ?? null,
      })
    })
    return { items, more: result.results.length > limit }
  }
  const [notes, errors] = await Promise.all([read('note-review', 60), read('error-review', 40)])
  const items = [...notes.items, ...errors.items].sort((a, b) => String(a.due).localeCompare(String(b.due)))
  return {
    items,
    indexed,
    truncated: notes.more || errors.more,
    more: { notes: notes.more, errors: errors.more },
  }
}
