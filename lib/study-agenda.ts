// Browser and test uses one owner-scoped summary. Return no answer text.
type Raw = Record<string, unknown>
type Packet = { id: string; title?: string }
function num(value: unknown, max = 1_000_000) {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value <= max ? value : 0
}
const validId = (id: unknown): id is string => typeof id === 'string' && /^[A-Za-z0-9_-]{1,100}$/.test(id)
const record = (value: unknown): value is Raw => !!value && typeof value === 'object' && !Array.isArray(value)
export function summarizeLocal(id: string, data: unknown, latest?: Packet | null, openId?: string) {
  if (
    !validId(id) ||
    !record(data) ||
    !record(data.answers) ||
    (data.format !== undefined && data.format !== 2)
  )
    return null
  if (data.cloudSaved !== true && id !== latest?.id && id !== openId) return null
  const answered = Object.entries(data.answers).filter(
    ([id, value]) => /^\d{1,6}$/.test(id) && typeof value === 'string' && value.trim(),
  ).length
  const flagged = Array.isArray(data.flags)
    ? new Set(data.flags.filter((q) => typeof q === 'string' && /^\d{1,6}$/.test(q))).size
    : 0
  const pending = record(data.pending)
  const selfReview = record(data.mark)
  const elapsedSeconds = typeof data.elapsedSeconds === 'number' ? num(Math.floor(data.elapsedSeconds)) : 0
  if (!answered && !flagged && !pending && !selfReview && !elapsedSeconds) return null
  const position = num(Number(data.position), 999999) || null
  const count = num(data.count, 1000) || null
  return {
    id,
    title:
      typeof data.title === 'string'
        ? data.title.slice(0, 180)
        : latest?.id === id
          ? latest.title
          : undefined,
    answered,
    flagged,
    pending,
    selfReview,
    position,
    count,
    elapsedSeconds,
    updatedAt: num(data.updatedAt, Number.MAX_SAFE_INTEGER),
  }
}
type Summary = NonNullable<ReturnType<typeof summarizeLocal>>
export function preferred(previous: Summary | null, next: Summary) {
  if (!previous) return next
  if (previous.pending !== next.pending) return next.pending ? next : previous
  return next.updatedAt > previous.updatedAt ? next : previous
}
function path(href: unknown) {
  return typeof href === 'string' &&
    /^(?:#(?:essay|attempt|packet|mistake)\/[A-Za-z0-9_-]{1,100}|#task\/[A-Za-z0-9_-]{1,100}\/[A-Za-z0-9_-]{1,100}(?:\/[A-Za-z0-9_-]{1,100})?|#(?:studio|oral|writing|mistakes|admissions|saved|projects|schools|library|report)|\/reading-notes#note\/[A-Za-z0-9_-]{1,100})$/.test(
      href,
    )
    ? href
    : null
}
export function daySummary(date: string, tasks: unknown, candidates: unknown) {
  const list = Array.isArray(tasks) ? tasks.filter(record) : []
  const open = list.filter((t) => t.status === 'planned' || t.status === 'partial')
  const done = list.filter((t) => t.status === 'done').length
  const skipped = list.filter((t) => t.status === 'skipped').length
  const minutes = list.reduce((sum, t) => sum + num(t.actualMinutes, 1440), 0)
  const planned = list.reduce((sum, t) => sum + num(t.minutes, 1440), 0)
  const reviews = (Array.isArray(candidates) ? candidates.filter(record) : [])
    .filter(
      (t) =>
        t.kind === 'error-review' &&
        typeof t.due === 'string' &&
        /^\d{4}-\d{2}-\d{2}$/.test(t.due) &&
        t.due <= date &&
        path(t.href) &&
        !list.some((saved) => saved.id === t.id && (saved.status === 'done' || saved.status === 'skipped')),
    )
    .sort((a, b) => String(a.due).localeCompare(String(b.due)))
  return {
    done,
    skipped,
    total: list.length,
    open: open.length,
    minutes,
    planned,
    next: open.slice(0, 3).map((t) => ({
      title: typeof t.title === 'string' ? t.title.slice(0, 200) : '学习任务',
      status: t.status === 'partial' ? '继续' : '待完成',
      minutes: num(t.minutes, 1440),
      href: path(t.href),
    })),
    reviews: reviews.length,
    reviewPath: path(reviews[0]?.href),
  }
}
