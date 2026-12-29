import { isRecord, isSafeInteger } from '../../../lib/value-guards'
import { candidateId, requestedError, reviewQueue } from '../../../lib/study-planning/review-queue'
import { storage } from '../../../db/store'
import {
  AccessError,
  principal,
  privateHeaders,
  readLimitedText,
  sameOrigin,
  fail,
} from '../../../lib/user-access'
import { admissionPlan, assessAdmissions } from '../../../lib/admissions/plan'
import {
  bad,
  stale,
  today,
  day,
  shift,
  weekStart,
  safeId,
  empty,
  draft,
  appendManualTask,
  feedback,
  extra,
  reflection,
  stats,
  type Source,
  type DayPlan,
} from '../../../lib/study-planning/workspace'
import { preferences, defaults, weekPlans } from '../../../lib/study-planning/preferences'
export const dynamic = 'force-dynamic'
const reply = (data: unknown) => Response.json(data, { headers: privateHeaders })
type Row = { day: string; version: string; payload: string }
type Db = ReturnType<typeof storage>
const read = (r: Row) => JSON.parse(r.payload) as DayPlan
const readDay = (db: Db, uid: string, date: string) =>
  db
    .prepare('SELECT day,version,payload FROM study_day_plans WHERE user_id=? AND day=?')
    .bind(uid, date)
    .first<Row>()
