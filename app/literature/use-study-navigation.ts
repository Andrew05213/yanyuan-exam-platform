import { useState, useRef, useEffect, useReducer } from 'react'
import { literatureLanguages, metadataFor, searchLiterature } from './world-literature'
import { type Material } from './materials'
const defaultFilters = {
  category: '全部',
  language: '',
  genre: '',
  query: '',
  era: '全部',
  status: '全部',
}
type Filters = typeof defaultFilters
type FilterAction =
  | { type: 'language'; id: string }
  | { type: 'filter'; field: Exclude<keyof Filters, 'language'>; value: string }
  | { type: 'search'; query?: string; language?: string }
export function filterReducer(filters: Filters, action: FilterAction): Filters {
  switch (action.type) {
    case 'language':
      return { ...filters, language: action.id, era: '全部' }
    case 'filter':
      return { ...filters, [action.field]: action.value }
    case 'search':
      return { ...defaultFilters, query: action.query ?? '', language: action.language ?? '' }
  }
}

type SearchInput = { query?: unknown; language?: unknown }
type SearchTool = {
  name: string
  description: string
  inputSchema: object
  annotations: { readOnlyHint: true }
  execute: (args: SearchInput) => unknown
}
type ToolDocument = Document & {
  modelContext?: { registerTool: (tool: SearchTool, options: { signal: AbortSignal }) => unknown }
}
export type StudyNavigation = ReturnType<typeof useStudyNavigation>
export function useStudyNavigation(
  notebook: boolean,
  materials: Material[],
  redirectNote: (hash: string) => void,
) {
  const [tab, setTab] = useState('research')
  const [filters, dispatch] = useReducer(filterReducer, defaultFilters)
  const readingDirty = useRef(false),
    readingTab = useRef('research')
  const [readerWork, setReaderWork] = useState('')
  const materialsRef = useRef(materials)
  useEffect(() => {
    materialsRef.current = materials
  }, [materials])
  function switchTab(next: string) {
    if (
      readingTab.current === 'reader' &&
      next !== 'reader' &&
      readingDirty.current &&
      !window.confirm('研习记录尚未保存，离开将放弃草稿。继续？')
    )
      return false
    if (next !== 'reader') readingDirty.current = false
    readingTab.current = next
    setTab(next)
    return true
  }
  function navigate(next: string) {
    if (switchTab(next)) history.replaceState(null, '', '#' + next)
  }
  function read(workId: string, href = '#reader') {
    if (readingDirty.current && !window.confirm('研习记录尚未保存，切换作品将放弃草稿。继续？'))
      return false
    readingDirty.current = false
    setReaderWork(workId)
    switchTab('reader')
    history.replaceState(null, '', href)
    return true
  }
  function saved(destination: 'library' | 'interview', work: Material) {
    if (destination === 'library')
      dispatch({ type: 'search', language: work.languageId === 'unknown' ? '' : work.languageId })
    navigate(destination)
  }
  useEffect(() => {
    if (notebook) return
    const requested = new URLSearchParams(location.search).get('language')
    if (requested && literatureLanguages.some((l) => l.id === requested))
      dispatch({ type: 'language', id: requested })
    const syncTab = () => {
      const hash = location.hash.slice(1)
      if (hash === 'notes' || hash.startsWith('note/')) {
        redirectNote(hash)
        return
      }
      if (hash === 'wachi-content') return
      const hasLibraryQuery = new URLSearchParams(location.search).has('work') || !!requested
      const next =
        hash === 'research' || (!hash && !hasLibraryQuery)
          ? 'research'
          : [
                'editions',
                'history',
                'review',
                'interview',
                'community',
                'reader',
                'atlas',
                'stars',
                'relations',
                'transmission',
                'training-source',
                'integration',
              ].includes(hash)
            ? hash
            : 'library'
      if (!switchTab(next)) history.replaceState(null, '', '#reader')
    }
    syncTab()
    window.addEventListener('hashchange', syncTab)
    return () => window.removeEventListener('hashchange', syncTab)
  }, [notebook, redirectNote])
  useEffect(() => {
    if (notebook) return
    const ctx = (document as ToolDocument).modelContext
    if (!ctx?.registerTool) return
    const life = new AbortController()
    try {
      Promise.resolve(
        ctx.registerTool(
          {
            name: 'search_literature',
            description: '搜索文学条目并显示资料库结果',
            inputSchema: {
              type: 'object',
              properties: {
                query: { type: 'string' },
                language: { type: 'string', enum: literatureLanguages.map((l) => l.id) },
              },
              required: ['query'],
              additionalProperties: false,
            },
            annotations: { readOnlyHint: true },
            execute(input) {
              if (typeof input?.query !== 'string') throw new Error('query must be string')
              const lang = typeof input.language === 'string' ? input.language : ''
              if (lang && !literatureLanguages.some((l) => l.id === lang)) throw Error('invalid language')
              if (switchTab('library')) {
                dispatch({ type: 'search', query: input.query, language: lang })
                history.replaceState(null, '', '#library')
              }
              return {
                results: searchLiterature(materialsRef.current, {
                  query: input.query,
                  language: lang,
                }).map((w) => ({
                  id: w.id,
                  workId: w.id,
                  title: w.title,
                  languageId: metadataFor(w).languageId,
                })),
              }
            },
          },
          { signal: life.signal },
        ),
      ).catch(() => {})
    } catch {}
    return () => life.abort()
  }, [notebook])
  return {
    tab,
    navigate,
    filters,
    dispatch,
    read,
    saved,
    readerWork,
    setReaderWork,
    setReadingDirty: (dirty: boolean) => {
      readingDirty.current = dirty
    },
  }
}
