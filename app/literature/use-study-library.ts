import { useEffect, useRef, useState, useEffectEvent } from 'react'
import { researchRequest, researchActive } from '@/lib/research-session'
import { type Material } from './materials'
import { works } from './data'
import type { Entry } from './notes'
import { readDrafts } from './drafts'
export type StudyLibrary = ReturnType<typeof useStudyLibrary>
export function useStudyLibrary(notebook: boolean) {
  const [materials, setMaterials] = useState<Material[]>(works)
  const [entries, setEntries] = useState<Entry[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [login, setLogin] = useState(false)
  const [returnTo, setReturnTo] = useState(notebook ? '/reading-notes' : '/literature')
  const [draftOwner, setDraftOwner] = useState('')
  const [localDrafts, setLocalDrafts] = useState<Entry[]>([])
  const [storageFailed, setStorageFailed] = useState(false)
  const version = useRef(0)
  const writable = !loading && !login && !error
  async function load(quiet = false) {
    const ticket = ++version.current
    if (!quiet) setLoading(true)
    setError('')
    try {
      const [notesResponse, materialsResponse] = await Promise.all([
        researchRequest('/api/literature/entries'),
        researchRequest('/api/literature/materials'),
      ])
      if (ticket !== version.current) return
      if (notesResponse.status === 401 || materialsResponse.status === 401) {
        setReturnTo(location.pathname + location.search + location.hash)
        setLogin(true)
        return
      }
      if (!notesResponse.ok || !materialsResponse.ok) throw new Error()
      const [notesData, materialsData] = await Promise.all([
        notesResponse.json<Entry[]>(),
        materialsResponse.json<Material[]>(),
      ])
      if (ticket !== version.current) return
      const owner = notesResponse.headers.get('X-Draft-Owner') || ''
      if (!owner || !researchActive()) throw Error()
      setDraftOwner(owner)
      let drafts: Entry[] = []
      if (owner)
        try {
          drafts = readDrafts(localStorage, owner)
        } catch {
          setStorageFailed(true)
        }
      setLocalDrafts(drafts)
      setEntries(notesData)
      setMaterials(materialsData)
      setLogin(false)
    } catch {
      if (ticket === version.current) setError('无法读取已保存内容，请重试。')
    } finally {
      if (ticket === version.current) setLoading(false)
    }
  }
  function replaceEntry(entry: Entry) {
    setEntries((previous) => [entry, ...previous.filter((note) => note.id !== entry.id)])
  }
  return {
    materials,
    setMaterials,
    entries,
    replaceEntry,
    loading,
    error,
    login,
    writable,
    returnTo,
    load,
    draftOwner,
    localDrafts,
    setLocalDrafts,
    storageFailed,
    setStorageFailed,
  }
}

// Opening research home alone must not fetch the entire private notebook.
export function useLibraryAccess(enabled: boolean, load: StudyLibrary['load']) {
  const loaded = useRef(false)
  const start = useEffectEvent(() => load())
  useEffect(() => {
    if (loaded.current || !enabled) return
    loaded.current = true
    void start()
  }, [enabled])
}
