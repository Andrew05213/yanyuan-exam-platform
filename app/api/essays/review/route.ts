import { principal, AccessError, fail, sameOrigin, readLimitedText } from '../../../../lib/user-access'
import { saveEssayReview } from '../../../../lib/study-store'
export const dynamic = 'force-dynamic'
export async function POST(request: Request) {
  try {
    const user = principal(request)
    sameOrigin(request)
    const raw = await readLimitedText(request, 750000)
    if (raw.length > 750000) return Response.json({ error: '批改文件过大' }, { status: 413 })
    const body = JSON.parse(raw)
    if (!body || typeof body.essayId !== 'string' || typeof body.sourceHash !== 'string')
      throw Error('缺少原稿编号或版本校验')
    const record = await saveEssayReview(user, body.essayId, body.sourceHash, body.review, '导入批改', {
      requestId: body.requestId,
      expectedRevision: body.expectedRevision,
    })
    return Response.json({ record }, { headers: { 'Cache-Control': 'private, no-store' } })
  } catch (error) {
    if (error instanceof AccessError) return fail(error)
    if (error instanceof SyntaxError || error instanceof TypeError)
      return fail(new AccessError('批改文件格式错误，请核对 JSON 文件与逐句评语。', 400))
    return Response.json(
      { error: (error as Error).message || '批改导入未完成' },
      { status: 400, headers: { 'Cache-Control': 'private, no-store' } },
    )
  }
}
