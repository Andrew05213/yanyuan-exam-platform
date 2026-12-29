import { Fragment } from 'react'
import type { buildLearningReport } from '../../../lib/learning-report'
import type { studyReferences } from '../../../lib/study-references'

type Report = ReturnType<typeof buildLearningReport> & {
  studyReferences?: ReturnType<typeof studyReferences>
  recordsUsed: number
  generatedAt: string
  truncated: boolean
  coverage?: { total: number; recordLimit: number; byteLimit: number; outsideWindow: number; skipped: number }
}
type Topic = Report['tags'][number]
type Bucket = { answered: number; correct: number }
type DateLabel = (date: string, withTime?: boolean) => string
type Props = {
  report: Report
  date: DateLabel
  onPractice: (topic: Topic) => void
  onPlan: (topic: Topic) => void
}
const ratio = (value: Bucket) => value?.answered ? value.correct + ' / ' + value.answered : '暂无作答'
const kinds = new Map([['mc', '单选'], ['multiple', '多选'], ['indefinite', '不定项'], ['fill', '填空'], ['order', '排序']])

function Metric({ title, bucket, hint }: { title: string; bucket: Bucket; hint: string }) {
  const percent = bucket.answered ? Math.round(bucket.correct * 100 / bucket.answered) : null
  return (
    <section>
      <h3>{title}</h3><strong>{ratio(bucket)}</strong>
      {percent !== null && <meter min={0} max={100} value={percent} aria-label={title + '正确率'}>{percent}%</meter>}
      <small>{hint}</small>
    </section>
  )
}

function Totals({ report: r }: { report: Report }) {
  const { objective: o, coverage: c } = r
  return (
    <section className="report-totals">
      <h2>答对 / 已作答</h2>
      <div className="report-metrics">
        <Metric title="首次可见" bucket={o.first} hint="每道客观题只取首次可见的有效答题" />
        <Metric title="同题后续" bucket={o.repeat} hint="在其他练习中再次回答的题次" />
        <Metric title="错题复习" bucket={{ answered: r.reviewAnswered, correct: r.reviewCorrect }} hint={r.reviewedSets + ' 个错题组各取最新一轮'} />
      </div>
      <p>笔试客观题合计 {ratio(o)}。未答 {o.unanswered} 题次，无法核分 {r.unscorable} 题次，均不计入正确率。</p>
      <details className="report-coverage" open={r.truncated}>
        <summary>{r.truncated ? '报告仅覆盖部分档案 · ' : ''}统计范围与口径 · 纳入 {r.recordsUsed}{c ? ' / ' + c.total : ''} 份</summary>
        {c && <p>按最近更新顺序，最多取 {c.recordLimit} 份，合计 {c.byteLimit / 1e6} MB。范围外 {c.outsideWindow} 份，另有 {c.skipped} 份在读取时变化或格式异常。可从<a href="#saved">档案</a>核对原件。</p>}
        <p>{r.evidence} 核分规则 v{r.scoringVersion}。本机未归档的练习不在此列。</p>
      </details>
    </section>
  )
}

function Sources({ topic, date }: { topic: Topic; date: DateLabel }) {
  return (
    <details>
      <summary>查看作答依据 · {topic.sources.length}</summary>
      <div className="report-tools">
        {topic.sources.map((s, i) => {
          const group = s.kind === 'error-set'
          const path = (group ? '#mistake/' : '#attempt/') + encodeURIComponent(s.id)
          const qid = !group && s.qid && /^[1-9]\d{0,5}$/.test(String(s.qid)) ? s.qid : null
          return (
            <Fragment key={s.id}>
              <a className="text-link" href={path + (qid ? '/q/' + qid : '')}>
                {i + 1} · {group ? '错题组' : qid ? '第 ' + qid + ' 题' : '作答'}{s.date ? ' · ' + date(s.date) : ''}
              </a>
              {group && <a className="text-link" href={path + '/redo'}>遮卷重练第 {i + 1} 组</a>}
            </Fragment>
          )
        })}
      </div>
    </details>
  )
}

function Topics({ report: r, date, onPractice, onPlan }: Props) {
  return (
    <section className="report-priorities">
      <h2>从错题开始</h2>
      <p>{r.uniqueWrong} 道不同错题中，{r.repeatWrong} 道有多次记录。手动报错 {r.manualErrorObservations} 条，另有 {r.derivedOutsideWindow || 0} 条关联的原答卷不在本次范围内。</p>
      {r.tags.length ? (
        <>
          <p>按不同错题数排序，展示 {r.tags.length} / {r.tagCount ?? r.tags.length} 个知识点。每项最多列出 5 份来源档案。</p>
          <ol className="report-topic-list">
            {r.tags.map((topic, index) => (
              <li key={index}>
                <div>
                  <h3><span>{topic.subject}</span> {topic.tag}</h3>
                  <p>{topic.uniqueWrong} 道不同错题 · {topic.observations} 次记录 · 最近 {date(topic.lastSeen)}</p>
                  <p>首次 {ratio(topic.first)}　后续 {ratio(topic.repeat)}</p>
                </div>
                <div className="report-topic-actions">
                  <button type="button" className="btn secondary" data-report-action="practice" data-report-index={index}
                    onClick={() => onPractice(topic)}>专项组卷</button>
                  <button type="button" className="btn secondary" data-report-action="plan" data-report-index={index}
                    onClick={() => onPlan(topic)}>加入计划草稿</button>
                </div>
                <Sources topic={topic} date={date} />
              </li>
            ))}
          </ol>
        </>
      ) : <>
        <p>目前还没有可核对的错题记录。先完成并保存一份练习，或在错题库手动报错。</p>
        <a href="#studio" className="btn secondary">开始组卷</a>
      </>}
    </section>
  )
}

