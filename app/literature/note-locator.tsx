'use client'
import { useEffect, useState } from 'react'
import type { Entry } from './notes'

async function matches(body: string, expected: string) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(body))
  const hash = Array.from(new Uint8Array(bytes), (x) => x.toString(16).padStart(2, '0')).join('')
  return expected === hash
}
export function NoteLocator({ note }: { note: Entry }) {
  const q = new URLSearchParams(location.search)
  const [verified, show] = useState<{ content: string; ok: boolean }>()
  const digest = q.get('digest') || '',
    from = q.get('from') || '',
    to = q.get('to') || '',
    revision = q.get('noteRevision') || ''
  const selected = location.hash === '#note/' + encodeURIComponent(note.id) && q.has('noteRevision')
  const left = Number(from),
    right = Number(to)
  const valid =
    revision === String(note.revision) &&
    /^[a-f0-9]{64}$/.test(digest) &&
    /^(0|[1-9]\d{0,6})$/.test(from) &&
    /^[1-9]\d{0,6}$/.test(to) &&
    right > left &&
    right - left <= 1200 &&
    right <= note.content.length &&
    !/[\ud800-\udfff]/u.test(note.content.slice(left, right))
  useEffect(() => {
    if (!selected || !valid) return
    let live = true
    const content = note.content
    void matches(content, digest)
      .catch(() => false)
      .then((ok) => {
        if (live) show({ content, ok })
      })
    return () => {
      live = false
    }
  }, [selected, valid, note.content, digest])
  if (!selected) return null
  if (!valid || (verified?.content === note.content && !verified.ok))
    return (
      <p className="notice" role="alert" data-note-stale>
        笔记修订或引文位置已变化，请回项目核对。未将旧位置套用到当前内容。
      </p>
    )
  if (verified?.content !== note.content) return <p role="status">正在核对笔记修订…</p>
  const select = () => {
    const area = document.getElementById('note-body')
    if (area instanceof HTMLTextAreaElement && area.value === note.content) {
      area.focus()
      area.setSelectionRange(left, right)
    }
  }
  return (
    <aside className="notice" aria-label="项目引文">
      <strong>项目引文 · 笔记 v{note.revision}</strong>
      <p style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
        {Array.from(note.content.slice(0, left)).slice(-36).join('')}
        <mark data-note-quote>{note.content.slice(left, right)}</mark>
        {Array.from(note.content.slice(right)).slice(0, 36).join('')}
      </p>
      <button type="button" className="text-button" onClick={select}>
        选中笔记中的这段文字
      </button>
    </aside>
  )
}
