import type { storage } from './store'

type SchemaRow = { type: string; name: string; tbl_name: string; sql: string }

// Derived from sqlite_master after applying the repository's unchanged SQL in
// order. verify_production_health rebuilds all migrations on an isolated D1.
// Compare definitions as well as names, including partial indexes, trigger
// bodies and the retirement of research_index_update. Do not expose DDL.
const expected = {
  review: 'fd177b65cfa7c0b54e573875802d7354bd433b101898a1a41501639c02787a30',
  research: '603af72491a7fd113a5f91b31c507289c8ca39c7d529464fbaff282fffe9cefe',
}

async function matches(rows: SchemaRow[], digest: string) {
  const text = JSON.stringify(rows.map(r => [r.type, r.name, r.tbl_name, r.sql.replaceAll('\r\n', '\n')]))
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))
  return Array.from(hash, n => n.toString(16).padStart(2,'0')).join('') === digest ? 'matched' : 'different'
}

// This optional diagnostic only attests the two schema surfaces in question.
// It cannot attest the deployment runner's ledger, backfill or Cron.
export async function releaseStructure(db: ReturnType<typeof storage>) {
  try {
    const { results } = await db.prepare(`SELECT type,name,tbl_name,sql FROM sqlite_master
      WHERE sql IS NOT NULL AND tbl_name IN (
       'study_review_reschedules','research_projects','research_index_state','research_project_reports',
       'research_project_dependencies','research_project_sources','research_project_evidence',
       'research_project_catalog','research_project_directory'
      ) ORDER BY name,type`).all<SchemaRow>()
    const [review, research] = await Promise.all([
      matches(results.filter(r => r.tbl_name === 'study_review_reschedules'), expected.review),
      matches(results.filter(r => r.tbl_name !== 'study_review_reschedules'), expected.research),
    ])
    return { review, research }
  } catch {
    return { review: 'unknown', research: 'unknown' }
  }
}
