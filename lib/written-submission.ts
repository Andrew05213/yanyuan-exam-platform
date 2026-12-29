// The archive primary key is the attempt ID. The last acknowledged request is
// stored with the answers, so one D1 statement commits both or neither.
export type Submission = { version: 1; attemptId: string; requestId: string }

export function validSubmission(value: unknown, id: string, revision: number): value is Submission {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const op = value as Partial<Submission>
  return (
    op.version === 1 &&
    op.attemptId === id &&
    typeof op.requestId === 'string' &&
    op.requestId.startsWith('request-' + revision + '-') &&
    /^request-\d+-[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(op.requestId)
  )
}

type WrittenSnapshot = {
  schema?: unknown
  submission?: Submission
  packet?: { id?: string; schoolId?: string; kind?: string }
  answers?: Record<string, unknown>
  elapsedSeconds?: number
  completedAt?: string
  referenceSeen?: boolean
  aiGrades?: unknown
}

export function validWrittenSnapshot(payload: WrittenSnapshot, school: string) {
  const { answers, packet, elapsedSeconds, completedAt } = payload
  return (
    (payload.schema === 1 || payload.schema === 2) &&
    packet?.kind === 'written' &&
    packet.schoolId === school &&
    typeof packet.id === 'string' &&
    /^[\w-]{1,90}$/.test(packet.id) &&
    typeof completedAt === 'string' &&
    Number.isFinite(Date.parse(completedAt)) &&
    typeof elapsedSeconds === 'number' &&
    elapsedSeconds >= 0 &&
    Number.isFinite(elapsedSeconds) &&
    typeof payload.referenceSeen === 'boolean' &&
    !!answers &&
    typeof answers === 'object' &&
    !Array.isArray(answers) &&
    Object.values(answers).some((value) => typeof value === 'string' && value.trim()) &&
    Object.values(answers).every((value) => typeof value === 'string' && value.length <= 40000)
  )
}

// Self marking may advance the revision. A change to the submitted answers,
// source paper, clock, or server feedback must never overwrite a first try.
export function sameWrittenAttempt(before: WrittenSnapshot, next: WrittenSnapshot) {
  return (
    before.schema === next.schema &&
    before.completedAt === next.completedAt &&
    before.elapsedSeconds === next.elapsedSeconds &&
    !!before.referenceSeen === next.referenceSeen &&
    JSON.stringify(before.answers) === JSON.stringify(next.answers) &&
    JSON.stringify(before.packet) === JSON.stringify(next.packet) &&
    JSON.stringify(before.aiGrades ?? {}) === JSON.stringify(next.aiGrades ?? {})
  )
}
