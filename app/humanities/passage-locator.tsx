'use client'
import { useEffect, useRef } from 'react'

type Part = { id: string; start: number; text: string }
export function PassageLocator({
  part,
  id,
  revision,
  digest,
  passage,
}: {
  part?: Part
  id: string
  revision: number
  digest: string
  passage: string
}) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    ref.current?.focus()
    ref.current?.querySelector('mark')?.scrollIntoView({ block: 'center' })
  }, [id, revision, passage])
  const q = new URLSearchParams(location.search)
  const from = q.get('from'),
    to = q.get('to')
  const exact = from !== null || to !== null || q.has('digest')
  const left = Number(from) - (part?.start ?? 0),
    right = Number(to) - (part?.start ?? 0)
  const valid = !!(
    part &&
    q.get('id') === id &&
    q.get('revision') === String(revision) &&
    q.get('digest') === digest &&
    typeof from === 'string' &&
    typeof to === 'string' &&
    /^(0|[1-9]\d{0,4})$/.test(from) &&
    /^[1-9]\d{0,4}$/.test(to) &&
    left >= 0 &&
    left < right &&
    right <= part.text.length &&
    !/[\ud800-\udfff]/u.test(part.text.slice(left, right))
  )
  return (
    <div id={'dh-source-' + passage} ref={ref} tabIndex={-1}>
      <h3>
        证据定位 · {passage} · v{revision}
      </h3>
      {!part ? (
        <p role="alert">该段落不存在，请核对版本。</p>
      ) : exact && !valid ? (
        <p role="alert">当前修订或引文位置不匹配，已停止定位。请对照原件。</p>
      ) : (
        <p style={{ whiteSpace: 'pre-wrap' }}>
          {!exact ? (
            part.text
          ) : (
            <>
              {part.text.slice(0, left)}
              <mark data-source-quote>{part.text.slice(left, right)}</mark>
              {part.text.slice(right)}
            </>
          )}
        </p>
      )}
    </div>
  )
}
