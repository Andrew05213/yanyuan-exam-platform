export type Id = number | string
export type Answers = Record<string, string>
export type Scores = Record<string, number | string>

export type Question = {
  id: Id
  points: number
  kind?: 'mc' | 'multiple' | 'indefinite' | 'fill' | 'order' | 'translation' | 'writing'
  stem?: string
  stemHtml?: string
  options?: string[]
  optionsHtml?: string[]
  answer?: string
  accepted?: string[]
  paragraphs?: Record<string, string>
  tag?: string
  text?: string
  analysis?: string
  analysisHtml?: string
  reference?: string
  guide?: string[]
  sourceId?: string
  source?: string
  evidence?: { title: string; version: string; paragraph: Id; quote: string }[]
  difficulty?: { label: string; status: string; reason: string }
}

export type Block = {
  id?: Id
  title: string
  type?: string
  kind?: string
  text?: string
  paragraphs?: string[]
  source?: string
  sourceUrl?: string
  note?: string
  poem?: boolean
  importId?: string
  questions: Question[]
}

export type MixedResult = {
  objectiveScore: number
  objectiveMax: number
  subjectiveMax: number
  pendingSubjective: number
  total: number | null
  details: { id: Id; status: string }[]
}

export type Marking = {
  authenticated?: boolean
  review?: boolean
  answers?: Answers
  manualScores?: Scores
  pending?: boolean
  result?: MixedResult | null
  wordCount?: (text: string) => number
}

export function externalUrl(value?: string) {
  if (!value) return
  try {
    const url = new URL(value)
    if (url.protocol === 'https:') return url.href
  } catch {
    // An invalid source still has a readable citation, without a link.
  }
}

export function downloadPath(value?: string | null) {
  return value && /^downloads\/[\w.-]+\.pdf$/.test(value) ? value : undefined
}
