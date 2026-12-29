'use client'

import { lazy, Suspense } from 'react'

function unavailable() {
  return {
    default: () => (
      <div role="alert" className="notice">
        这部分文学资料暂时无法载入，其他入口仍可使用。
        <button type="button" onClick={() => location.reload()}>
          重新载入本页
        </button>
      </div>
    ),
  }
}

// The map, primary-source collections and graph are substantial. Mount only
// the selected tab. A failed chunk must leave the library and notes usable.
const pages = {
  atlas: lazy(() => import('./atlas/atlas').then((m) => ({ default: m.LiteraryAtlas })).catch(unavailable)),
  transmission: lazy(() =>
    import('./atlas/transmission').then((m) => ({ default: m.Transmission })).catch(unavailable),
  ),
  stars: lazy(() => import('./atlas/star-map').then((m) => ({ default: m.StarMap })).catch(unavailable)),
  relations: lazy(() =>
    import('./atlas/relations').then((m) => ({ default: m.Relations })).catch(unavailable),
  ),
}

export function ResearchMapTab({ name }: { name: keyof typeof pages }) {
  const Page = pages[name]
  return (
    <Suspense fallback={<p role="status">正在载入文学资料…</p>}>
      <Page />
    </Suspense>
  )
}