const dateInput = (v: unknown) => {
  const d = day(v)
  if (d > shift(today(), 90)) throw bad()
  return d
}
async function sources(db: Db, uid: string, date: string, focus = '') {
  // Strict owner scope for new planner, no legacy-owner fallback or shared project body.
  const [queue, training, admissions, projects] = await Promise.all([
    reviewQueue(db, uid, date, focus),
    db
      .prepare(
        "SELECT id,kind,title FROM archive_records WHERE owner_id=? AND kind IN ('essay','oral-attempt','packet') ORDER BY updated_at DESC,id LIMIT 31",
      )
      .bind(uid)
      .all<{ id: string; kind: string; title: string }>(),
    db.prepare('SELECT payload FROM admissions_plans WHERE user_id=?').bind(uid).first<{ payload: string }>(),
    db
      .prepare(
        "SELECT p.id AS projectId,json_extract(p.payload,'$.title') AS projectTitle,json_extract(m.value,'$.id') AS milestoneId,json_extract(m.value,'$.title') AS title FROM research_projects p,json_each(p.payload,'$.milestones') m WHERE p.owner_id=? AND p.status='active' AND json_extract(m.value,'$.done')=0 ORDER BY p.updated_at DESC,p.id,m.key LIMIT 31",
      )
      .bind(uid)
      .all<{ projectId: string; projectTitle: string; milestoneId: string; title: string }>(),
  ])
  const out: Source[] = [...queue.items]
  async function add(
    kind: Source['kind'],
    sourceId: string,
    title: string,
    due: string | null,
    subject: string,
    track: string,
    href: string,
    sourceLabel: string,
    priority: number,
    minutes: number,
  ) {
    if (!safeId(sourceId)) return
    const id = await candidateId(kind, sourceId)
    // Keep source metadata current, private and short. Invalid historical dates are omitted.
    if (due !== null)
      try {
        day(due)
      } catch {
        return
      }
    out.push({
      id,
      kind,
      sourceId,
      title: title.trim().slice(0, 200) || '未命名任务',
      due,
      subject,
      track: track.slice(0, 80),
      href,
      sourceLabel,
      priority,
      minutes,
      level: 0,
      rescheduleVersion: null,
    })
  }
  for (const item of training.results.slice(0, 30)) {
    const isEssay = item.kind === 'essay',
      isOral = item.kind === 'oral-attempt'
    const href = (isEssay ? '#essay/' : isOral ? '#attempt/' : '#packet/') + encodeURIComponent(item.id)
    await add(
      'target-training',
      item.id,
      item.title,
      null,
      '其他',
      isEssay ? '作文与翻译' : isOral ? '口试训练' : '笔试训练',
      href,
      isEssay ? '作文原稿与批改' : isOral ? '口试录音与反馈' : '已保存训练卷',
      1,
      20,
    )
  }
  if (admissions) {
    const plan = admissionPlan(JSON.parse(admissions.payload)),
      a = assessAdmissions(plan)
    for (const s of a.results.filter((x) => x.status !== 'excluded').slice(0, 10)) {
      if (s.task)
        await add(
          'target-training',
          s.id + '_' + s.task.id,
          s.name + ' · ' + s.task.title,
          null,
          '英语',
          s.name,
          '#task/' + encodeURIComponent(s.id) + '/' + encodeURIComponent(s.task.id),
          '择校关联训练（非录取判断）',
          s.firstChoice ? 2 : 1,
          25,
        )
      else
        await add(
          'target-training',
          s.id,
          s.name + ' · 通用口试练习',
          null,
          '英语',
          s.name,
          '#oral',
          '择校关联训练（通用）',
          s.firstChoice ? 2 : 1,
          25,
        )
    }
  }
  for (const p of projects.results.slice(0, 30))
    await add(
      'project',
      p.projectId + '_' + p.milestoneId,
      p.title,
      null,
      '研究',
      p.projectTitle,
      '#projects',
      '本人研究里程碑',
      1,
      25,
    )
  return {
    items: out,
    more: queue.more,
    truncated: queue.truncated || projects.results.length > 30 || training.results.length > 30,
  }
}
async function reschedule(db: Db, uid: string, date: string, b: Record<string, unknown>) {
  if (date !== today() || !safeId(b.taskId)) throw bad()
  const due = day(b.due)
  if (due < date || due > shift(date, 365)) throw bad()
  if (b.reviewNote != null && !safeId(b.reviewNote)) throw bad()
  const pool = await reviewQueue(db, uid, date, requestedError(b.reviewError), undefined, b.reviewNote ?? undefined),
    source = pool.items.find((t) => t.id === b.taskId && ['note-review', 'error-review'].includes(t.kind))
  if (!source) throw new AccessError('复习来源不可用。', 404)
  const expected = b.rescheduleVersion
  if (expected !== null && (typeof expected !== 'string' || expected.length > 64)) throw bad()
  if (
    b.requestId !== undefined &&
    (typeof b.requestId !== 'string' ||
      !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(b.requestId))
  )
    throw bad()
  const version = b.requestId
      ? await tokenFor({ uid, task: source.id, expected, date, due, requestId: b.requestId })
      : crypto.randomUUID(),
    stamp = new Date().toISOString()
  if (expected !== source.rescheduleVersion) {
    if (b.requestId && source.rescheduleVersion === version && source.due === due)
      return reply({ ok: true, due, rescheduleVersion: version, replayed: true })
    throw stale()
  }
  if (version === expected) throw bad()
  const column = pool.indexed ? ',source_id' : ''
  const placeholder = pool.indexed ? ',?' : ''
  const assignment = pool.indexed ? ',source_id=?' : ''
  const mapped = pool.indexed ? [source.sourceId] : []
  const q =
    expected === null
      ? db
          .prepare(
            'INSERT INTO study_review_reschedules(user_id,task_id,day,due,version,updated_at' +
              column +
              ') VALUES(?,?,?,?,?,?' +
              placeholder +
              ') ON CONFLICT(user_id,task_id) DO NOTHING',
          )
          .bind(uid, source.id, date, due, version, stamp, ...mapped)
      : db
          .prepare(
            'UPDATE study_review_reschedules SET day=?,due=?,version=?,updated_at=?' +
              assignment +
              ' WHERE user_id=? AND task_id=? AND version=?',
          )
          .bind(date, due, version, stamp, ...mapped, uid, source.id, expected)
  if (!(await q.run()).meta.changes) {
    if (b.requestId) {
      const row = await db
        .prepare('SELECT day,due,version FROM study_review_reschedules WHERE user_id=? AND task_id=?')
        .bind(uid, source.id)
        .first<{ day: string; due: string; version: string }>()
      if (row?.day === date && row.due === due && row.version === version)
        return reply({ ok: true, due, rescheduleVersion: version, replayed: true })
    }
    throw stale()
  }
  return reply({ ok: true, due, rescheduleVersion: version })
}
async function prefRow(db: Db, uid: string) {
  return db
    .prepare('SELECT payload,version FROM study_plan_preferences WHERE user_id=?')
    .bind(uid)
    .first<{ payload: string; version: string }>()
}
async function savePreferences(db: Db, uid: string, b: Record<string, unknown>) {
  const p = preferences(b.preferences),
    expected = b.preferencesVersion
  if (expected !== null && (typeof expected !== 'string' || !expected || expected.length > 64)) throw bad()
  const version = crypto.randomUUID(),
    stamp = new Date().toISOString(),
    payload = JSON.stringify(p)
  const stmt =
    expected === null
      ? db
          .prepare(
            'INSERT INTO study_plan_preferences(user_id,version,payload,updated_at) VALUES(?,?,?,?) ON CONFLICT(user_id) DO NOTHING',
          )
          .bind(uid, version, payload, stamp)
      : db
          .prepare(
            'UPDATE study_plan_preferences SET version=?,payload=?,updated_at=? WHERE user_id=? AND version=?',
          )
          .bind(version, payload, stamp, uid, expected)
  if (!(await stmt.run()).meta.changes) throw stale()
  return reply({ preferences: p, preferencesVersion: version })
}
async function tokenFor(value: unknown) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(value)))
  return Array.from(new Uint8Array(bytes))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}
