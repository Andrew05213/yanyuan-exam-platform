import { and, desc, inArray, sql } from 'drizzle-orm'
import { getDb } from '../../../db/index'
import { archiveRecords as archive } from '../../../db/schema'
import { principal, owned, fail, privateHeaders } from '../../../lib/user-access'
import { studyReferences } from '../../../lib/study-references'
import { buildLearningReport } from '../../../lib/learning-report'
export const dynamic = 'force-dynamic'
const recordLimit = 2000,
  byteLimit = 8_000_000

export async function GET(request: Request) {
  try {
    const user = principal(request)
    const db = getDb()
    const scope = and(
      owned(archive.ownerId, user),
      inArray(archive.kind, ['error-set', 'written-attempt', 'review-attempt', 'oral-attempt', 'essay']),
    )
    // The count and the byte budget are computed from the same owner-filtered
    // view. Do not fetch a replacement of a record that grew between reads.
    const rows = await db
      .select({
        id: archive.id,
        revision: archive.revision,
        total: sql<number>`count(*) over ()`,
        size: sql<number>`length(cast(${archive.payload} as blob))`,
      })
      .from(archive)
      .where(scope)
      .orderBy(desc(archive.updatedAt), desc(archive.id))
      .limit(recordLimit)
    let bytes = 0
    const revisions = new Map<string, number>()
    for (const row of rows) {
      if (bytes + row.size > byteLimit) break
      bytes += row.size
      revisions.set(row.id, row.revision)
    }
    const ids = [...revisions.keys()]
    const records = []
    for (let i = 0; i < ids.length; i += 45) {
      const requested = ids.slice(i, i + 45)
      // Keep the revision in the read predicate as well as verifying it below.
      const pairs = sql.join(
        requested.map((id) => sql`(${id},${revisions.get(id)})`),
        sql`, `,
      )
      const batch = await db
        .select({
          id: archive.id,
          kind: archive.kind,
          revision: archive.revision,
          updatedAt: archive.updatedAt,
          createdAt: archive.createdAt,
          payload: archive.payload,
        })
        .from(archive)
        .where(and(scope, sql`(${archive.id},${archive.revision}) in (values ${pairs})`))
      for (const r of batch) {
        if (r.revision !== revisions.get(r.id)) continue
        try {
          const payload = JSON.parse(r.payload)
          if (payload && typeof payload === 'object' && !Array.isArray(payload))
            records.push({ ...r, payload })
        } catch {
          // Preserve original bytes. Unknown historical formats are excluded
          // and visible in the coverage report instead of breaking all history.
        }
      }
    }
    const total = Number(rows[0]?.total || 0)
    const coverage = {
      total,
      recordLimit,
      byteLimit,
      bytesSelected: bytes,
      skipped: ids.length - records.length,
      outsideWindow: total - ids.length,
    }
    const report = buildLearningReport(records)
    return Response.json(
      {
        ...report,
        studyReferences: studyReferences(report.tags),
        recordsUsed: records.length,
        coverage,
        truncated: total > records.length,
        generatedAt: new Date().toISOString(),
      },
      { headers: privateHeaders },
    )
  } catch (e) {
    return fail(e, '分析报告暂时无法生成。')
  }
}
