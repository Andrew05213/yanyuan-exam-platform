import type { VersionPin } from '../../lib/humanities/parallel'
type ExpectedReceipt = VersionPin & {
  requestId: string
  action: 'save' | 'volumes'
  parts: string[]
}

function isPin(value: unknown): value is VersionPin {
  return (
    !!value && typeof value === 'object' &&
    'id' in value && typeof value.id === 'string' &&
    'revision' in value && typeof value.revision === 'number' &&
    'digest' in value && typeof value.digest === 'string'
  )
}

// Never clear the recoverable request until every version has been acknowledged in order.
export function verifyReceipt(saved: unknown, op: ExpectedReceipt): VersionPin & { latest?: number } {
  const mismatch = new Error('回执与本次内容不符，请重试核对。')
  if (!saved || typeof saved !== 'object' || !('digest' in saved) || saved.digest !== op.digest)
    throw mismatch
  if (op.action === 'volumes') {
    if (!('documents' in saved) || !Array.isArray(saved.documents)) throw mismatch
    const documents: unknown[] = saved.documents
    if (
      !op.parts.length ||
      documents.length !== op.parts.length ||
      !documents.every(isPin) ||
      documents.some(
        (r, i) =>
          r.digest !== op.parts[i] ||
          r.revision !== 1 ||
          r.id !== 'vol-' + op.requestId + '-' + String(i + 1).padStart(3, '0'),
      )
    )
      throw mismatch
    return documents[0]
  }
  if (
    !isPin(saved) || saved.id !== op.id ||
    !('requestId' in saved) || saved.requestId !== op.requestId ||
    saved.revision !== op.revision + 1
  )
    throw mismatch
  const latest = 'latest' in saved && typeof saved.latest === 'number' ? saved.latest : undefined
  return { ...saved, latest }
}
