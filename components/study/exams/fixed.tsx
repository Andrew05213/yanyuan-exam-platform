import { Fragment } from 'react'
import { RichText } from '../progress/content'
import { downloadPath, externalUrl, type Answers, type Block, type Question } from './types'

type Section = { id: string; title: string; description?: string; blocks: Block[] }
type Paper = {
  id: string
  title: string
  version: string
  subject: string
  count: number
  duration: number
  intro: string
  studentPdf?: string | null
  answerPdf?: string | null
  archived?: boolean
  archiveNote?: string
  sections: Section[]
}
type Score = { score: number; answered: number; correct: number }
type FixedState = {
  answers: Answers
  flags?: string[]
  cursor?: string
  view?: 'one' | 'all'
  submitted?: Score
}
type FixedProps = {
  paper: Paper
  state: FixedState
  receipt?: { date: string; elapsed: string } | null
  showAnswers: boolean
  wrongOnly: boolean
  material: boolean
}
type Row = { section: Section; block: Block; question: Question }

function Reading({ paper, block }: { paper: Paper; block: Block }) {
  if (!block.text) return null
  const english = paper.subject === '英语'
  const url = externalUrl(block.sourceUrl)
  return (
    <article className={'reading' + (english ? ' english-text' : '')}>
      <div className="reading-head">
        <h3>{block.title}</h3>
        <div className="reading-source">
          {block.source}
          {url && <> · <a href={url} target="_blank" rel="noopener noreferrer">原文出处</a></>}
        </div>
      </div>
      <div className="reading-body">
        {block.poem ? <p className="poem">{block.text}</p> :
          (block.paragraphs ?? [block.text]).map((paragraph, i) => (
            <p key={i}>
              {english && block.title.startsWith('Passage') && <><span className="paragraph-no">{i + 1}</span>{' '}</>}
              <RichText html={paragraph} />
            </p>
          ))}
      </div>
      {block.note && <div className="reading-note">{block.note}</div>}
    </article>
  )
}

function Problem({ view, section, question: q }: { view: FixedProps; section: Section; question: Question }) {
  const { paper, state, showAnswers, receipt } = view
  const selected = state.answers[q.id]
  const marked = !!state.flags?.includes(String(q.id))
  const english = paper.subject === '英语'
  const compact = paper.subject === '数学' || section.id === 'en-mc' || section.id === 'en-cloze'
  return (
    <div className="fixed-problem">
      <article id={'q-' + paper.id + '-' + q.id} className={'question' + (showAnswers ? ' review' : '')}>
        <div className="question-head">
          <span className="question-num">{q.id}</span>
          <div tabIndex={-1} className={'question-stem' + (english ? ' en' : '')}>
            {section.id === 'en-cloze' ? 'Blank ' + q.id : <RichText html={q.stemHtml} text={q.stem} />}
          </div>
          <span className="question-points">{q.points} 分</span>
        </div>
        <div className={'options' + (compact ? ' compact' : '')} role="radiogroup" aria-label={'第 ' + q.id + ' 题'}>
          {(q.optionsHtml ?? q.options ?? []).map((option, i) => {
            const letter = 'ABCD'[i]
            const status = !showAnswers ? '' : letter === q.answer ? ' correct' : selected === letter ? ' wrong' : ''
            return (
              <label key={letter} className={'option' + (english ? ' en' : '') + status}>
                <input type="radio" name={paper.id + '-' + q.id} data-question={q.id}
                  disabled={!!receipt} value={letter} defaultChecked={selected === letter} />
                <span className="option-letter">{letter}</span>
                <span className="option-content"><RichText html={q.optionsHtml?.[i]} text={option} /></span>
              </label>
            )
          })}
        </div>
        {showAnswers && (
          <details className="analysis" open={selected !== q.answer}>
            <summary>正确答案 {q.answer} · {q.tag}</summary>
            <p><RichText html={q.analysisHtml} text={q.analysis} /></p>
          </details>
        )}
      </article>
      {!receipt && (
        <button className="fixed-flag" data-fixed="flag" data-id={q.id}
          aria-label={'标记第 ' + q.id + ' 题'} aria-pressed={marked}>
          {marked ? '取消标记' : '标记本题'}
        </button>
      )}
    </div>
  )
}

