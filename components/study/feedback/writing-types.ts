export type Kind = 'writing' | 'translation'
export type WritingTopic = {
  materialId: string
  title: string
  source?: string
  questions: {
    kind: Kind
    prompt?: string
    stem: string
    text?: string
    reference?: string
    guide?: string[]
    learningPoints?: string[]
    analysis?: string
  }[]
}
export type EssayImage = {
  id: string
  filename?: string
  mime?: string
  ocrText?: string
  ocrLines?: { text: string }[]
}
type Sentence = {
  original: string
  languageIssue: string
  logicIssue: string
  minimalEdit: string
  matureExpression: string
}
type Vocabulary = {
  original: string
  recommended: string
  meaning: string
  condition: string
  example: string
}
export type Review = {
  total: number | null
  reviewer?: string
  reviewedAt?: string
  summary: string
  dimensions: { name: string; score: number | null; max: number; reason: string }[]
  priorities: (string | Record<string, unknown>)[]
  sentences: Sentence[]
  paragraphs: (string | Record<string, unknown>)[]
  vocabulary: Vocabulary[]
  optimizedText: string
  nextSteps?: string[]
}
export type Essay = {
  materialId?: string
  parentPacketId?: string
  title: string
  schoolId: string
  kind: Kind
  prompt: string
  wordLimit: string
  originalText: string
  previousTranscription?: string
  textConfirmed: boolean
  images: EssayImage[]
  selfReview?: { notes: string; next: string }
  firstReview?: Review
  latestReview?: Review
  reviews?: Review[]
  transcriptionHistory?: { originalText: string; firstReview?: Review }[]
}
