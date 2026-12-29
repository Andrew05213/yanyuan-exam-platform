import { createSet } from './initial-versions'
import { AccessError } from '../user-access'
import { catalogVersion, readingPair, checkedOn, citation } from './editions'

// Two edition excerpts are acquired together only after explicit confirmation.
// Keep the same owned text/version interface as pasted texts. Never map a
// user's later edit back into the public selection, even if it has the same title.
export async function adoptEditions(
  owner: string,
  input: { pair?: unknown; catalogVersion?: unknown; confirm?: unknown },
) {
  if (input.confirm !== true || typeof input.pair !== 'string')
    throw new AccessError('请确认保存这组节选。', 400)
  if (input.catalogVersion !== catalogVersion) throw new AccessError('版本清单有变化，请刷新后核对。', 409)
  const pair = readingPair(input.pair)
  if (!pair || pair.versions.length !== 2 || pair.versions.some((v) => !v.fragments))
    throw new AccessError('仅有书目的译本无法加入对读。', 400)
  const now = new Date().toISOString()
  const items = await Promise.all(
    pair.versions.map(async (v, i) => {
      const body = v.fragments!.map(([, value]) => value).join('')
      const digest = Array.from(
        new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(body))),
        (x) => x.toString(16).padStart(2, '0'),
      ).join('')
      const metadata = JSON.stringify({
        title: v.label + ' · ' + v.role + '节选',
        author: pair.creator,
        translator: i ? v.credit.replace(/ 译$/, '') : '',
        source: citation(pair, v),
        tags: '版本对读',
        language: v.language,
        format: 'paste',
        domainEntity: v.entity || pair.entity || '',
        acquiredAt: now,
        fileId: '',
        filename: '',
        noteIds: [],
        editionRef: {
          pair: pair.id,
          version: v.id,
          catalogVersion,
          checkedOn,
          scope: pair.scope,
          rights: v.rights,
          reference: v.reference,
        },
      })
      return { id: 'edition-' + v.id + '-r' + catalogVersion, digest, metadata, body, edition: v.id }
    }),
  )
  await createSet(owner, items, now)
  return {
    pair: pair.id,
    catalogVersion,
    documents: items.map(({ id, digest, edition }) => ({ id, revision: 1, digest, edition })),
  }
}