function Header({ paper, state, receipt }: FixedProps) {
  const score = state.submitted
  return (
    <header className="fixed-head">
      <div>
        <a href={receipt ? '#records' : '#library'}>← {receipt ? '本机记录' : '三科模拟卷'}</a>
        <span>第 {paper.version} 版 · {paper.count} 题 · {paper.duration} 分钟</span>
      </div>
      <h1>{paper.title}</h1>
      {receipt && <p>历史复盘 · {receipt.date} · 用时 {receipt.elapsed} · 只读</p>}
      <details>
        <summary>试卷说明和下载</summary>
        <p>{paper.intro}</p>
        <div>
          {paper.studentPdf ? <>
            <a href={downloadPath(paper.studentPdf)} download>下载学生卷</a>
            <a href={downloadPath(paper.answerPdf)} download>下载答案解析</a>
          </> : <a href="sources/chinese-literary-reference.docx" download>下载参考卷（含答案）</a>}
        </div>
      </details>
      {paper.archived && <p className="notice">
        {paper.archiveNote || '这是旧版语文卷，现代文为 AI 生成。'} <a href="#paper/chinese-a-literary">打开文学素养提升版</a>
      </p>}
      {score && <div className="score-box fixed-result" tabIndex={-1}>
        <strong>{score.score} <small>/ 100 分</small></strong>
        <span>答对 {score.correct} 题 · 错 {score.answered - score.correct} 题 · 未答 {paper.count - score.answered} 题</span>
        {receipt ? <a href={'#paper/' + paper.id}>回到当前练习 →</a> : <a href="#records">查看本机历史 →</a>}
      </div>}
    </header>
  )
}

function Navigation({ view, rows }: { view: FixedProps; rows: Row[] }) {
  const { paper, receipt, state, showAnswers, wrongOnly } = view
  return (
    <div className="fixed-tools">
      <div className="fixed-toolbar">
        <div className="fixed-mode">
          <button data-fixed="one" aria-pressed={state.view !== 'all'}>逐题</button>
          <button data-fixed="all" aria-pressed={state.view === 'all'}>整卷</button>
        </div>
        <span id="progress-label">已答 {Object.keys(state.answers).length}/{paper.count}</span>
        {!receipt && <>
          <div className="fixed-clock">
            <span id="timer" role="timer" />
            <button className="btn secondary" data-action="timer" id="timer-button">开始计时</button>
          </div>
          <button className="btn primary" data-action="submit">提交并计分</button>
        </>}
      </div>
      <div className="fixed-options">
        <details className="fixed-index">
          <summary>答题卡{state.flags?.length ? ' · ' + state.flags.length + ' 标记' : ''}</summary>
          <div className="fixed-list">
            {rows.map(({ question: q }) => {
              const answer = state.answers[q.id]
              const marked = state.flags?.includes(String(q.id))
              const verdict = showAnswers && answer ? (answer === q.answer ? 'good' : 'bad') : ''
              const hint = verdict === 'good' ? '，正确' : verdict === 'bad' ? '，错误' : ''
              return (
                <button key={q.id} type="button" data-jump={q.id} data-flagged={marked ? '' : undefined}
                  className={['q-nav', answer ? 'answered' : '', verdict].filter(Boolean).join(' ')}
                  aria-label={'跳到第 ' + q.id + ' 题，' + (marked ? '已标记，' : '') + (answer ? '已选 ' + answer : '未答') + hint}
                  aria-current={String(q.id) === state.cursor ? 'step' : undefined}>
                  {q.id}
                </button>
              )
            })}
          </div>
          <p>有圆点的题号表示已标记。可直接跳到任一题。</p>
        </details>
        {!receipt && <><button data-fixed="unanswered">找未答</button><button data-fixed="flagged">找标记</button></>}
        <button data-action="answers">{showAnswers ? '隐藏解析' : '查看解析'}</button>
        {showAnswers && <label><input id="wrong-only" type="checkbox" defaultChecked={wrongOnly} /> 只看错题与未答</label>}
      </div>
      {!receipt && <p id="fixed-storage" role="status" />}
    </div>
  )
}

function Single({ view, rows }: { view: FixedProps; rows: Row[] }) {
  const { paper, state, material, receipt } = view
  const index = Math.max(0, rows.findIndex(({ question }) => String(question.id) === state.cursor))
  const { question, section, block } = rows[index]
  return (
    <section className="fixed-single">
      <div className="fixed-section">
        <h2>{section.title}</h2>
        {block.text && <button className="fixed-material" data-fixed="material" aria-expanded={material} aria-controls="fixed-material">
          {material ? '收起材料' : '查看材料'}
        </button>}
      </div>
      {section.description && <p className="fixed-description">{section.description}</p>}
      <div className={'fixed-columns' + (block.text && material ? ' fixed-split' : '')}>
        {block.text && <div id="fixed-material" data-passage={paper.id + '-' + block.questions[0].id}
          tabIndex={0} role="region" aria-label="本题材料" hidden={!material}>
          <Reading paper={paper} block={block} />
        </div>}
        <div className="fixed-side">
          <Problem view={view} question={question} section={section} key={question.id} />
          <div className="fixed-switch">
            <button className="btn secondary" data-fixed="back" disabled={index === 0}>上一题</button>
            <span>{index + 1} / {rows.length}</span>
            {index !== rows.length - 1 ? <button className="btn primary" data-fixed="next">下一题</button> :
              receipt ? <a className="btn secondary" href="#records">返回记录</a> :
                <button className="btn primary" data-action="submit">提交并计分</button>}
          </div>
        </div>
      </div>
    </section>
  )
}