async function weekAction(db: Db, uid: string, date: string, b: Record<string, unknown>) {
  const start = weekStart(date),
    dates = Array.from({ length: 7 }, (_, i) => shift(start, i)),
    now = today()
  if (dates[6] < now || dates[6] > shift(now, 90)) throw bad()
  const [setting, rows, pool] = await Promise.all([
    prefRow(db, uid),
    db
      .prepare(
        'SELECT day,version,payload FROM study_day_plans WHERE user_id=? AND day>=? AND day<=? ORDER BY day',
      )
      .bind(uid, start, dates[6])
      .all<Row>(),
    sources(db, uid, now),
  ])
  const p = setting ? preferences(JSON.parse(setting.payload)) : defaults(),
    version = setting?.version ?? null
  if (b.preferencesVersion !== version) throw stale()
  const plans = weekPlans(dates, p, rows.results.map(read), pool.items, now)
  const token = await tokenFor({
    uid,
    start,
    version,
    existing: rows.results.map((r) => [r.day, r.version]),
    plans,
  })
  if (b.action === 'week-preview')
    return reply({
      plans,
      token,
      skipped: dates.filter((d) => d < now || rows.results.some((r) => r.day === d)),
      truncated: pool.truncated,
    })
  if (b.token !== token) throw new AccessError('候选或已有计划已经变化，请重新预览整周。', 409)
  if (!plans.length) return reply({ saved: 0 })
  const payload = JSON.stringify(
    plans.map((plan) => ({ day: plan.date, version: crypto.randomUUID(), payload: JSON.stringify(plan) })),
  )
  // One SQLite statement, all-or-nothing. Guard against concurrent plan creation and settings edits.
  const sql =
    "INSERT INTO study_day_plans(user_id,day,version,payload,updated_at) SELECT ?,json_extract(j.value,'$.day'),json_extract(j.value,'$.version'),json_extract(j.value,'$.payload'),? FROM json_each(?) j WHERE NOT EXISTS(SELECT 1 FROM study_day_plans d JOIN json_each(?) k ON d.day=json_extract(k.value,'$.day') WHERE d.user_id=?) AND (SELECT version FROM study_plan_preferences WHERE user_id=?) IS ? RETURNING day"
  const r = await db
    .prepare(sql)
    .bind(uid, new Date().toISOString(), payload, payload, uid, uid, version)
    .all<{ day: string }>()
  if (r.results.length !== plans.length) throw stale()
  return reply({ saved: plans.length })
}
async function persist(db: Db, uid: string, plan: DayPlan, version: unknown) {
  if (version !== null && (typeof version !== 'string' || !version || version.length > 64)) throw bad()
  const next = crypto.randomUUID(),
    payload = JSON.stringify(plan),
    stamp = new Date().toISOString()
  if (new TextEncoder().encode(payload).length > 250000) throw bad()
  const stmt =
    version === null
      ? db
          .prepare(
            'INSERT INTO study_day_plans(user_id,day,version,payload,updated_at) VALUES(?,?,?,?,?) ON CONFLICT(user_id,day) DO NOTHING',
          )
          .bind(uid, plan.date, next, payload, stamp)
      : db
          .prepare(
            'UPDATE study_day_plans SET version=?,payload=?,updated_at=? WHERE user_id=? AND day=? AND version=?',
          )
          .bind(next, payload, stamp, uid, plan.date, version)
  if (!(await stmt.run()).meta.changes) throw stale()
  return reply({ plan, version: next })
}
function error(e: unknown) {
  return fail(e instanceof SyntaxError ? bad() : e, '学习计划暂不可用，请稍后重试。')
}
export async function GET(request: Request) {
  try {
    const { id } = principal(request),
      db = storage(),
      date = dateInput(new URL(request.url).searchParams.get('date') ?? today()),
      start = weekStart(date)
    const params = new URL(request.url).searchParams
    const focused = requestedError(params.get('reviewError'))
    if (params.has('queue')) {
      const kind = params.get('queue'),
        n = params.get('offset') ?? '0'
      if ((kind !== 'error-review' && kind !== 'note-review') || !/^\d{1,7}$/.test(n)) throw bad()
      const offset = Number(n),
        queue = await reviewQueue(db, id, date, '', { kind, offset })
      return reply({
        date,
        items: queue.items,
        next: queue.truncated ? offset + (kind === 'error-review' ? 40 : 60) : null,
      })
    }
    const monthStart = date.slice(0, 7) + '-01',
      monthEnd = shift(
        new Date(Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)), 1)).toISOString().slice(0, 10),
        -1,
      )
    const [row, week, pool, attempts, setting, history, month] = await Promise.all([
      readDay(db, id, date),
      db
        .prepare(
          'SELECT day,version,payload FROM study_day_plans WHERE user_id=? AND day>=? AND day<=? ORDER BY day',
        )
        .bind(id, start, shift(start, 6))
        .all<Row>(),
      sources(db, id, date, focused),
      db
        .prepare(
          "SELECT id,kind,title,created_at AS createdAt FROM archive_records WHERE owner_id=? AND kind IN (\'written-attempt\',\'oral-attempt\',\'review-attempt\',\'essay\') ORDER BY created_at DESC,id LIMIT 51",
        )
        .bind(id)
        .all<{ id: string; kind: string; title: string; createdAt: string }>(),
      prefRow(db, id),
      db
        .prepare(
          'SELECT day,task_id AS taskId,kind,outcome,level,due,occurred_at AS occurredAt FROM study_review_events WHERE user_id=? ORDER BY day DESC,task_id LIMIT 101',
        )
        .bind(id)
        .all<{
          day: string
          taskId: string
          kind: string
          outcome: string
          level: number
          due: string
          occurredAt: string
        }>(),
      db
        .prepare(
          'SELECT day,version,payload FROM study_day_plans WHERE user_id=? AND day>=? AND day<=? ORDER BY day',
        )
        .bind(id, monthStart, monthEnd)
        .all<Row>(),
    ])
    const pref = setting ? preferences(JSON.parse(setting.payload)) : defaults()
    const blank = empty(date)
    blank.budgetMinutes = pref.budgets[(new Date(date + 'T00:00:00Z').getUTCDay() + 6) % 7]
    const visibleHistory = history.results
      .slice(0, 100)
      .map((h) => ({
        ...h,
        title: pool.items.find((c) => c.id === h.taskId)?.title ?? '已不可用或未列出的复习来源',
      }))
    return reply({
      today: today(),
      date,
      version: row?.version ?? null,
      preferences: pref,
      preferencesVersion: setting?.version ?? null,
      reviewHistory: visibleHistory,
      reviewHistoryTruncated: history.results.length > 100,
      plan: row ? read(row) : blank,
      candidates: pool.items,
      more: pool.more,
      truncated: pool.truncated,
      attempts: attempts.results.slice(0, 50),
      attemptsTruncated: attempts.results.length > 50,
      week: Array.from({ length: 7 }, (_, i) => {
        const d = shift(start, i),
          r = week.results.find((x) => x.day === d)
        return { date: d, saved: !!r, ...stats(r ? [read(r)] : []) }
      }),
      weekStats: stats(week.results.map(read)),
      monthStart,
      monthEnd,
      monthStats: stats(month.results.map(read)),
    })
  } catch (e) {
    return error(e)
  }
}
export async function POST(request: Request) {
  try {
    const { id } = principal(request)
    sameOrigin(request)
    const b: unknown = JSON.parse(await readLimitedText(request, 60000))
    if (!isRecord(b)) throw bad()
    const date = dateInput(b.date),
      db = storage()
    if (b.action === 'preferences') return await savePreferences(db, id, b)
    if (b.action === 'reschedule') return await reschedule(db, id, date, b)
    if (b.action === 'week-preview' || b.action === 'week-save') return await weekAction(db, id, date, b)
    const row = await readDay(db, id, date)
    if ((row?.version ?? null) !== b.version) throw stale()
    const plan = row ? read(row) : empty(date)
    if (b.action === 'preview' || b.action === 'save') {
      const pool = await sources(db, id, date, requestedError(b.reviewError)),
        next = draft(plan, b, pool.items)
      const token = await tokenFor({ uid: id, version: b.version, plan: next })
      if (b.action === 'preview') return reply({ plan: next, version: row?.version ?? null, token })
      if (b.token !== undefined && b.token !== token) throw stale()
      return await persist(db, id, next, b.version)
    }
    if (b.action === 'add-task') {
      if (!row) {
        const setting = await prefRow(db, id)
        const pref = setting ? preferences(JSON.parse(setting.payload)) : defaults()
        plan.budgetMinutes = pref.budgets[(new Date(date + 'T00:00:00Z').getUTCDay() + 6) % 7]
      }
      return await persist(db, id, appendManualTask(plan, { id: b.id, title: b.title, minutes: b.minutes, expandBudget: b.expandBudget }), b.version)
    }
    let next: DayPlan
    switch (b.action) {
      case 'feedback': {
        if (!row) throw bad()
        const pool = await sources(db, id, date)
        next = feedback(
          plan,
          b,
          pool.items.find((s) => s.id === b.taskId),
        )
        // Only an owned, actual saved attempt may be associated. This remains manual completion.
        if (b.evidenceId === null) {
          next.tasks = next.tasks.map((t) => {
            if (t.id !== b.taskId) return t
            const rest = { ...t }
            delete rest.evidence
            return rest
          })
        } else if (b.evidenceId !== undefined) {
          if (!safeId(b.evidenceId)) throw bad()
          const record = await db
            .prepare(
              "SELECT id,kind FROM archive_records WHERE id=? AND owner_id=? AND kind IN ('written-attempt','oral-attempt','review-attempt','essay')",
            )
            .bind(b.evidenceId, id)
            .first<{ id: string; kind: string }>()
          if (!record) throw new AccessError('学习档案不存在或不可访问。', 404)
          next.tasks = next.tasks.map((t) => (t.id === b.taskId ? { ...t, evidence: record } : t))
        }
        break
      }
      case 'set-budget':
        if (!isSafeInteger(b.budgetMinutes) || b.budgetMinutes < 0 || b.budgetMinutes > 180) throw bad()
        next = { ...plan, budgetMinutes: b.budgetMinutes }
        break
      case 'extra':
        next = extra(plan, b)
        break
      case 'reflection':
        next = reflection(plan, b)
        break
      case 'remove-extra':
        if (!row || !safeId(b.id) || !plan.extra.some((t) => t.id === b.id)) throw bad()
        next = { ...plan, extra: plan.extra.filter((t) => t.id !== b.id) }
        break
      case 'delete': {
        if (!row || b.confirm !== true) throw bad()
        const r = await db
          .prepare('DELETE FROM study_day_plans WHERE user_id=? AND day=? AND version=?')
          .bind(id, date, b.version)
          .run()
        if (!r.meta.changes) throw stale()
        return reply({ ok: true })
      }
      default:
        throw bad()
    }
    return await persist(db, id, next, b.version)
  } catch (e) {
    return error(e)
  }
}
