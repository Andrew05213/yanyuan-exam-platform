import { AccessError } from '../user-access'
import { digest } from '../research-assistant-contract'

// A creation token is scoped to one actor. Keep only the digests in a
// private project row, away from the collaborator and directory serializers.
export type ProjectReceipt = { key: string; payload: string }
export function projectToken(raw: unknown) {
  if (raw === undefined) return
  if (typeof raw !== 'string' || !/^[A-Za-z0-9_-]{16,72}$/.test(raw))
    throw new AccessError('项目操作编号无效。', 400)
  return raw
}
export async function projectReceipt(actor: string, body: Record<string, unknown>) {
  const token = projectToken(body.requestId)
  if (!token) return
  return {
    key: await digest(['project-save', actor, token]),
    payload: await digest(['project-payload', actor, body]),
  }
}
export function sameReceipt(a?: ProjectReceipt, b?: ProjectReceipt) {
  return !!a && !!b && a.key === b.key && a.payload === b.payload
}
export function creationId(token: ProjectReceipt) {
  const h = token.key
  return [h.slice(0, 8), h.slice(8, 12), '8' + h.slice(13, 16), 'a' + h.slice(17, 20), h.slice(20, 32)].join(
    '-',
  )
}