export function FixedPaper(view: FixedProps) {
  const { paper, state, wrongOnly, receipt } = view
  const rows = paper.sections.flatMap((section) => section.blocks.flatMap((block) =>
    block.questions.map((question) => ({ section, block, question }))))
  const visible = rows.filter(({ question: q }) => !wrongOnly || state.answers[q.id] !== q.answer)
  const allowed = new Set(visible.map(({ question }) => question.id))
  return (
    <div className="fixed-page">
      <Header {...view} />
      <Navigation view={view} rows={rows} />
      <div className="fixed-main">
        {!visible.length ? <p className="notice" role="status">没有错题或未答题。<button className="text-link" data-fixed="clear">查看全部</button></p> :
          state.view !== 'all' ? <Single view={view} rows={visible} /> :
            paper.sections.map((section) => {
              const blocks = section.blocks.filter((b) => b.questions.some((q) => allowed.has(q.id)))
              if (!blocks.length) return null
              return <section key={section.id}>
                <div className="fixed-section"><h2>{section.title}</h2></div>
                <p className="fixed-description">{section.description}</p>
                {blocks.map((block) => (
                  <Fragment key={block.questions[0].id}>
                    <Reading paper={paper} block={block} />
                    {block.questions.filter((q) => allowed.has(q.id)).map((q) =>
                      <Problem key={q.id} question={q} section={section} view={view} />)}
                  </Fragment>
                ))}
              </section>
            })}
      </div>
      <footer>
        {receipt ? <a href="#records">← 返回本机记录</a> : <>
          <p>答题仅保存在本浏览器。切到后台会暂停，时间到后可以继续核对。重做会保留此前已交记录。</p>
          <button className="btn secondary" data-action="reset">重新作答</button>
          <button className="btn secondary" data-action="export">导出练习备份</button>
          <a href="#records">本机记录</a>
        </>}
      </footer>
    </div>
  )
}

export function FixedSubmission({ total, remaining, flags }: { total: number; remaining: number; flags: number }) {
  return (
    <form method="dialog">
      <h2 id="fixed-prompt">提交这次练习？</h2>
      <p>已答 {total - remaining} / {total} 题，还有 {remaining} 题未答。{flags ? '有 ' + flags + ' 道标记题。' : ''}</p>
      <p>未答题计 0 分。本次提交会保留在本机记录中。</p>
      <div className="dialog-actions">
        <button className="btn secondary" value="cancel">继续答题</button>
        <button className="btn primary" value="confirm">确认提交</button>
      </div>
    </form>
  )
}

type RecordRow = Score & {
  attemptId?: string
  paper: Pick<Paper, 'id' | 'title' | 'version' | 'count'>
  date: string
  elapsed: string
}
type History = { storageNote: string; warning?: string; raw: boolean; total: number; limit: number; rows: RecordRow[] }
export function FixedRecords({ storageNote, warning, raw, total, rows, limit }: History) {
  return (
    <>
      <div className="page-heading page-heading--split">
        <div><h1>本机练习记录</h1><p>{storageNote}</p></div>
        <div className="page-actions">
          <button className="btn primary" data-action="export">导出记录</button>
          <button className="btn secondary" data-action="import">导入备份</button>
        </div>
      </div>
      {warning && <div className="notice" role="alert">{warning}
        {raw && <button className="btn secondary" data-action="export-raw">导出本页载入的原件</button>}
      </div>}
      <div className="record-panel">
        {total ? <>
          <p>已显示 {rows.length} / {total} 次练习。复盘只读，回到练习会打开当前进度。</p>
          <div className="record-list">
            {rows.map((row, i) => (
              <article key={row.attemptId || total - i} className="record-row">
                <div className="record-score">{row.score}<small>/100</small></div>
                <div>
                  <h3>{row.paper.title} · v{row.paper.version}</h3>
                  <p>{row.date} · 已答 {row.answered}/{row.paper.count} · 答对 {row.correct} · 用时 {row.elapsed}</p>
                </div>
                <div className="fixed-record-links">
                  {row.attemptId ? <a className="btn secondary" href={'#fixed-review/' + row.attemptId}>复盘这次</a> :
                    <button className="btn secondary" data-fixed-record={total - i - 1}>复盘这次</button>}
                  <a href={'#paper/' + row.paper.id}>回到练习</a>
                </div>
              </article>
            ))}
          </div>
          {rows.length < total && <button className="btn secondary" data-fixed-more={limit + 40}>再看 40 条</button>}
        </> : <div className="empty-state"><h2>还没有提交的练习</h2><a className="btn primary" href="#library">选一份模拟卷</a></div>}
      </div>
    </>
  )
}
