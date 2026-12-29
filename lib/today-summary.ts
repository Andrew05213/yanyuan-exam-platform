import type { AdmissionPlan } from './admissions/plan'
import { admissionsSchools, trainingTarget } from './admissions/policies'
import type { storage } from '../db/store'
type Db = ReturnType<typeof storage>
type SavedPaper = {
  id: string
  title: string
  answered: number
  flagged: number
  position: string | null
  questionIndex: number | null
  total: number | null
  elapsedSeconds: number
}

// The draft table has no save timestamp. Choose the most recently created
// paper with an open draft, with a deterministic tie break. Never select raw
// answers, grading payloads, the oral transcript or the archive JSON.
export async function savedPaper(db: Db, owner: string) {
  const candidate = await db
    .prepare(
      "SELECT p.id,p.title,json_extract(p.payload,'$.count') AS total," +
        " (SELECT count(*) FROM json_each(d.payload,'$.answers') a WHERE a.type='text' AND trim(a.value)<>'') AS answered," +
        " COALESCE(json_array_length(d.payload,'$.flags'),0) AS flagged," +
        " json_extract(d.payload,'$.position') AS position,json_extract(d.payload,'$.index') AS questionIndex," +
        " json_extract(d.payload,'$.elapsedSeconds') AS elapsedSeconds" +
        " FROM exam_drafts d JOIN archive_records p ON p.id=d.packet_id AND p.owner_id=d.user_id AND p.kind='packet'" +
        ' WHERE d.user_id=? AND json_valid(d.payload) AND json_valid(p.payload)' +
        " AND json_extract(p.payload,'$.kind')='written' AND json_type(d.payload,'$.answers')='object'" +
        " AND (json_extract(d.payload,'$.paperDate') IS NULL OR json_extract(d.payload,'$.paperDate')=json_extract(p.payload,'$.createdAt'))" +
        " AND NOT EXISTS (SELECT 1 FROM archive_records r WHERE r.owner_id=d.user_id AND r.id=json_extract(d.payload,'$.attemptId')" +
        " AND r.kind='written-attempt' AND json_valid(r.payload) AND json_extract(r.payload,'$.packet.id')=p.id)" +
        ' ORDER BY p.created_at DESC,p.id LIMIT 1',
    )
    .bind(owner)
    .first<SavedPaper>()
  if (!candidate || !/^[A-Za-z0-9_-]{1,90}$/.test(candidate.id)) return null
  const total =
    typeof candidate.total === 'number' && Number.isSafeInteger(candidate.total) && candidate.total > 0
      ? candidate.total
      : null
  const zeroIndex = candidate.questionIndex
  const fallback =
    typeof zeroIndex === 'number' &&
    Number.isSafeInteger(zeroIndex) &&
    zeroIndex >= 0 &&
    total &&
    zeroIndex < total
      ? zeroIndex + 1
      : null
  const position =
    typeof candidate.position === 'string' && /^\d{1,6}$/.test(candidate.position)
      ? Number(candidate.position)
      : fallback
  return {
    id: candidate.id,
    title: candidate.title,
    count: total,
    answered: candidate.answered,
    flagged: candidate.flagged,
    position,
    elapsedSeconds: Number.isFinite(candidate.elapsedSeconds)
      ? Math.max(0, Math.floor(candidate.elapsedSeconds))
      : 0,
  }
}
// Return only information already entered by this owner. Never infer an
// official deadline, a target language or eligibility from an old brochure.
const schools = new Map(admissionsSchools.map((s) => [s.id, s]))
function time(value: unknown) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return NaN
  const stamp = Date.parse(value + '+08:00')
  return Number.isFinite(stamp) && new Date(stamp + 28800000).toISOString().slice(0, 16) === value
    ? stamp
    : NaN
}
export function targetSummary(payload: string | undefined, now: number) {
  if (!payload) return null
  try {
    const plan = JSON.parse(payload) as AdmissionPlan
    if (!Array.isArray(plan?.schoolIds) || !Array.isArray(plan?.exams)) return null
    const ids = plan.schoolIds.filter(
      (id: unknown): id is string => typeof id === 'string' && schools.has(id),
    )
    if (!ids.length) return null
    const selected =
      plan.preferredSchool && ids.includes(plan.preferredSchool) ? plan.preferredSchool : ids[0]
    const agenda = plan.exams.filter(
      (row) => row && ids.includes(row.schoolId) && time(row.end) > now && time(row.start) < time(row.end),
    )
    agenda.sort((a, b) => time(a.start) - time(b.start))
    const next = agenda[0]
    const describe = (id: string) => {
      const school = schools.get(id)!
      const target = trainingTarget(id, plan.language)
      return {
        id,
        name: school.name,
        training: target.hasSchoolHub,
        languageId: target.trainingLanguageId,
        unavailable: target.trainingLanguageUnavailable,
      }
    }
    return {
      selection: describe(selected),
      count: ids.length,
      language: typeof plan.language === 'string' && plan.language.length <= 32 ? plan.language : '',
      year: Number.isSafeInteger(plan.year) ? plan.year : null,
      exam: next
        ? { ...describe(next.schoolId), start: next.start, end: next.end, ongoing: time(next.start) <= now }
        : null,
    }
  } catch {
    return null
  }
}
