import { researchActive, researchRequest, researchSession } from '../../lib/research-session'
import {
  pin,
  validateMode,
  type Protocol,
  type ReadingText,
  type ReadingMode,
  type VersionPin,
  type ReadingGroup,
  type QuoteInput,
  exactPin,
} from '../../lib/humanities/parallel'
import { passages, languages } from '../../lib/humanities/statistics'
export const roles = { support: '支持', counter: '反证', background: '背景' } as const
export const modeText = {
  'cross-language': '原文与译本',
  'translation-versions': '原文与双译本',
  editions: '同语种异本',
} as const
export const decisions = {
  suggested: '建议对应',
  confirmed: '已核实',
  pending: '待查',
  'no-equivalent': '无对应段',
  omission: '判断为缺译',
} as const
export function versionLabel(d: ReadingText) {
  return [
    d.metadata.title,
    languages[d.metadata.language],
    d.metadata.translator || d.metadata.author,
    'v' + d.revision,
  ]
    .filter(Boolean)
    .join(' · ')
}
export type Draft = { documents: VersionPin[]; protocol: Protocol; requestId: string }
export type Listed = { text_id: string; metadata: string; revision: number }
export type Selected = { id: string; revision: number }
export async function request<T = unknown>(query = '', payload?: object) {
  const response = await researchRequest(
    '/api/humanities' + query,
    payload
      ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }
      : { cache: 'no-store' },
  )
  const data = await response.json<T>()
  if (!researchActive()) throw Error('账号已更改。')
  if (!response.ok) {
    const message = data && typeof data === 'object' && 'error' in data && data.error
    throw Error(typeof message === 'string' && message ? message : '请检查网络后重试。')
  }
  return data
}
export async function loadDocs(refs: Selected[], mode: ReadingMode) {
  const docs: ReadingText[] = await Promise.all(
    refs.map(async ({ id, revision }) => {
      const { doc } = await request<{ doc: Omit<ReadingText, 'id'> & { text_id?: string } }>(
        '?' + new URLSearchParams({ id, revision: String(revision) }),
      )
      if (doc.revision !== revision || (doc.text_id !== undefined && doc.text_id !== id))
        throw Error('原文版本与所选版本不符，请重新核对。')
      return { id, revision: doc.revision, body: doc.body, metadata: doc.metadata, digest: doc.digest }
    }),
  )
  validateMode(docs, mode)
  return docs
}
export async function restoreDocs(draft: Draft) {
  if (
    draft?.protocol?.version !== 1 ||
    !Array.isArray(draft.documents) ||
    ![2, 3].includes(draft.documents.length) ||
    typeof draft.requestId !== 'string' ||
    !Array.isArray(draft.protocol.groups)
  )
    throw Error('草稿格式无法读取。')
  const docs = await loadDocs(draft.documents, draft.protocol.mode)
  if (!docs.every((d, i) => exactPin(d, draft.documents[i])))
    throw Error('原版本已不可用，草稿仍保留在本标签页。')
  return docs
}
export function proposedGroup(docs: ReadingText[], index: number): ReadingGroup {
  const id = 'p' + (index + 1)
  const matched = (doc: ReadingText) =>
    passages(doc.body).length > index
      ? { ids: [id], state: 'suggested' as const }
      : { ids: [], state: 'pending' as const }
  return { source: [id], first: matched(docs[1]), ...(docs[2] ? { second: matched(docs[2]) } : {}), note: '' }
}
export function begin(docs: ReadingText[], mode: ReadingMode, question = '', initial = 0): Draft {
  return {
    requestId: crypto.randomUUID(),
    documents: docs.map(pin),
    protocol: {
      version: 1,
      mode,
      workTitle: docs[0].metadata.title,
      question,
      hypothesis: '',
      selection: '',
      limits: '',
      terms: [],
      scope: 'selected',
      note: '',
      groups: [proposedGroup(docs, initial)],
      evidence: [],
    },
  }
}
export function fresh(draft: Draft, fields: Partial<Protocol>) {
  return { ...draft, requestId: crypto.randomUUID(), protocol: { ...draft.protocol, ...fields } }
}
export function resourceLink(quote: QuoteInput, d: VersionPin) {
  const query = new URLSearchParams({
    id: d.id,
    revision: String(d.revision),
    passage: quote.passage,
    from: String(quote.start),
    to: String(quote.start + quote.quote.length),
    digest: d.digest,
  })
  return '/humanities?' + query
}
export async function tabKey() {
  const session = await researchSession()
  if (!session.authenticated || !session.userId) throw Error('请先登录。')
  return 'hezhi-parallel:' + encodeURIComponent(session.userId) + ':draft'
}
export function download(name: string, text: string) {
  if (!researchActive()) return
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = name + '.json'
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 30000)
}
