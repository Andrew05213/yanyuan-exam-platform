import { useRef, type ComponentProps } from 'react'
import { ErrorAnalysis, type Snapshot } from './review'

type SavedMistake = { id: string; school: string; date: string; title: string }
type Source = { value: string; label: string }
type Suggestion = { kind: string; id: string; title: string; focus: string; language?: string }
type Correction = { title: string; attempt: string; question: number; correct: boolean }
type Suggestions = {
  items: Suggestion[]
  truncated?: boolean
  message?: string
}
type Action = 'analyse-errors' | 'refresh-subjective' | 'subjective-plan' | 'subjective-practice'
type Dispatch = (action: Action, index?: number) => void

export function SubjectiveReviews({ items, truncated, message, onAction }: Suggestions & { onAction: Dispatch }) {
  if (message) return <>{message}</>
  return (
    <>
      {items.length ? items.map((item, index) => (
        <article className="flow-paragraph-note" key={item.id}>
          <strong>{item.kind === 'essay' ? '作文' : '口语'} · {item.title}</strong><p>{item.focus}</p>
          <div className="toolbar">
            <a className="text-link" href={'#' + (item.kind === 'essay' ? 'essay/' : 'attempt/') + encodeURIComponent(item.id)}>查看原始档案</a>
            <button type="button" className="btn secondary" data-flow="subjective-plan" data-index={index}
              onClick={() => onAction('subjective-plan', index)}>加入今日任务草稿</button>
            {(item.kind === 'essay' || item.language === 'English') && (
              <button type="button" className="btn secondary" data-flow="subjective-practice" data-index={index}
                onClick={() => onAction('subjective-practice', index)}>准备专项题</button>
            )}
          </div>
        </article>
      )) : <p>尚无已保存的改进建议；可先保存作文批改或口语复盘。</p>}
      {truncated && <p className="hub-form-note">仅检查最近 100 份作文及口语档案，其余请在原模块查看。</p>}
    </>
  )
}

export function MistakeRows({ rows }: { rows: SavedMistake[] }) {
  return rows.map(row => {
    const id = encodeURIComponent(row.id)
    return (
      <article key={row.id} className="review-row">
        <div><div className="meta">{row.school} · {row.date}</div>
          <h3><a href={'#mistake/' + id}>{row.title}</a></h3>
        </div>
        <div><a className="text-link" href={'#mistake/' + id + '/redo'}>重练</a>
          <a className="text-link" href={'#reviews/' + id}>排期</a></div>
      </article>
    )
  })
}

type Library = {
  corrections: Correction[]
  rows: SavedMistake[]
  status: string
  more: boolean
  busy: boolean
  retry: boolean
  sources: Source[]
  selected: string
  sourceNote: string
  sourceMore: boolean
  sourceBusy: boolean
  sourceRetry: boolean
  suggestions: Suggestions
  saving: boolean
  result: string
  preview?: Snapshot
  feedback: ComponentProps<typeof ErrorAnalysis>['feedback']
  onDownload: () => void
  onAction: Dispatch
  onSource: (key: string) => void
  onQuery: (value: string) => void
  onSearch: () => void
  onMore: () => void
  onSourceMore: () => void
}

