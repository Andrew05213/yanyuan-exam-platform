import type { storage } from '../../db/store'
import type { Report } from '../research-results/core.mjs'
import { AccessError } from '../user-access'
import type { Mark, Purpose } from './proof'

export type Db = ReturnType<typeof storage>
export const kinds = ['reference', 'note', 'text', 'analysis', 'entity', 'ai', 'report'] as const
export type Kind = (typeof kinds)[number]
export type Pointer = { kind: Kind; id: string; revision?: number; passage?: string }
export type Review = {
  source: Pointer
  version: string
  view: string
  locator: string
  relevance: string
  evaluation: string
}
export type Evidence = {
  id: string
  source: Pointer
  version: string
  side: Purpose
  quote: string
  span?: Mark
  reading?: Dependency & { index: number }
  locator: string
  reason: string
}
export type Hypothesis = { id: string; claim: string; revision: string; confirmed: boolean; evidence: Evidence[] }
export type Dependency = { source: Pointer; version: string }
export type Archived = {
  id: string
  at: string
  report: Report
  links: { title: string; href: string }[]
  manifest?: { schema: 1; sources: Dependency[] }
}
export type Bench = {
  materials?: Pointer[]
  entities?: string[]
  theme: string
  purpose: string
  plan: string
  progress: string
  review: Review[]
  hypotheses: Hypothesis[]
  draft: { background: string; method: string; limitations: string; conclusion: string }
  reports: Archived[]
}
export type Project = {
  id: string
  ownerId: string
  status: string
  revision: number
  title: string
  question: string
  description: string
  workbench?: Bench
}

export const blank = (): Bench => ({
  theme: '',
  purpose: '',
  plan: '',
  progress: '',
  review: [],
  hypotheses: [],
  draft: { background: '', method: '', limitations: '', conclusion: '' },
  reports: [],
})
export const invalid = (message: string) => new AccessError(message, 400)
export const missing = () => new AccessError('来源不存在或无权访问。', 404)
export function str(v: unknown, max: number, required = false) {
  if (typeof v !== 'string' || v.length > max || v.includes('\0') || (required && !v.trim()))
    throw invalid('请检查字段长度及必填内容。')
  return v.trim()
}

export function ref(v: unknown): Pointer {
  if (!v || typeof v !== 'object') throw invalid('请选择来源。')
  const r = v as Partial<Pointer>
  if (!r.kind || !kinds.includes(r.kind) || typeof r.id !== 'string' || !r.id || r.id.length > 200)
    throw invalid('来源编号无效。')
  if (r.kind !== 'entity' && !/^[\w-]{1,100}$/.test(r.id)) throw invalid('来源编号无效。')
  if (r.kind === 'text') {
    if (
      !Number.isSafeInteger(r.revision) ||
      r.revision! < 1 ||
      typeof r.passage !== 'string' ||
      !/^p[1-9]\d{0,4}$/.test(r.passage)
    )
      throw invalid('请填写文本版本和原文段落，如 p1。')
    return { kind: r.kind, id: r.id, revision: r.revision, passage: r.passage }
  }
  return { kind: r.kind, id: r.id }
}
