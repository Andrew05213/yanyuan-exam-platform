import { storage } from '../../db/store'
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
  const db = storage(),
    rows = JSON.stringify(items)
  // The guard is repeated inside one D1 batch. If a pre-existing first
  // revision is unrelated, do not insert either side, attach a wrong source
  // or overwrite the user's document. A retry can reuse both originals.
  const guard = `NOT EXISTS(
   SELECT 1 FROM json_each(?) j
   LEFT JOIN dh_text_versions v ON v.user_id=? AND v.text_id=json_extract(j.value,'$.id') AND v.revision=1
   LEFT JOIN dh_content c ON c.user_id=? AND c.digest=json_extract(j.value,'$.digest')
   WHERE (v.digest IS NOT NULL AND (v.digest<>json_extract(j.value,'$.digest') OR c.body IS NULL OR
    CASE WHEN json_valid(v.metadata) THEN json_remove(v.metadata,'$.acquiredAt') ELSE NULL END
       IS NOT json_remove(json_extract(j.value,'$.metadata'),'$.acquiredAt')))
   OR (c.body IS NOT NULL AND c.body<>json_extract(j.value,'$.body')))`
  const [, , proof] = await db.batch([
    db
      .prepare(
        `INSERT OR IGNORE INTO dh_content(user_id,digest,body)
    SELECT ?,json_extract(value,'$.digest'),json_extract(value,'$.body') FROM json_each(?) WHERE ${guard}`,
      )
      .bind(owner, rows, rows, owner, owner),
    db
      .prepare(
        `INSERT OR IGNORE INTO dh_text_versions(user_id,text_id,revision,digest,metadata,created_at)
    SELECT ?,json_extract(value,'$.id'),1,json_extract(value,'$.digest'),json_extract(value,'$.metadata'),?
      FROM json_each(?) WHERE ${guard}`,
      )
      .bind(owner, now, rows, rows, owner, owner),
    db
      .prepare(
        `SELECT 1 AS ok FROM json_each(?) j JOIN dh_text_versions v ON v.user_id=?
     AND v.text_id=json_extract(j.value,'$.id') AND v.revision=1 WHERE ${guard}`,
      )
      .bind(rows, owner, rows, owner, owner),
  ])
  if (proof.results.length !== items.length)
    throw new AccessError('已有同编号资料与选段不一致，请核对原件。', 409)
  return {
    pair: pair.id,
    catalogVersion,
    documents: items.map(({ id, digest, edition }) => ({ id, revision: 1, digest, edition })),
  }
}
