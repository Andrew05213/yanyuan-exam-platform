import { useEffect, useState, useReducer, useEffectEvent, useRef } from 'react'
import { researchRequest, researchActive } from '@/lib/research-session'
import { type Material } from './materials'
import { toast } from 'sonner'
import { languageName, metadataFor } from './world-literature'
import { workReadingNote, workNotePrefix, type Entry, type Folder } from './notes'
import { draftKey } from './drafts'
import type { StudyLibrary } from './use-study-library'
import { editorReducer, closedEditor } from './note-editor-state'

export const newEntry = (): Entry => ({
  id: 'note_' + crypto.randomUUID(),
  title: '',
  content: '',
  status: '未开始',
})
function noteWork(note: Entry, entries: Entry[], materials: Material[]) {
  const work = materials.find((item) => item.id === (note.workId || note.id))
  return work && (note.id === work.id || workReadingNote(entries, work)?.id === note.id) ? work : null
}
export type StudyNotes = ReturnType<typeof useStudyNotes>
export function useStudyNotes(library: StudyLibrary) {
  const {
    entries,
    materials,
    draftOwner,
    localDrafts,
    setLocalDrafts,
    writable,
    setStorageFailed,
    replaceEntry,
  } = library
  const [{ draft, active, showHints, conflict, autoCloudScope }, dispatch] = useReducer(
    editorReducer,
    closedEditor,
  )
  const [saving, setSaving] = useState(false)
  const editedNotes = useRef(new Map<string, Entry>())
  const autoAttempt = useRef('')
  const saveLock = useRef(false)
  const autoScope = draftOwner && draft ? JSON.stringify([draftOwner, draft.id]) : ''
  const autoCloud = !!autoScope && autoCloudScope === autoScope
  function setAutoCloud(enabled: boolean) {
    autoAttempt.current = ''
    dispatch({ type: 'auto', scope: enabled ? autoScope : '' })
  }
  function close() {
    dispatch({ type: 'close' })
  }
  function toggleHints() {
    dispatch({ type: 'hints' })
  }
  function remember(value: Entry) {
    if (!draftOwner || !researchActive()) return
    try {
      localStorage.setItem(draftKey(draftOwner, value.id), JSON.stringify(value))
      setStorageFailed(false)
      setLocalDrafts((old) => [value, ...old.filter((n) => n.id !== value.id)])
    } catch {
      setStorageFailed(true)
    }
  }
  function editDraft(value: Entry) {
    editedNotes.current.set(value.id, value)
    dispatch({ type: 'edit', draft: value })
    remember(value)
  }
  function discard(id: string) {
    if (!researchActive()) return
    editedNotes.current.delete(id)
    try {
      localStorage.removeItem(draftKey(draftOwner, id))
      setLocalDrafts((old) => old.filter((n) => n.id !== id))
    } catch {
      setStorageFailed(true)
    }
  }
  function recover(value: Entry) {
    autoAttempt.current = ''
    dispatch({ type: 'open', work: noteWork(value, entries, materials), draft: { ...value } })
  }
  function linkedWork(e: Entry) {
    if (e.workId !== undefined && e.workId !== null) return e.workId
    if (!e.id.startsWith('note_')) return e.id
    const matches = materials.filter(
      (w) =>
        (e.title === w.title + ' · 读书笔记' && e.content.startsWith('作品： ' + w.title + '\n')) ||
        (e.title === '面试复练 · ' + w.title && !!w.question && e.content.startsWith(w.question + '\n')),
    )
    return matches.length === 1 ? matches[0].id : ''
  }
  function open(w: Material) {
    autoAttempt.current = ''
    const note = workReadingNote(entries, w)
    if (note && (note.folder ?? 'active') === 'active') {
      dispatch({ type: 'open', work: w, draft: note })
    } else {
      const id = entries.some((entry) => entry.id === w.id) ? workNotePrefix + crypto.randomUUID() : w.id
      dispatch({
        type: 'open',
        work: w,
        draft: {
          id,
          workId: w.id,
          title: w.title,
          content: '',
          status: note?.status ?? '未开始',
          sourceLanguage: languageName(metadataFor(w).languageId),
          discipline: metadataFor(w).category,
        },
      })
    }
  }
  async function save(entry: Entry): Promise<Entry | null> {
    if (saveLock.current) return null
    saveLock.current = true
    const submittedEdit = editedNotes.current.get(entry.id)
    setSaving(true)
    try {
      const response = await researchRequest('/api/literature/entries', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(entry),
      })
      const result = (await response.json()) as { entry?: Entry; current?: Entry | null; error?: string }
      if (!researchActive()) return null
      if (response.status === 409 && draft?.id === entry.id) {
        const latest = editedNotes.current.get(entry.id) ?? entry
        if (!localDrafts.some((note) => note.id === entry.id)) remember(latest)
        dispatch({ type: 'conflict', value: { draft: latest, current: result.current ?? null } })
        if (result.current) replaceEntry(result.current)
        return null
      }
      if (!response.ok || !result.entry) throw new Error(result.error || '保存失败，请重试。')
      const saved = result.entry
      const newer = editedNotes.current.get(entry.id)
      replaceEntry(saved)
      if (newer && newer !== submittedEdit) {
        const pending = { ...newer, revision: saved.revision, updated_at: saved.updated_at }
        editedNotes.current.set(entry.id, pending)
        remember(pending)
        dispatch({ type: 'saved', entry: pending })
      } else {
        discard(entry.id)
        dispatch({ type: 'saved', entry: saved })
      }
      toast.success('已保存')
      return saved
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '保存失败，请重试。')
      return null
    } finally {
      saveLock.current = false
      setSaving(false)
    }
  }
  const autosave = useEffectEvent((snapshot: Entry) => {
    if (researchActive()) void save(snapshot)
  })
  const workId = draft ? linkedWork(draft) || null : null
  useEffect(() => {
    if (
      !draft ||
      !autoCloud ||
      !writable ||
      !draftOwner ||
      saving ||
      conflict ||
      !draft.title.trim() ||
      !localDrafts.some((n) => n.id === draft.id && JSON.stringify(n) === JSON.stringify(draft))
    )
      return
    const snapshot = { ...draft, workId }
    const key = JSON.stringify(snapshot)
    if (autoAttempt.current === key) return
    const timer = setTimeout(() => {
      autoAttempt.current = key
      autosave(snapshot)
    }, 4000)
    return () => clearTimeout(timer)
  }, [draft, autoCloud, writable, draftOwner, saving, conflict, localDrafts, workId])
  async function moveEntry(entry: Entry, folder: Folder) {
    try {
      const response = await researchRequest('/api/literature/entries', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: entry.id, revision: entry.revision, folder }),
      })
      const result = (await response.json()) as { entry?: Entry; current?: Entry; error?: string }
      if (!researchActive()) return
      if (result.current) replaceEntry(result.current)
      if (!response.ok || !result.entry) throw new Error(result.error || '移动失败，请重试。')
      replaceEntry(result.entry)
      toast.success(
        folder === 'archived' ? '已归档' : folder === 'trash' ? '已移入回收站' : '已恢复到笔记',
      )
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '移动失败，请重试。')
    }
  }
  return {
    draft,
    active,
    showHints,
    conflict,
    autoCloud,
    saving,
    open,
    close,
    toggleHints,
    editDraft,
    recover,
    discard,
    setAutoCloud,
    save,
    moveEntry,
    linkedWork,
  }
}