export function MistakeLibrary(props: Library) {
  const query = useRef<HTMLInputElement>(null)
  const input = useRef<HTMLTextAreaElement>(null)
  const jump = (field: HTMLElement | null) => {
    field?.focus({ preventScroll: true })
    field?.scrollIntoView({ block: 'center', behavior: 'instant' })
  }
  return (
    <div className="mistake-library" data-mistake-controls="">
      <header className="page-heading page-heading--split">
        <div><h1>错题与复习</h1><p>回看初答、遮住答案重练，或安排下一次复习。</p></div>
        <div className="schedule-actions">
          <a className="btn primary" href="#reviews">复习队列</a><a className="btn secondary" href="#report">学习报告</a>
        </div>
      </header>
      {props.corrections.length > 0 && <section className="hub-panel flow-space">
        <h2>本机近期订正</h2>
        {props.corrections.map((row, index) => (
          <p key={index}><a className="text-link" href={'#attempt/' + encodeURIComponent(row.attempt) + '/q/' + row.question}>
            {row.title} · 第 {row.question} 题</a> · {row.correct ? '本次答对' : '待再练'}</p>
        ))}
      </section>}
      <div className="mistake-jumps" aria-label="错题页定位">
        <button className="text-link" type="button" data-jump-review="mistake-query" onClick={() => jump(query.current)}>查找错题 ↓</button>
        <button className="text-link" type="button" data-jump-review="mistake-input" onClick={() => jump(input.current)}>快速录入 ↓</button>
      </div>
      <div className="review-columns">
        <section className="hub-panel mistake-archive" aria-label="错题档案">
          <form id="mistake-filter" onSubmit={event => { event.preventDefault(); props.onSearch() }}>
            <label>查找错题<input ref={query} id="mistake-query" type="search" maxLength={200}
              placeholder="知识点、题目或关键词" onInput={e => props.onQuery(e.currentTarget.value)} /></label>
            <button className="btn secondary" type="submit">检索</button>
          </form>
          <p id="mistake-result-status" role="status">{props.status}</p>
          <div id="mistake-records" aria-busy={props.busy}><MistakeRows rows={props.rows} /></div>
          <button className="btn secondary" type="button" id="mistake-more" hidden={!props.more}
            disabled={props.busy} onClick={props.onMore}>{props.retry ? '重新读取' : '显示更多错题组'}</button>
        </section>
        <section className="hub-panel hub-form mistake-entry">
          <h2>快速录入</h2>
          <label>试卷来源<select id="mistake-source" value={props.selected} onChange={e => props.onSource(e.currentTarget.value)}>
            {props.sources.map(item => <option key={item.value} value={item.value}>{item.label}</option>)}
          </select></label>
          <div id="mistake-source-note" role="status">{props.sourceNote}</div>
          <button className="text-link" id="mistake-source-more" type="button" hidden={!props.sourceMore}
            disabled={props.sourceBusy} onClick={props.onSourceMore}>
            {props.sourceRetry ? '获取云端卷失败，点此重试' : '加载更早的训练卷'}
          </button>
          <label className="hub-field">题号与错误选项<textarea ref={input} id="mistake-input" rows={4} maxLength={4000} placeholder="3B、8D、12AC" /></label>
          <p className="hub-form-note">支持单选、多选和不定项。手动录入只统计所报错题，未报题不计成绩。</p>
          <button type="button" className="btn primary flow-wide" data-flow="analyse-errors" id="mistake-analyse"
            disabled={props.saving} onClick={() => props.onAction('analyse-errors')}>核对并归档</button>
          <span className="hub-form-note" id="mistake-status" role="status">{props.result}</span>
        </section>
      </div>
      <div id="mistake-quick-results">
        {props.preview && <>
          <button type="button" className="btn secondary" id="error-local-file" onClick={props.onDownload}>导出未确认的题目与解析</button>
          <ErrorAnalysis snapshot={props.preview} feedback={props.feedback} />
        </>}
      </div>
      <section className="hub-panel flow-space">
        <div className="section-top"><h2>作文与口试改进点</h2>
          <button type="button" className="btn secondary" data-flow="refresh-subjective" onClick={() => props.onAction('refresh-subjective')}>刷新</button>
        </div>
        <p className="hub-form-note">仅列已保存的批改建议与口试复盘，单独呈现。</p>
        <div id="subjective-review-list" role="status"><SubjectiveReviews {...props.suggestions} onAction={props.onAction} /></div>
      </section>
    </div>
  )
}

type GuestProps = { packet: { id: string; title: string } | null; missed: number; signin: string }

export function GuestCorrections({ packet, missed, signin }: GuestProps) {
  return (
    <>
      <div className="page-heading"><h1>错题复习</h1><p>游客可回看并重做当前训练卷的错题；跨试卷错题本和历史记录仍需登录。</p></div>
      <section className="hub-panel">
        <h2>本次练习</h2>
        {packet ? (
          <>
            <p>{packet.title} · {missed ? missed + ' 道客观题答错或未答。' : '客观题没有待订正。'}</p>
            <a className="btn primary" href={'#packet/' + encodeURIComponent(packet.id)}>返回试卷与解析</a>
          </>
        ) : <>
          <p>用公共题库完成一份笔试训练并核分后，这里会显示本次订正情况。</p>
          <a className="btn primary" href="#studio">去笔试组卷</a>
        </>}{' '}
        <a className="btn primary" target="_top" href={signin}>登录使用历史错题本 ↗</a>
      </section>
    </>
  )
}
