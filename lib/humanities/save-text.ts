import { storage } from '../../db/store'
import { AccessError } from '../user-access'
import { textDigest } from './parallel-bundle'

export async function saveText(
  owner: string,
  id: string,
  revision: number,
  body: string,
  metadata: Record<string, unknown>,
  requestId: unknown,
) {
  const db = storage(),
    now = new Date().toISOString()
  if (requestId !== undefined && (typeof requestId !== 'string' || !/^[A-Za-z0-9_-]{16,72}$/.test(requestId)))
    throw new AccessError('保存请求编号无效。', 400)
  if (/[\ud800-\udfff]/u.test(body) || body.includes('\0'))
    throw new AccessError('原文包含无效字符，请先核对。', 400)
  const digest = await textDigest(body),
    target = revision + 1
  const details = JSON.stringify({ ...metadata, ...(requestId ? { requestId } : {}) })
  const [, saved, proof] = await db.batch([
    db.prepare('INSERT OR IGNORE INTO dh_content VALUES(?,?,?)').bind(owner, digest, body),
    db
      .prepare(
        `INSERT INTO dh_text_versions SELECT ?,?,?,?,?,?
    WHERE (SELECT COALESCE(MAX(revision),0) FROM dh_text_versions WHERE user_id=? AND text_id=?)=?
    AND EXISTS(SELECT 1 FROM dh_content WHERE user_id=? AND digest=? AND body=?)
    AND (? IS NULL OR NOT EXISTS (SELECT 1 FROM dh_text_versions WHERE user_id=? AND text_id=?
      AND CASE WHEN json_valid(metadata) THEN json_extract(metadata,'$.requestId') END=?))`,
      )
      .bind(
        owner,
        id,
        target,
        digest,
        details,
        now,
        owner,
        id,
        revision,
        owner,
        digest,
        body,
        requestId ?? null,
        owner,
        id,
        requestId ?? null,
      ),
    db
      .prepare(
        `SELECT revision,created_at AS createdAt,
    (SELECT MAX(revision) FROM dh_text_versions WHERE user_id=? AND text_id=?) AS latest
    FROM dh_text_versions JOIN dh_content USING (user_id,digest)
    WHERE user_id=? AND text_id=? AND revision=? AND digest=? AND metadata=? AND body=?`,
      )
      .bind(owner, id, owner, id, target, digest, details, body),
    db
      .prepare(
        'DELETE FROM dh_content WHERE user_id=? AND digest=? AND NOT EXISTS(SELECT 1 FROM dh_text_versions WHERE user_id=? AND digest=?)',
      )
      .bind(owner, digest, owner, digest),
  ])
  const row = proof.results[0] as { createdAt: string; latest: number } | undefined
  if (!row || (!requestId && !saved.meta.changes)) throw new AccessError('原文已有新版本，请重新读取。', 409)
  if (!requestId) return { id, revision: target }
  return {
    id,
    revision: target,
    digest,
    requestId,
    replayed: !saved.meta.changes,
    latest: row.latest,
    createdAt: row.createdAt,
  }
}
