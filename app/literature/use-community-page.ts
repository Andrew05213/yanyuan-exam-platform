import { useEffect, useReducer, useState } from 'react'
import { researchActive, researchRequest } from '@/lib/research-session'

type Page<T> = {
  path: string
  scope: unknown
  revision: number
  data?: T
  error?: string
}

// A block or withdrawal can invalidate a page without changing its URL.
// Include the caller's visibility snapshot and explicit refreshes in its identity.
export function useCommunityPage<T>(path: string, scope?: unknown) {
  const [revision, refresh] = useReducer((value: number) => value + 1, 0)
  const [received, accept] = useState<Page<T>>()
  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    async function read() {
      const response = await researchRequest(path, { cache: 'no-store', signal })
      const data = await response.json<T & { error?: string }>()
      if (!response.ok) throw Error(data?.error || '操作未完成。')
      if (signal.aborted) return
      if (!researchActive()) throw Error('登录状态已变化，请重新打开工作区。')
      accept({ path, scope, revision, data })
    }
    void read().catch((cause: unknown) => {
      if (signal.aborted) return
      const error = cause instanceof Error ? cause.message : '操作未完成。'
      accept({ path, scope, revision, error })
    })
    return () => controller.abort()
  }, [path, scope, revision])
  const current = received?.path === path && received.scope === scope && received.revision === revision
  return {
    pending: !current,
    data: current ? received.data : undefined,
    error: current ? received.error : undefined,
    refresh,
  }
}
