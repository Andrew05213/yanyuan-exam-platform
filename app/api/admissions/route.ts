import { storage } from '../../../db/store'
import {
  AccessError,
  fail,
  principal,
  privateHeaders,
  readLimitedText,
  sameOrigin,
} from '../../../lib/user-access'
import {
  admissionPlan,
  admissionsLanguages,
  defaultAdmissionsYear,
  assessAdmissions,
} from '../../../lib/admissions/plan'
import { admissionsSchools } from '../../../lib/admissions/policies'

export const dynamic = 'force-dynamic'
const reply = (value: unknown) => Response.json(value, { headers: privateHeaders })
const unavailable = '择校规划暂不可用，请稍后重试。'
const conflict = () => new AccessError('方案已在另一处修改。请重新读取，再提交本次修改。', 409)

export async function GET(request: Request) {
  try {
    const { id } = principal(request)
    const row = await storage()
      .prepare('SELECT payload,version,updated_at AS updatedAt FROM admissions_plans WHERE user_id=?')
      .bind(id)
      .first<{ payload: string; version: string; updatedAt: string }>()
    if (new URL(request.url).searchParams.get('format') === 'original') {
      if (!row) throw new AccessError('没有可导出的已保存方案。', 404)
      return reply({ payload: row.payload, version: row.version, updatedAt: row.updatedAt })
    }
    let plan
    try {
      plan = row ? admissionPlan(JSON.parse(row.payload)) : null
    } catch {
      throw new AccessError('旧方案暂时无法按当前格式读取。已保留原始记录，请先导出核对。', 422)
    }
    return reply({
      plan,
      version: row?.version ?? null,
      updatedAt: row?.updatedAt ?? null,
      analysis: plan ? assessAdmissions(plan) : null,
      schools: admissionsSchools,
      languages: admissionsLanguages,
      defaultYear: defaultAdmissionsYear(),
    })
  } catch (error) {
    return fail(error, unavailable)
  }
}

export async function POST(request: Request) {
  try {
    principal(request)
    sameOrigin(request)
    return reply({
      analysis: assessAdmissions(admissionPlan(JSON.parse(await readLimitedText(request, 16000)))),
    })
  } catch (error) {
    return fail(error instanceof SyntaxError ? new AccessError('方案格式无效。', 400) : error, unavailable)
  }
}

export async function PUT(request: Request) {
  try {
    const { id } = principal(request)
    sameOrigin(request)
    const body = JSON.parse(await readLimitedText(request, 16000))
    const plan = admissionPlan(body?.plan),
      expected = body?.version
    if (expected !== null && (typeof expected !== 'string' || !expected || expected.length > 64))
      throw new AccessError('请重新读取方案版本。', 400)
    const updatedAt = new Date().toISOString(),
      payload = JSON.stringify(plan),
      db = storage()
    const requestId = body.requestId
    let version: string = crypto.randomUUID()
    // Previous clients keep their old optimistic lock semantics. For the
    // new explicit mode, replay the exact owner, parent and canonical plan.
    if (requestId !== undefined) {
      if (typeof requestId !== 'string' || !/^[a-z0-9_-]{16,72}$/i.test(requestId))
        throw new AccessError('方案请求编号无效。', 400)
      const bytes = new TextEncoder().encode(
        JSON.stringify(['admissions-v1', id, expected, requestId, payload]),
      )
      const hash = await crypto.subtle.digest('SHA-256', bytes)
      version = Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, '0')).join('')
    }
    const statement =
      expected === null
        ? db
            .prepare(
              'INSERT INTO admissions_plans(user_id,payload,version,updated_at) VALUES(?,?,?,?) ON CONFLICT(user_id) DO NOTHING',
            )
            .bind(id, payload, version, updatedAt)
        : db
            .prepare(
              'UPDATE admissions_plans SET payload=?,version=?,updated_at=? WHERE user_id=? AND version=?',
            )
            .bind(payload, version, updatedAt, id, expected)
    if (!(await statement.run()).meta.changes) {
      if (requestId !== undefined) {
        const saved = await db
          .prepare(
            'SELECT updated_at AS updatedAt FROM admissions_plans WHERE user_id=? AND version=? AND payload=?',
          )
          .bind(id, version, payload)
          .first<{ updatedAt: string }>()
        if (saved)
          return reply({
            plan,
            version,
            updatedAt: saved.updatedAt,
            analysis: assessAdmissions(plan),
            replayed: true,
          })
      }
      throw conflict()
    }
    return reply({ plan, version, updatedAt, analysis: assessAdmissions(plan) })
  } catch (error) {
    return fail(error instanceof SyntaxError ? new AccessError('方案格式无效。', 400) : error, unavailable)
  }
}

export async function DELETE(request: Request) {
  try {
    const { id } = principal(request)
    sameOrigin(request)
    const version = request.headers.get('If-Match')
    if (!version || version.length > 64) throw new AccessError('请重新读取方案版本。', 400)
    const result = await storage()
      .prepare('DELETE FROM admissions_plans WHERE user_id=? AND version=?')
      .bind(id, version)
      .run()
    if (!result.meta.changes) throw conflict()
    return reply({ ok: true })
  } catch (error) {
    return fail(error, unavailable)
  }
}
