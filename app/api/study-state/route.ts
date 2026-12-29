import { principal, privateHeaders, fail } from '../../../lib/user-access'
import { storage } from '../../../db/store'
export const dynamic = 'force-dynamic'

const sourceIds = 20000,
  materialIds = 5000
// Guard each nested JSON call. SQLite json_each exposes a scalar as bare text,
// which must not be passed into another JSON operation as a serialized object.
const validPayload = 'CASE WHEN json_valid(r.payload) THEN r.payload END'
const validBlock = "CASE WHEN b.type='object' THEN b.value END"
const validQuestion = "CASE WHEN q.type='object' THEN q.value END"
const source = `json_extract(${validQuestion},'$.sourceId')`
const question = `json_extract(${validQuestion},'$.id')`
const blocks = `json_each(${validPayload},'$.blocks') b`
const questions = `json_each(${validBlock},'$.questions') q`
const material = `json_extract(${validBlock},'$.materialId')`
const original = `json_extract(CASE WHEN e.type='object' THEN e.value END,'$.sourceId')`
const backup = "CASE WHEN a.type='object' THEN a.value END"
const scope = '(r.owner_id=? OR (r.owner_id IS NULL AND ?=1))'
// All supported archived question IDs are numeric. Invalid IDs never become
// JSON paths, and an empty response is not a previous attempt at a question.
const answer = `CASE WHEN length(CAST(${question} AS TEXT)) BETWEEN 1 AND 6
 AND CAST(${question} AS TEXT) NOT GLOB '*[^0-9]*'
 THEN json_extract(${validPayload},'$.answers."'||${question}||'"') END`

export async function GET(request: Request) {
  try {
    const user = principal(request),
      db = storage(),
      bind = [user.id, user.legacyOwner ? 1 : 0]
    const [generated, attempted, materials, skipped] = await Promise.all([
      db
        .prepare(
          `SELECT DISTINCT ${source} AS id FROM archive_records r, ${blocks}, ${questions}
       WHERE ${scope} AND r.kind='packet' AND typeof(${source})='text' LIMIT ?`,
        )
        .bind(...bind, sourceIds + 1)
        .all<{ id: string }>(),
      db
        .prepare(
          `SELECT DISTINCT ${source} AS id FROM archive_records r,json_each(${validPayload},'$.packet.blocks') b,${questions}
       WHERE ${scope} AND r.kind IN ('written-attempt','review-attempt') AND trim(CAST(${answer} AS TEXT))<>'' AND typeof(${source})='text'
       UNION SELECT DISTINCT ${original} AS id FROM archive_records r,json_each(${validPayload},'$.entries') e
       WHERE ${scope} AND r.kind='error-set' AND typeof(${original})='text'
       UNION SELECT DISTINCT json_extract(${backup},'$.paperId')||':'||answers.key AS id
       FROM archive_records r,json_each(${validPayload},'$.attempts') a,json_each(${backup},'$.answers') answers
       WHERE ${scope} AND r.kind='legacy-backup' AND typeof(json_extract(${backup},'$.paperId'))='text' AND trim(CAST(answers.value AS TEXT))<>'' LIMIT ?`,
        )
        .bind(...bind, ...bind, ...bind, sourceIds + 1)
        .all<{ id: string }>(),
      db
        .prepare(
          `SELECT DISTINCT ${material} AS id FROM archive_records r,${blocks}
       WHERE ${scope} AND r.kind='packet' AND typeof(${material})='text' LIMIT ?`,
        )
        .bind(...bind, materialIds + 1)
        .all<{ id: string }>(),
      db
        .prepare(
          `SELECT count(*) n FROM archive_records r WHERE ${scope} AND r.kind IN ('packet','written-attempt','review-attempt','error-set','legacy-backup')
       AND CASE WHEN json_valid(r.payload) THEN json_type(r.payload)<>'object' ELSE 1 END`,
        )
        .bind(...bind)
        .first<{ n: number }>(),
    ])
    return Response.json(
      {
        generatedIds: generated.results.slice(0, sourceIds).map((r) => r.id),
        attemptedIds: attempted.results.slice(0, sourceIds).map((r) => r.id),
        generatedMaterials: materials.results.slice(0, materialIds).map((r) => r.id),
        skipped: skipped?.n || 0,
        truncated: {
          generated: generated.results.length > sourceIds,
          attempted: attempted.results.length > sourceIds,
          materials: materials.results.length > materialIds,
        },
      },
      { headers: privateHeaders },
    )
  } catch (error) {
    return fail(error, '学习索引暂时无法读取，本次未自动关闭去重。')
  }
}
