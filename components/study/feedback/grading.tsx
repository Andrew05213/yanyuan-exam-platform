import { useSyncExternalStore } from 'react'
import { Paragraphs, Points } from './shared'

export type GradeKind = 'writing' | 'translation' | 'oral'
type Criterion = {
  name: string
  score: number
  max: number
  reason: string
  evidence?: string
  improvement?: string
}
type Assessment = {
  assessment?: { score: number; summary: string; criteria?: Criterion[]; improvements?: string[] }
  provider?: { name?: string; model?: string }
}

type GradeState = {
  kind?: GradeKind
  authenticated: boolean
  busy: boolean
  enabled: boolean
  blocked: boolean
  info: string
  score?: number | string | null
  assessment?: Assessment | null
}
export type GradePanelProps = {
  kind: GradeKind
  questionId: string
  maxScore: number
  subscribe: (listener: () => void) => () => void
  read: () => GradeState
  onGrade: (button: HTMLButtonElement) => void
}

function GradeResult({ result }: { result: Assessment }) {
  const value = result.assessment
  if (!value) return null
  return <div className="ai-grading-result">
    <strong>AI 评分 {value.score} / 100</strong>
    <Paragraphs text={value.summary} />
    {value.criteria?.map((d, i) => <div key={i}>
      <p>{d.name} {d.score}/{d.max}：{d.reason}</p>
      {d.evidence && <blockquote>{d.evidence}</blockquote>}
      {d.improvement && <p>改进建议：{d.improvement}</p>}
    </div>)}
    <Points values={value.improvements} />
    <p>{result.provider?.name} / {result.provider?.model}</p>
  </div>
}

const labels = { writing: '作文', translation: '翻译', oral: '口试' }
export function GradePanel({ kind, questionId, maxScore, subscribe, read, onGrade }: GradePanelProps) {
  // Changing a recording or an answer must invalidate the score without remounting the editor.
  const state = useSyncExternalStore(subscribe, read, read)
  if (!state.authenticated)
    return <p className="hub-form-note">可先独立作答并对照参考；AI 批改需要登录。</p>
  const { busy, enabled, blocked, info, score, assessment } = state
  const current = state.kind ?? kind
  const label = labels[current]
  const oral = current === 'oral'
  const historical = score != null && score !== '' && Number.isFinite(Number(score))
  return <section className="ai-grading-placeholder" aria-label={label + ' AI 批改'}>
    <div className="ai-grading-heading">
      <strong>{oral ? '文字评分' : label + ' AI 批改'}</strong>
      <button type="button" className="btn secondary" data-ai-grade={current} data-ai-question={questionId}
        disabled={busy || !enabled || blocked} title={blocked ? '请先确认本次作答文字。' : info}
        onClick={(event) => onGrade(event.currentTarget)}>
        {oral ? '按文字批改' : 'AI 批改'}
      </button>
    </div>
    <p className="ai-grading-state" role="status">{busy ? '正在批改，请稍候…' : info}</p>
    {oral && <p>按文字评估语法、词汇、逻辑、思想深度和任务完成度。只填写要点时，评分范围限于这些要点。</p>}
    {assessment && !blocked && <GradeResult result={assessment} />}
    {historical && <p className="ai-grading-history">历史录入分数：{score} / {maxScore}</p>}
  </section>
}
