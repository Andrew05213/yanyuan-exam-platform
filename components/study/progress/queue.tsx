import { useState } from 'react'

type Kind = 'note-review' | 'error-review'
type Task = { id: string; sourceId: string; title: string; kind: Kind; due: string; href: string }
type History = { title: string; day: string; outcome: string; due: string }
type Report = { subject: string; tag: string; uniqueWrong: number }
type Schedule = {
  rows: Task[]
  today: string
  date: string
  lastDay: string
  target?: string
  standalone: boolean
  more: Record<Kind, boolean>
  busy: Record<Kind, boolean>
  message: string
  history: History[]
  truncated: boolean
  report?: Report[] | null
  onMore: (kind: Kind) => void
  onReschedule: (id: string, due: string) => void
}
type Filters = { kind: string; due: string; query: string }

export function ReviewSchedule() {
  return (
    <div className="schedule-page">
      <a className="back-link" href="#today">← 今日学习</a>
      <header className="page-heading page-heading--split">
        <h1>复习队列</h1><a href="#mistakes" className="btn secondary">错题库</a>
      </header>
      <section id="study-planner-root" aria-label="复习与学习计划" />
    </div>
  )
}

function pinned(task: Task, target?: string) {
  return task.kind === 'error-review' && task.sourceId === target
}

export function visibleQueue(rows: Task[], date: string, target: string | undefined, filters: Filters) {
  const query = filters.query.trim().toLowerCase()
  return rows.filter(row => (
    (filters.kind === 'all' || filters.kind === row.kind) &&
    (!query || row.title.toLowerCase().includes(query)) &&
    (filters.due === 'all' || (filters.due === 'due' ? row.due <= date : row.due > date))
  )).sort((a, b) => Number(pinned(b, target)) - Number(pinned(a, target)) || a.due.localeCompare(b.due))
}

function ScheduleRow({ row, schedule }: { row: Task; schedule: Schedule }) {
  const { target, today, date, lastDay, onReschedule } = schedule
  const pin = pinned(row, target)
  const review = row.kind === 'error-review'
  const waiting = row.due > date
  const status = waiting ? '未到期' : row.due < date ? '已逾期' : '当日到期'
  return (
    <article className="schedule-row" data-review-id={row.id} data-review-target={pin ? '' : undefined} tabIndex={pin ? -1 : undefined}>
      <div className="schedule-copy">
        <small>{pin ? '当前来源 · ' : ''}{review ? '错题' : '笔记'} · {row.due} · {status}</small>
        <h3>{row.title}</h3>
        <div className="schedule-actions">
          {row.href && <a href={row.href} className="text-link">{review ? '核对初答' : '打开笔记'}</a>}
          {row.href && review && <a href={row.href + '/redo'} className="text-link">遮住答案重练</a>}
        </div>
      </div>
      {date === today && (
        <form data-review-reschedule={row.id} onSubmit={event => {
          event.preventDefault()
          const due = event.currentTarget.elements.namedItem('due')
          if (due instanceof HTMLInputElement && due.validity.valid) onReschedule(row.id, due.value)
        }}>
          <label>下次复习日期<input type="date" name="due" required defaultValue={waiting ? row.due : today} min={today} max={lastDay} /></label>
          <button className="btn secondary" type="submit">确认改期</button>
        </form>
      )}
    </article>
  )
}

const outcomes = new Map([['again', '再次学习'], ['hard', '困难'], ['good', '已理解']])
function ReviewHistory({ rows, truncated }: { rows: History[]; truncated: boolean }) {
  return (
    <details className="queue-previous">
      <summary>复习反馈历史 · {rows.length} 条</summary>
      {rows.length ? rows.map((h, index) => (
        <div className="sp-task" key={index}>
          <strong>{h.title}</strong><p>{h.day} · {outcomes.get(h.outcome) ?? h.outcome} · 下次 {h.due}</p>
        </div>
      )) : <p>还没有确认过复习反馈。</p>}
      {truncated && <p>仅显示最近 100 条。</p>}
    </details>
  )
}

function Priorities({ tags }: { tags: Schedule['report'] }) {
  if (tags === undefined) return <>正在读取学习报告…</>
  if (tags === null) return <>报告暂时不可用，仍可查看复习项目。</>
  return (
    <>
      <h3>优先复习知识点</h3>
      {tags.length ? tags.slice(0, 5).map((t, index) => <p key={index}>{t.subject} · {t.tag} · {t.uniqueWrong} 道不同错题</p>)
        : <p>还没有可统计的客观错题。</p>}
    </>
  )
}

export function ReviewQueue(props: Schedule) {
  const [due, setDue] = useState('all')
  const [kind, setKind] = useState('all')
  const [query, setQuery] = useState('')
  const { rows, date, target } = props
  const filtered = visibleQueue(rows, date, target, { due, kind, query })
  const count = filtered.filter(row => row.due <= date).length
  return (
    <section className="review-schedule">
      <header className="queue-head">
        <div><h3>按日期复习 · {date}</h3><p className="sp-note">完成练习后，请在当天任务里确认复习反馈。调整日期不改变成绩。</p></div>
        {props.standalone ? <a className="text-link" href="#report">学习报告</a>
          : <a className="text-link" href={'#reviews' + (target ? '/' + encodeURIComponent(target) : '')}>独立打开</a>}
      </header>
      {target && !rows.some(row => pinned(row, target)) && <p className="notice">当前账户未找到指定错题，请从错题库重新打开。</p>}
      <div className="queue-controls">
        <label>范围<select data-queue-due="" onInputCapture={e => setDue(e.currentTarget.value)}>
          <option value="all">全部日期</option><option value="due">当日与逾期</option><option value="future">未来</option>
        </select></label>
        <label>来源<select data-queue-kind="" onInputCapture={e => setKind(e.currentTarget.value)}>
          <option value="all">全部来源</option><option value="error-review">错题</option><option value="note-review">笔记</option>
        </select></label>
        <label>筛选已载入记录<input type="search" data-queue-query="" maxLength={150}
          placeholder="输入标题关键词" onInputCapture={e => setQuery(e.currentTarget.value)} /></label>
      </div>
      <p className="sp-note" data-queue-info="" role="status">
        已载入 {rows.length} 项，显示 {filtered.length} 项。其中 {count} 项在所选日期前已到期（含当日）。
      </p>
      <div data-queue-rows="">
        {filtered.length ? filtered.map(row => <ScheduleRow key={row.id} row={row} schedule={props} />)
          : <p>没有匹配的项目。可更改筛选条件，或前往错题库和阅读笔记。</p>}
      </div>
      <div className="queue-controls">
        {(['error-review', 'note-review'] as const).map(k => (
          <button key={k} className="btn secondary" type="button" data-queue-more={k}
            hidden={!props.more[k]} disabled={props.busy[k]} onClick={() => props.onMore(k)}>
            {k === 'error-review' ? '加载更多错题' : '加载更多笔记'}
          </button>
        ))}
      </div>
      <div data-queue-message="" role="status">{props.message}</div>
      <ReviewHistory rows={props.history} truncated={props.truncated} />
      <div data-sp-report=""><Priorities tags={props.report} /></div>
      <a href="#report" className="text-link">查看完整学习报告</a>
    </section>
  )
}
