import { isRecord } from './value-guards.ts'

export type WorkspaceRequest = (path: string, init: RequestInit) => Promise<Response>

// A request always goes through the caller's pinned session. No retries here:
// POSTs have their own idempotency protocol, and a revoked session must stop.
export async function workspaceJSON(
  request: WorkspaceRequest, path: string, options: RequestInit = {},
): Promise<unknown> {
  if (!/^\/api\/[a-z-]+(?:[/?]|$)/.test(path)) throw Error('工作区请求地址无效。')
  const response = await request(path, { ...options, credentials: 'same-origin', cache: 'no-store' })
  const data: unknown = await response.json().catch(() => null)
  if (!response.ok) {
    const message = isRecord(data) && typeof data.error === 'string' ? data.error : '工作区请求未能完成。'
    throw Object.assign(Error(message), { status: response.status })
  }
  if (data === null) throw Error('工作区数据格式不完整，请重试。')
  return data
}

export function latestRead() {
  let active: AbortController | undefined
  return {
    begin() {
      active?.abort()
      const controller = new AbortController()
      active = controller
      return { signal: controller.signal, current: () => active === controller && !controller.signal.aborted }
    },
    cancel() {
      active?.abort()
      active = undefined
    },
  }
}
