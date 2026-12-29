export type Question = {
  id: number
  stem: string
  options: string[]
  answer: string
  analysis: string
  points: number
  tag: string
}
export type Block = {
  title: string
  source: string
  sourceUrl: string
  note: string
  text: string
  questions: Question[]
}
export type Page = 'study' | 'paper' | 'research' | 'reader'
export type Attempt = { id: string; answers: Record<number, string>; seconds: number }
export type State = {
  edition: string
  rev: number
  active: Attempt
  history: Attempt[]
  index: number
  flags: number[]
  notes: [string, string]
  pinned: [boolean, boolean]
  current: 0 | 1
  reflection: string
}
export function newState(edition: string, id: string): State {
  return {
    edition,
    rev: 0,
    active: { id, answers: {}, seconds: 0 },
    history: [],
    index: 0,
    flags: [],
    notes: ['', ''],
    pinned: [false, false],
    current: 0,
    reflection: '',
  }
}
export function verify(input: unknown, edition: string, qs: Question[]): input is State {
  if (!input || typeof input !== 'object') return false
  const s = input as State
  const index = (x: number) => Number.isSafeInteger(x) && x >= 0 && x < qs.length
  const attempt = (x: Attempt) =>
    !!x &&
    typeof x.id === 'string' &&
    x.id.length > 0 &&
    Number.isSafeInteger(x.seconds) &&
    x.seconds >= 0 &&
    x.answers &&
    typeof x.answers === 'object' &&
    !Array.isArray(x.answers) &&
    Object.entries(x.answers).every(
      ([k, v]) => qs.some((q) => String(q.id) === k) && typeof v === 'string' && /^[ABCD]$/.test(v),
    )
  return (
    s.edition === edition &&
    Number.isSafeInteger(s.rev) &&
    s.rev >= 0 &&
    index(s.index) &&
    Array.isArray(s.flags) &&
    s.flags.every(index) &&
    Array.isArray(s.notes) &&
    s.notes.length === 2 &&
    s.notes.every((n) => typeof n === 'string') &&
    Array.isArray(s.pinned) &&
    s.pinned.length === 2 &&
    s.pinned.every((n) => typeof n === 'boolean') &&
    [0, 1].includes(s.current) &&
    typeof s.reflection === 'string' &&
    attempt(s.active) &&
    Array.isArray(s.history) &&
    s.history.every(attempt) &&
    s.history.length === new Set(s.history.map((h) => h.id)).size &&
    s.history.every((h) => {
      if (!Object.keys(h.answers).length) return false
      if (h.id !== s.active.id) return true
      return (
        h.seconds === s.active.seconds &&
        qs.every((q) => h.answers[q.id] === s.active.answers[q.id])
      )
    })
  )
}
export const finished = (s: State) => s.history.some((a) => a.id === s.active.id)
export function lock(s: State): State {
  if (finished(s) || !Object.keys(s.active.answers).length) return s
  return { ...s, history: [...s.history, { ...s.active, answers: { ...s.active.answers } }] }
}
export function restart(s: State, id: string): State {
  if (!finished(s) || s.history.some((h) => h.id === id)) return s
  return { ...s, active: { id, seconds: 0, answers: {} }, flags: [], index: 0 }
}
export function grade(a: Attempt, questions: Question[]) {
  return questions.reduce((sum, q) => sum + (q.answer === a.answers[q.id] ? q.points : 0), 0)
}
export function toggle(xs: number[], i: number) {
  return xs.includes(i) ? xs.filter((x) => x !== i) : [...xs, i]
}
export function route(h: string): Page {
  switch (h) {
    case '#paper':
      return 'paper'
    case '#research':
      return 'research'
    case '#reader':
      return 'reader'
    default:
      return 'study'
  }
}
// A tab-local store, not an implementation of server-side locking or authentication.
type Store = Pick<Storage, 'getItem' | 'setItem'>
export function drafts(storage: Store, key: string, edition: string, qs: Question[]) {
  const load = (): State | null => {
    const raw = storage.getItem(key)
    if (raw === null) return null
    const parsed: unknown = JSON.parse(raw)
    if (!verify(parsed, edition, qs)) throw Error('invalid revision')
    return parsed
  }
  return {
    load,
    write(s: State) {
      if (!verify(s, edition, qs)) throw Error('invalid payload')
      const current = load()
      if ((current?.rev ?? 0) !== s.rev) throw Error('conflict')
      const next = { ...s, rev: s.rev + 1 }
      const raw = JSON.stringify(next)
      storage.setItem(key, raw)
      if (storage.getItem(key) !== raw) throw Error('unconfirmed')
      return next
    },
  }
}

// The storage transaction belongs to the user action or clock tick. React
// subscribes to the confirmed revision and never writes while rendering.
export function draftSession(initial: State, cache?: ReturnType<typeof drafts>) {
  let snapshot = { value: initial, saved: !!cache }
  const readers = new Set<() => void>()
  return {
    subscribe(read: () => void) {
      readers.add(read)
      return () => { readers.delete(read) }
    },
    snapshot: () => snapshot,
    update(action: State | ((prior: State) => State)) {
      const previous = snapshot.value
      const next = typeof action === 'function' ? action(previous) : action
      if (next === previous) return
      const value = { ...next, rev: previous.rev }
      try {
        snapshot = cache ? { value: cache.write(value), saved: true } : { value, saved: false }
      } catch {
        snapshot = { value, saved: false }
      }
      for (const read of readers) read()
    },
  }
}
