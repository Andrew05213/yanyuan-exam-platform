import { learningWindow } from '../../../lib/learning-window'
import { principal, fail, privateHeaders } from '../../../lib/user-access'
import { studyReferences } from '../../../lib/study-references'
import { buildLearningReport } from '../../../lib/learning-report'
export const dynamic = 'force-dynamic'
export async function GET(request: Request) {
  try {
    const user = principal(request)
    const { records, coverage, truncated } = await learningWindow(user)
    const report = buildLearningReport(records)
    return Response.json(
      {
        ...report,
        studyReferences: studyReferences(report.tags),
        recordsUsed: records.length,
        coverage,
        truncated,
        generatedAt: new Date().toISOString(),
      },
      { headers: privateHeaders },
    )
  } catch (e) {
    return fail(e, '分析报告暂时无法生成。')
  }
}
