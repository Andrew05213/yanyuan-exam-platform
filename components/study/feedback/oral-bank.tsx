import { Options, type Choice } from './shared'
import type { OralItem } from './oral-task'

type Criteria = { type: string; level: string; time: string; query: string }
type BankProps = {
  schoolId: string
  language: string
  schoolName: string
  schools: Choice[]
  languages: Choice[]
  types: Record<string, string>
  available: Choice[]
  criteria: Criteria
  cards: OralItem[]
  count: number
  total: number
  format: (seconds: number) => string
  onTime: () => void
  onReset: () => void
  onMore: () => void
}

export function OralBank({ schoolId, language, schoolName, schools, languages, types, available, criteria,
  cards, count, total, format, onTime, onReset, onMore }: BankProps) {
  const group = schoolId + '/' + language
  function more() {
    const first = cards.length
    onMore()
    document.querySelectorAll<HTMLElement>('#hub-oral-results h2 a')[first]?.focus()
  }
  function reset() {
    onReset()
    document.getElementById('hub-oral-query')?.focus()
  }
  return <div className="oral-bank">
    <header className="page-heading page-heading--split">
      <div><h1>口试训练</h1></div>
      <button type="button" className="btn primary" data-hub="random-task" disabled={!count}>随机练一道</button>
    </header>
    <section className="oral-filter" aria-label="筛选口试任务">
      <div className="oral-fields">
        <label>训练学校<select id="hub-oral-school" defaultValue={schoolId}><Options values={schools} /></select></label>
        <div className="school-language-filter" key={schoolId}>
          <label>目标语种<select data-school-language={schoolId} defaultValue={language}><Options values={languages} /></select></label>
        </div>
        <label>题型<select id="hub-oral-type" key={group} defaultValue={criteria.type}>
          <option value="all">全部题型</option><Options values={available} />
        </select></label>
        <label>层级<select id="hub-oral-level" key={group} defaultValue={criteria.level}>
          <option value="all">全部</option><option>基础</option><option>进阶</option><option>挑战</option>
        </select></label>
        <label>用时上限<select id="oral-time" key={group} defaultValue={criteria.time} onChange={onTime}>
          <option value="0">不限时间</option><option value="180">3 分钟</option>
          <option value="300">5 分钟</option><option value="480">8 分钟</option>
        </select></label>
      </div>
      <div className="oral-lookup">
        <label><span className="oral-reader-label">查找口试任务</span><input type="search" id="hub-oral-query" key={group}
          defaultValue={criteria.query} placeholder="查找题型、标题或原文" /></label>
        <button type="button" className="btn secondary" data-oral="reset" onClick={reset}>清空筛选</button>
      </div>
      <div className="oral-summary">
        <p id="hub-filter-count" aria-live="polite">{schoolName} · {count} / {total} 项</p>
        <a id="oral-school-link" href={'#school/' + group}>学校训练说明 ↗</a>
      </div>
    </section>
    <div className="oral-summary">
      <p>用时含准备和作答，仅供练习。</p>
      <a id="oral-track-link" href={'#oral/' + group}>本组链接 ↗</a>
    </div>
    <section id="hub-oral-results" className="oral-list" aria-label="口试任务">
      {cards.map((item) => <article key={item.id}>
        <div>
          <span>{types[item.type]} · {item.level} · {item.language}</span>
          <h2><a href={'#task/' + schoolId + '/' + item.id + '/' + language}>{item.title}</a></h2>
          <p>{item.prompt.slice(0, 130)}{item.prompt.length > 130 ? '…' : ''}</p>
        </div>
        <div className="oral-length">
          <b>{format(item.prepSeconds + item.answerSeconds)}</b>
          <span>准备 {format(item.prepSeconds)} · 作答 {format(item.answerSeconds)}</span>
        </div>
      </article>)}
      {!cards.length && <p className="notice" role="status">没有符合条件的任务，请放宽用时或清空筛选。</p>}
    </section>
    <button type="button" className="btn secondary" data-oral="more" hidden={cards.length >= count} onClick={more}>
      再看 18 项
    </button>
  </div>
}
