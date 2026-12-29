import type { daySummary, summarizeLocal } from '../lib/study-agenda'
import type { savedPaper, targetSummary } from '../lib/today-summary'

export type NoteSummary = { id: string; title: string; reviewOn: string | null; updatedAt: string }
export type RecordSummary = { id: string; title: string; kind: string; updatedAt: string }
export type Draft = (NonNullable<ReturnType<typeof summarizeLocal>> & { conflict?: boolean }) | null
export type Goal = ReturnType<typeof targetSummary>
export type Daily = {
  today: string
  goal: Goal
  resume: Awaited<ReturnType<typeof savedPaper>>
  latestPacket: RecordSummary | null
  dueCount: number
  due: NoteSummary[]
  recentNotes: NoteSummary[]
  recentRecords: RecordSummary[]
  errorSets: number
  notesUpdatedToday: number
  recordsUpdatedToday: number
}
export type Agenda = ReturnType<typeof daySummary> & { truncated: boolean }
export type Ledger = {
  kinds: Record<string, string>
  recordLink: (row: RecordSummary) => string
}
export type HomeServices = Ledger & {
  member: boolean
  current: () => boolean
  signin: string
  fmt: (seconds: number) => string
  latest: (packet: Daily['latestPacket']) => Draft
  load: (signal: AbortSignal) => Promise<Daily>
  planner: (root: HTMLElement, date: string) => void
  chief: (root: HTMLElement, signal: AbortSignal) => void
}