function points(item: Report['subjective']['manual']) {
  return item.count ? item.count + ' 题 · ' + Number(item.score.toFixed(2)) + ' / ' + Number(item.max.toFixed(2)) : '无有效评分'
}

function Breakdown({ report: r, date }: Pick<Props, 'report' | 'date'>) {
  const { subjective: s, reviewSummary: review } = r
  const types = Object.entries(r.objective.byKind)
  return (
    <section id="report-breakdown">
      <h2>按题型核对</h2>
      <dl className="report-by-kind">
        {types.length ? types.map(([kind, value]) => <div key={kind}><dt>{kinds.get(kind) ?? kind}</dt><dd>{ratio(value)}</dd></div>)
          : <div><dt>客观题</dt><dd>暂无作答</dd></div>}
      </dl>
      <h3>笔试主观题得分</h3><p>人工 {points(s.manual)}　AI {points(s.ai)}　待批改 {s.pending} 题次</p>
      {review && <>
        <h3>最近一轮错题复习</h3>
        <p>共 {review.total} 题次，答对 {r.reviewCorrect}，答错 {r.reviewAnswered - r.reviewCorrect}，未答 {review.unanswered}，无法核对 {review.unscorable}。另有 {review.unmatched} 份复习未找到同范围的原组。</p>
        {review.history.length > 0 && <details>
          <summary>查看最近 {review.history.length} 组记录</summary>
          {review.history.map(item => (
            <div className="report-history-row" key={item.id}>
              <strong>{date(item.date)}</strong><span>{ratio(item)} · 共 {item.total} 题</span>
              <div className="report-tools">
                <a href={'#attempt/' + encodeURIComponent(item.id)}>查看复习</a>
                <a href={'#mistake/' + encodeURIComponent(item.parentId) + '/redo'}>再练一轮</a>
              </div>
            </div>
          ))}
        </details>}
      </>}
    </section>
  )
}

function Performance({ data, date }: { data: Report['performance']; date: DateLabel }) {
  const score = (v?: number | null) => v == null ? '未评分' : v + ' / 100'
  function history(rows: typeof data.oral, essay: boolean) {
    if (!rows.length) return null
    return (
      <details>
        <summary>{essay ? '作文原稿与复评' : '口试与转写'} · 最近 {rows.length} 份</summary>
        {[...rows].reverse().map(item => (
          <div className="report-history-row" key={item.id}>
            <div><strong>{date(item.date)}</strong><p>{item.type} · {item.language}</p></div>
            <div>
              <span>{essay ? '首次' : '口试'} {score(item.score)} · {item.reviewer}</span>
              <p>{essay ? '同稿最新 ' + score(item.latest) : '文字 AI ' + score(data.oralAI.find(row => row.id === item.id)?.score)}</p>
            </div>
            <a href={(essay ? '#essay/' : '#attempt/') + encodeURIComponent(item.id)}>打开原档案</a>
          </div>
        ))}
      </details>
    )
  }
  return (
    <section id="report-performance">
      <h2>口试与作文评分历史</h2>
      <p>口试 {data.oralRecords} 份，有效口头评分 {data.oralRated} 份，文字 AI 评分 {data.oralAIRated} 份。</p>
      {history(data.oral, false)}
      <p>作文 {data.essayRecords} 份，首次完整评分 {data.essayRated} 份。</p>{history(data.essay, true)}
      <p>{data.note}</p>
    </section>
  )
}

function References({ rows }: { rows: Report['studyReferences'] }) {
  if (!rows?.length) return null
  return (
    <section className="hub-panel">
      <h2>结合错题阅读</h2>
      {rows.map((row, index) => (
        <article key={index}>
          <h3>{row.subject} · {row.tag}</h3><p>{row.uniqueWrong} 道不同错题匹配此知识点。</p>
          <ul>{row.materials.map(m => (
            <li key={m.id}>{/^\/literature\?work=[\w-]+#reader$/.test(m.href) ? <a href={m.href}>{m.title}</a> : m.title}</li>
          ))}</ul>
          <p>{row.sources.map((source, i) =>
            <Fragment key={source.id}>{i > 0 && ' · '}
              <a href={(source.kind === 'error-set' ? '#mistake/' : '#attempt/') + encodeURIComponent(source.id)}>作答依据 {i + 1}</a>
            </Fragment>)}</p>
        </article>
      ))}
    </section>
  )
}

export function ReportWorkspace(props: Props) {
  const { report, date } = props
  return (
    <div className="report-workspace">
      <header className="page-heading"><h1>学习报告</h1><p>本人已保存的练习 · {date(report.generatedAt, true)}</p></header>
      <nav className="report-tools" aria-label="报告操作">
        <a className="btn primary" href="#reviews">复习队列</a><a className="btn secondary" href="#mistakes">错题库</a>
        <a className="text-link" href="#saved">学习档案</a>
        <button type="button" className="text-link" data-quality="report-export">导出分析数据</button>
      </nav>
      <Totals report={report} />
      <div id="report-practice-panel" tabIndex={-1} />
      <Topics {...props} />
      <Breakdown report={report} date={date} />
      {report.performance && <Performance data={report.performance} date={date} />}
      <References rows={report.studyReferences} />
    </div>
  )
}
