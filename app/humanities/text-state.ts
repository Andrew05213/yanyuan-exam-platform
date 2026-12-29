import type { ComponentProps } from 'react'
import type { Volume } from './volume-links'
import type { ComparisonDesk } from './comparison'
import type { LiteratureRun } from './literary'
import type { statistics, Language } from '../../lib/humanities/statistics'
import type { Suggestions } from '../../lib/library-center/suggestions'
export type Metadata = {
  volume?: Volume
  rights?: string
  noteIds?: string[]
  fileId: string
  filename: string
  domainEntity: string
  title: string
  author: string
  translator: string
  source: string
  tags: string
  language: Language
  format: string
}
const blank = (): Metadata => ({
  fileId: '',
  filename: '',
  domainEntity: '',
  title: '',
  author: '',
  translator: '',
  source: '',
  tags: '',
  language: 'und',
  format: 'paste',
})
type History = { id: string; revision: number; created_at: string; kind: string }
type Stats = ReturnType<typeof statistics> & { reviewedKeywords: string[] | null; note: string }
export type Comparison = NonNullable<ComponentProps<typeof ComparisonDesk>['record']>
export type StatsRun = { id: string; created_at: string; kind: 'statistics'; result: Stats }
export type SavedRun = { text_id: string; revision: number } & (
  | StatsRun
  | (LiteratureRun & { kind: 'literary-ai' | 'literary-review' })
  | (Comparison & { kind: 'comparison' })
)
export type SourceNote = {
  id: string
  textId: string
  content: string
  title: string
  revision: number
  existingRevision?: number
  locator?: string
  domainEntity: string
}
export type DocumentResponse = {
  doc: { metadata: Metadata; body: string; digest: string }
  history: History[]
}

type TextState = {
  id: string
  revision: number
  meta: Metadata
  body: string
  dirty: boolean
  sourceFocus: string
  sourceDigest: string
  projectPassage: string
  file: File | null
  suggestions: Suggestions | null
  history: History[]
  literary: LiteratureRun | null
  comparison: Comparison | null
  statistics: StatsRun | null
}
type TextAction =
  | { type: 'new'; domainEntity?: string }
  | { type: 'from-note'; note: SourceNote }
  | {
      type: 'open'
      id: string
      revision: number
      document: DocumentResponse
      passage?: string
      run?: SavedRun
    }
  | { type: 'metadata'; changes: Partial<Metadata> }
  | { type: 'body'; value: string }
  | { type: 'import'; body: string; file: File; title: string; format: string; language: Language }
  | { type: 'suggestions'; value: Suggestions }
  | { type: 'passage'; value: string }
  | { type: 'comparison'; value: Comparison | null }
  | { type: 'history'; value: History[] }

const noAnalysis = { literary: null, comparison: null, statistics: null }
export function blankText(): TextState {
  return {
    id: '',
    revision: 0,
    meta: blank(),
    body: '',
    dirty: false,
    file: null,
    suggestions: null,
    sourceFocus: '',
    sourceDigest: '',
    projectPassage: '',
    history: [],
    ...noAnalysis,
  }
}
// A digest, selected project passage and analysis only describe a specific saved revision.
function edited(state: TextState): TextState {
  return { ...state, ...noAnalysis, dirty: true, sourceFocus: '', sourceDigest: '', projectPassage: '' }
}
export function textReducer(state: TextState, action: TextAction): TextState {
  switch (action.type) {
    case 'new':
      return { ...blankText(), meta: { ...blank(), domainEntity: action.domainEntity ?? '' } }
    case 'from-note': {
      const item = action.note
      return {
        ...blankText(),
        id: item.textId,
        body: item.content,
        dirty: true,
        meta: {
          ...blank(),
          title: item.title.slice(0, 180),
          source: ('笔记 ' + item.id + ' · v' + item.revision + ' · ' + (item.locator ?? '')).slice(
            0,
            500,
          ),
          domainEntity: item.domainEntity,
        },
      }
    }
    case 'open': {
      const {
        id,
        revision,
        document: { doc, history },
        passage,
        run,
      } = action
      return {
        ...blankText(),
        id,
        revision,
        sourceDigest: doc.digest,
        sourceFocus: passage ?? '',
        history,
        meta: { ...blank(), ...doc.metadata },
        body: doc.body,
        statistics: run?.kind === 'statistics' ? run : null,
        literary: run?.kind === 'literary-ai' || run?.kind === 'literary-review' ? run : null,
        comparison: run?.kind === 'comparison' ? run : null,
      }
    }
    case 'metadata':
      return { ...edited(state), meta: { ...state.meta, ...action.changes } }
    case 'body':
      return { ...edited(state), body: action.value, suggestions: null }
    case 'import': {
      const { title, language, format, file, body } = action
      return {
        ...edited(state),
        body,
        file,
        suggestions: null,
        meta: { ...state.meta, fileId: '', filename: '', title, language, format },
      }
    }
    case 'suggestions':
      return { ...state, suggestions: action.value }
    case 'passage':
      return { ...state, projectPassage: action.value }
    case 'comparison':
      return { ...state, comparison: action.value }
    case 'history':
      return { ...state, history: action.value }
  }
}
