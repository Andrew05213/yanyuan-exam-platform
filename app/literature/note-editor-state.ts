import type { Entry } from './notes'
import type { Material } from './materials'
type Conflict = { draft: Entry; current: Entry | null }
type Editor = {
  draft: Entry | null
  active: Material | null
  showHints: boolean
  conflict: Conflict | null
  autoCloudScope: string
}
type Action =
  | { type: 'open'; draft: Entry; work: Material | null }
  | { type: 'edit'; draft: Entry }
  | { type: 'close' }
  | { type: 'hints' }
  | { type: 'auto'; scope: string }
  | { type: 'conflict'; value: Conflict }
  | { type: 'saved'; entry: Entry }
export const closedEditor: Editor = {
  draft: null,
  active: null,
  showHints: false,
  conflict: null,
  autoCloudScope: '',
}
// Opening another work or recovering a local copy always requires fresh consent to autosave.
export function editorReducer(state: Editor, action: Action): Editor {
  switch (action.type) {
    case 'open':
      return { ...closedEditor, draft: action.draft, active: action.work }
    case 'edit':
      return state.draft?.id === action.draft.id
        ? { ...state, draft: action.draft }
        : { ...closedEditor, draft: action.draft }
    case 'close':
      return closedEditor
    case 'hints':
      return { ...state, showHints: !state.showHints }
    case 'auto':
      return { ...state, autoCloudScope: action.scope }
    case 'conflict':
      return state.draft?.id === action.value.draft.id ? { ...state, conflict: action.value } : state
    case 'saved':
      return state.draft?.id === action.entry.id
        ? { ...state, draft: action.entry, conflict: null }
        : state
  }
}
