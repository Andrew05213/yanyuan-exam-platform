import { WorkspaceLink } from './workspace-links'
import type { Agenda, Daily, Ledger, NoteSummary } from './study-home-types'
import type { Destination } from '../lib/workspace-navigation'

const count = (n: number) => (Number.isSafeInteger(n) && n >= 0 ? String(n) : '—')
const date = (value: string) => (typeof value === 'string' ? value.slice(0, 10) : '')

function NoteLink({ note }: { note: NoteSummary }) {
  return (
    <a className="today-record" href={'/reading-notes#note/' + encodeURIComponent(note.id)}>
      <strong>{note.title}</strong>
      <small>{date(note.reviewOn || note.updatedAt)}</small>
    </a>
  )
}

export function Records({ data, kinds, recordLink }: { data: Daily } & Ledger) {
  const metrics: [string, number, Destination][] = [
    ['到期笔记', data.dueCount, 'review'],
    ['累计错题组', data.errorSets, 'mistakes'],
    ['今日更新笔记', data.notesUpdatedToday, 'notes'],
    ['今日更新档案', data.recordsUpdatedToday, 'saved'],
  ]
  return (
    <>
      <section className="today-panel today-overview" aria-label="学习记录概览">
        <div className="today-panel-head">
          <h2>学习记录</h2>
          <span>{date(data.today)} · 北京时间</span>
        </div>
        <div className="today-metrics">
          {metrics.map(([label, value, to]) => (
            <WorkspaceLink key={to} to={to} from="study">
              <strong>{count(value)}</strong>
              <span>{label}</span>
            </WorkspaceLink>
          ))}
        </div>
      </section>
      <div className="today-columns">
        <article className="today-panel">
          <div className="today-panel-head">
            <h3>到期复习</h3>
            <WorkspaceLink to="review">全部复习</WorkspaceLink>
          </div>
          {data.due.length ? (
            data.due.map((note) => <NoteLink key={note.id} note={note} />)
          ) : (
            <p>暂无到期笔记。</p>
          )}
          {data.dueCount > data.due.length && <p>其余到期笔记可在全部复习中查看。</p>}
        </article>
        <article className="today-panel">
          <div className="today-panel-head">
            <h3>最近笔记</h3>
            <WorkspaceLink to="notes">笔记库</WorkspaceLink>
          </div>
          {data.recentNotes.length ? (
            data.recentNotes.map((note) => <NoteLink key={note.id} note={note} />)
          ) : (
            <p>暂无已保存的正文笔记。</p>
          )}
        </article>
        <article className="today-panel">
          <div className="today-panel-head">
            <h3>最近学习档案</h3>
            <WorkspaceLink to="saved" from="study">
              全部档案
            </WorkspaceLink>
          </div>
          {data.recentRecords.length ? (
            data.recentRecords.map((record) => (
              <a key={record.id} className="today-record" href={record.id ? recordLink(record) : '#saved'}>
                <strong>{record.title}</strong>
                <small>
                  {kinds[record.kind] || '学习档案'} · {date(record.updatedAt)}
                </small>
              </a>
            ))
          ) : (
            <p>暂无已保存的学习档案。</p>
          )}
        </article>
      </div>
    </>
  )
}

export function Plan({ day }: { day: Agenda | null | undefined }) {
  if (day === undefined)
    return (
      <>
        <h2>今日安排</h2>
        <p role="status">正在核对学习计划…</p>
      </>
    )
  if (!day)
    return (
      <>
        <h2>今日安排</h2>
        <p>计划暂时无法读取。其他训练仍可使用。</p>
        <button className="learn-jump" type="button" data-learn-jump="study-planner-root">
          前往重试 ↘
        </button>
      </>
    )
  return (
    <>
      <div className="learn-card-head">
        <h2>今日安排</h2>
        <button type="button" className="learn-jump" data-learn-jump="study-planner-root">
          {day.total ? '查看计划' : '安排任务'} ↘
        </button>
      </div>
      {day.total ? (
        <>
          <div className="learn-counts">
            <strong>
              完成 {day.done}/{day.total} 项
            </strong>
            <span>计划 {day.planned} 分钟</span>
            {day.minutes ? <span>已用 {day.minutes} 分钟</span> : null}
          </div>
          <progress aria-label="今日已完成任务" value={day.done} max={day.total}></progress>
          {day.next.length ? (
            day.next.map((task, index) => {
              const content = (
                <>
                  <span>{task.title}</span>
                  <small>
                    {task.status} · {task.minutes} 分
                  </small>
                </>
              )
              return task.href ? (
                <a key={index} className="learn-task" href={task.href}>
                  {content}
                </a>
              ) : (
                <button key={index} type="button" className="learn-task" data-learn-jump="study-planner-root">
                  {content}
                </button>
              )
            })
          ) : (
            <p>{day.skipped ? '今天其余任务已跳过。' : '今天的计划已全部完成。'}</p>
          )}
        </>
      ) : (
        <p>今天还没有安排任务。可以加入一项训练，也可以先去做题。</p>
      )}
      {day.reviews && day.reviewPath ? (
        <a className="learn-review" href={day.reviewPath}>
          <strong>复习错题</strong>
          <span>
            {day.truncated ? '当前列表 ' : ''}
            {day.reviews} 组 · 打开首组 →
          </span>
        </a>
      ) : null}
    </>
  )
}
