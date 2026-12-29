'use client'

// The independent React pages use the same identity lifecycle as index.html.
// No global fetch wrapping. The Worker still verifies each request against
// the gateway identity. Never turn a failed session read into a guest login.
type Snapshot = { authenticated: boolean; userId?: string }
declare const StudySession: {
  markerValue(): string | null | undefined
  bind(value: unknown, initial: string | null | undefined): void
  request(path: string, options?: RequestInit): Promise<Response>
  current(): boolean
  end(): void
}
declare const OfflineWorkspace: { init(value: unknown): void }
const dependencies = new Map<string, Promise<void>>()
function ensureScript(url: string, exists: () => boolean) {
  if (exists()) return Promise.resolve()
  const pending = dependencies.get(url)
  if (pending) return pending
  const promise = new Promise<void>((resolve, reject) => {
    const script = document.createElement('script')
    script.src = url
    script.dataset.researchSession = 'bound'
    function fail() {
      dependencies.delete(url)
      script.remove()
      reject(Error('账户验证组件无法加载，请重试。'))
    }
    script.onload = () => (exists() ? resolve() : fail())
    script.onerror = fail
    document.head.appendChild(script)
  })
  dependencies.set(url, promise)
  return promise
}

async function start() {
  // Save the marker before either network operation to notice racing tabs.
  let initial: string | null | undefined
  try {
    initial = localStorage.getItem('hezhi-sync-owner-v1')
  } catch {}
  const [, , response] = await Promise.all([
    ensureScript('/offline-workspace.js?v=84f6d070dd75', () => typeof OfflineWorkspace !== 'undefined'),
    ensureScript('/study-session.js?v=5d690f32a2e9', () => typeof StudySession !== 'undefined'),
    fetch('/api/session?check=1', {
      credentials: 'same-origin',
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout?.(12000),
    }),
  ])
  if (!response.ok) throw Error('无法验证登录状态，请重试。')
  const snapshot: Snapshot = await response.json()
  StudySession.bind(snapshot, initial)
  OfflineWorkspace.init(snapshot)
  return snapshot
}
let binding: Promise<Snapshot> | undefined
export async function researchSession() {
  binding ??= start().catch((error) => {
    binding = undefined
    throw error
  })
  const session = await binding
  if (!StudySession.current()) throw Error('登录状态已变化，请重新打开工作区。')
  return session
}
export function researchActive() {
  return typeof StudySession !== 'undefined' && StudySession.current()
}
export async function researchRequest(path: string, options: RequestInit = {}) {
  const session = await researchSession()
  const response = await StudySession.request(path, options)
  const owner = response.headers.get('X-Draft-Owner')
  if (owner !== null && (!session.authenticated || owner !== encodeURIComponent(session.userId!))) {
    StudySession.end()
    throw Error('笔记所属账户已变化，请重新打开工作区。')
  }
  return response
}
