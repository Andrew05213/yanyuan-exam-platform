import { storage } from '../../db/store'
import { AccessError } from '../user-access'
export type InitialVersion = { id: string; digest: string; metadata: string; body: string }
export async function createSet(owner: string, items: InitialVersion[], now: string) {
  const db = storage(),
    rows = JSON.stringify(items)
  if (
    !items.length ||
    new Set(items.map((e) => e.id)).size !== items.length ||
    new TextEncoder().encode(rows).length > 1450000
  )
    throw new AccessError('整组资料过大或标识重复，请先拆分。', 413)
  // Every statement sees the same candidate set inside a single D1 batch.
  // A partial prior group is never completed implicitly, in case the reader
  // has deleted one of the originals. Never touch any later private revisions.
  const scope = `WITH materials AS (SELECT value AS x FROM json_each(?)), current AS (
    SELECT j.x,v.digest AS oldDigest,v.metadata AS oldMeta,c.body AS oldText
    FROM materials j
    LEFT JOIN dh_text_versions v ON v.user_id=? AND v.text_id=json_extract(j.x,'$.id') AND v.revision=1
    LEFT JOIN dh_content c ON c.user_id=? AND c.digest=json_extract(j.x,'$.digest')
  )`
  const guard = `(SELECT COUNT(oldDigest) FROM current) IN (0,(SELECT COUNT(*) FROM current))
   AND NOT EXISTS(SELECT 1 FROM current WHERE
   (oldDigest IS NOT NULL AND (oldDigest<>json_extract(x,'$.digest') OR oldText IS NULL OR
     CASE WHEN json_valid(oldMeta) THEN json_remove(oldMeta,'$.acquiredAt') ELSE NULL END
      IS NOT json_remove(json_extract(x,'$.metadata'),'$.acquiredAt')))
    OR (oldText IS NOT NULL AND oldText<>json_extract(x,'$.body')))`
  const all = scope + ', allowed AS (SELECT 1 WHERE ' + guard + ')'
  const [, , proof] = await db.batch([
    db
      .prepare(
        all +
          ` INSERT OR IGNORE INTO dh_content(user_id,digest,body)
    SELECT ?,json_extract(x,'$.digest'),json_extract(x,'$.body') FROM materials,allowed`,
      )
      .bind(rows, owner, owner, owner),
    db
      .prepare(
        all +
          ` INSERT OR IGNORE INTO dh_text_versions(user_id,text_id,revision,digest,metadata,created_at)
    SELECT ?,json_extract(x,'$.id'),1,json_extract(x,'$.digest'),json_extract(x,'$.metadata'),?
     FROM materials,allowed`,
      )
      .bind(rows, owner, owner, owner, now),
    db
      .prepare(all + ' SELECT 1 AS ok FROM current,allowed WHERE oldDigest IS NOT NULL')
      .bind(rows, owner, owner),
  ])
  if (proof.results.length !== items.length)
    throw new AccessError('同编号的分组不完整或原件不同。请核对已有资料，未补写或替换。', 409)
}
