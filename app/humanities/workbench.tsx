'use client'
import { lazy, Suspense } from 'react'
import './workspace.css'
const ParallelDesk = lazy(() => import('./parallel-desk'))
const TextWorkbench = lazy(() => import('./text-workbench'))
export default function Workbench() {
  const query = new URLSearchParams(typeof window === 'undefined' ? '' : window.location.search)
  const parallel = query.has('parallel') || query.get('run')?.startsWith('cmp-')
  return (
    <Suspense
      fallback={
        <main>
          <p role="status">{parallel ? '正在读取版本工作台…' : '正在读取文本工作台…'}</p>
        </main>
      }
    >
      {parallel ? <ParallelDesk /> : <TextWorkbench />}
    </Suspense>
  )
}
