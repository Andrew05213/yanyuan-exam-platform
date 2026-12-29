import { useEffect, useEffectEvent, useMemo, useReducer, useState } from 'react'
import { researchRequest, researchActive } from '@/lib/research-session'
import { passages, detectLanguage } from '../../lib/humanities/statistics'
import { extractText } from './extract-text'
import {
  blankText,
  textReducer,
  type SourceNote,
  type SavedRun,
  type Comparison,
  type DocumentResponse,
} from './text-state'
import type { Suggestions } from '../../lib/library-center/suggestions'
type RecordItem = { text_id: string; revision: number; metadata: string }
type Archive = {
  reports: { id: string; title: string; kind: string; createdAt: string }[]
  limited: boolean
}
async function request<T>(query = '', payload?: object) {
  const response = await researchRequest(
    '/api/humanities' + query,
    payload
      ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }
      : { cache: 'no-store' },
  )
  const data = await response.json<T & { error?: string }>()
  if (!researchActive()) throw Error('账户已变更，请重新进入工作台。')
  if (!response.ok) throw Error(data.error || '请求失败。')
  return data
}
const getDocument = (id: string, revision: number) =>
  request<DocumentResponse>('?' + new URLSearchParams({ id, revision: String(revision) }))

export type TextWorkbenchModel = ReturnType<typeof useTextWorkbench>
export function useTextWorkbench() {
  const [state, dispatch] = useReducer(textReducer, undefined, blankText)
  const { id, revision, meta, body, file, sourceFocus, dirty } = state
  const parts = useMemo(() => (body.length <= 32000 ? passages(body) : []), [body])
  const [list, setList] = useState<RecordItem[]>([])
  const [archive, setArchive] = useState<Archive>({ reports: [], limited: false })
  const [message, say] = useState(''),
    [busy, setBusy] = useState(true)
  const [suggestionNotice, setSuggestionNotice] = useState('')
  const [archiveEntity, setArchiveEntity] = useState('')
  const refresh = async () => {
    const entity = new URLSearchParams(location.search).get('entity') ?? ''
    setArchiveEntity(entity)
    const [docs, reports] = await Promise.all([
      request<RecordItem[]>(),
      request<Archive>('?' + new URLSearchParams({ archive: '1', entity })),
    ])
    setList(docs)
    setArchive(reports)
  }
  async function act(label: string, fn: () => Promise<void | string>) {
    setBusy(true)
    setSuggestionNotice('')
    say(label + '…')
    try {
      say((await fn()) || label + '完成。')
    } catch (e) {
      say(e instanceof Error ? e.message : '操作失败。')
    } finally {
      setBusy(false)
    }
  }
  async function open(key: string, rev: number, passage = '', run?: SavedRun) {
    const document = await getDocument(key, rev)
    dispatch({ type: 'open', id: key, revision: rev, document, passage, run })
    if (
      (key !== id || rev !== revision) &&
      document.doc.body &&
      new URLSearchParams(location.search).get('suggest') === '1'
    ) {
      // Optional annotations cannot change the outcome of a saved revision.
      try {
        await match(document.doc.metadata, document.doc.body)
      } catch {
        if (!researchActive()) throw Error('账户已变更，请重新进入工作台。')
        setSuggestionNotice('关联建议暂不可用，可点击推荐资料关联重试。')
      }
    }
  }
  async function reopen(key: string, rev: number) {
    await open(key, rev)
    await refresh()
  }
  async function showRun(key: string) {
    if (key.startsWith('cmp-')) {
      location.assign('/humanities?' + new URLSearchParams({ run: key }))
      return
    }
    const record = await request<SavedRun>('?run=' + encodeURIComponent(key))
    await open(record.text_id, record.revision, '', record)
    await refresh()
  }
  const initialize = useEffectEvent(() => {
    const q = new URLSearchParams(location.search),
      run = q.get('run'),
      key = q.get('id'),
      rev = Number(q.get('revision'))
    void act('读取资料', async () => {
      await refresh()
      const noteId = q.get('note')
      if (noteId) {
        const item = await request<SourceNote>('?' + new URLSearchParams({ note: noteId }))
        if (item.existingRevision) await open(item.textId, item.existingRevision)
        else dispatch({ type: 'from-note', note: item })
      } else if (run) await showRun(run)
      else if (key && Number.isSafeInteger(rev) && rev > 0) await open(key, rev, q.get('passage') ?? '')
    })
  })
  useEffect(() => {
    let cancelled = false
    queueMicrotask(() => {
      if (!cancelled) initialize()
    })
    return () => {
      cancelled = true
    }
  }, [])
  useEffect(() => {
    if (sourceFocus)
      document.getElementById('dh-source-' + sourceFocus)?.scrollIntoView({ block: 'center' })
  }, [sourceFocus, body])
  function discard() {
    return !dirty || window.confirm('放弃尚未保存的编辑？')
  }
  async function match(info: { title: string; author: string; filename: string }, body: string) {
    const { title, author, filename } = info
    const value = await request<Suggestions>('', {
      action: 'suggest',
      title,
      author,
      filename: filename?.slice(0, 180) ?? '',
      body,
    })
    dispatch({ type: 'suggestions', value })
  }
  function suggest() {
    return act('匹配资料', () => match({ ...meta, filename: file?.name ?? meta.filename }, body))
  }
  async function loadFile(file: File) {
    const { format, manual, content } = await extractText(file, say)
    const title = meta.title || file.name.slice(0, 180)
    dispatch({ type: 'import', file, body: content, title, format, language: detectLanguage(content) })
    if (manual)
      return 'PDF 含扫描页，未能提取完整文字。已选择原文件，请将校对后的文字粘贴到原文框再保存。'
    if (content.length > 32000) return '已读取全文，请核对语种、来源和分卷范围。'
    try {
      await match({ title, author: meta.author, filename: file.name }, content)
    } catch {
      return '文字已提取。关联建议暂不可用，可点击推荐资料关联重试。'
    }
  }
  async function deleteText() {
    await request('', { action: 'delete', id, revision })
    dispatch({ type: 'new' })
    await refresh()
  }
  const submit = <T>(action: string, extra?: object) => request<T>('', { id, revision, action, ...extra })
  async function removeRun(run: string) {
    await submit('removeRun', { run })
    await reopen(id, revision)
  }
  async function compute(options: object) {
    const { run } = await submit<{ run: string }>('statistics', options)
    await showRun(run)
  }
  async function onRecord(value: Comparison | null) {
    dispatch({ type: 'comparison', value })
    if (value) {
      const current = await getDocument(id, revision)
      dispatch({ type: 'history', value: current.history })
      await refresh()
    }
  }
  return {
    state,
    dispatch,
    parts,
    list,
    archive,
    archiveEntity,
    busy,
    message: message + suggestionNotice,
    act,
    discard,
    open,
    reopen,
    showRun,
    loadFile,
    suggest,
    deleteText,
    submit,
    removeRun,
    compute,
    onRecord,
  }
}
