import { Fragment } from 'react'
import { Paragraphs, RichText } from './content'

type Question = {
  id: number | string
  kind?: string
  tag?: string
  stem: string
  stemHtml?: string
  analysis?: string
  analysisHtml?: string
  options?: string[]
  optionsHtml?: string[]
  paragraphs?: Record<string, string>
  accepted?: string[]
  answer?: string
}
type Context = { text: string; title?: string; source?: string; sourceUrl?: string; paragraphs?: string[] }
type Entry = {
  qid: string | number
  selected: string
  correct: string
  question: Question
  context?: Context | null
}
type Feedback = { optionAnalysis: string; method: string[]; learningPoints: string[] }
export type Snapshot = {
  entries: Entry[]
  packet: { title: string }
  unreported?: number
  reported?: number
  consistent?: (string | number)[]
  sourceAttemptId?: string
}
type Action = 'toggle-redo' | 'export-errors' | 'print-errors' | 'review-local' | 'review-original'
  | 'review-compare' | 'error-variant' | 'submit-redo' | 'save-error-reflection'
type OnAction = (action: Action, index?: number) => void
type AnalysisProps = {
  snapshot: Snapshot
  feedback: (entry: Entry) => Feedback
  onAction?: OnAction
}
type RedoProps = {
  entries: Entry[]
  answers: Record<string, string>
  onAnswer: (id: string, value: string) => void
}

function textQuestion(q: Question) {
  return q.kind === 'fill' || q.kind === 'order'
}

function sourceUrl(value?: string) {
  if (!value || !/^https:\/\//i.test(value)) return
  try {
    const url = new URL(value)
    if (url.protocol === 'https:' && !url.username && !url.password) return url.href
  } catch {
    return
  }
}

function OriginalLink({ attempt, id }: { attempt?: string; id: string | number }) {
  if (typeof attempt !== 'string' || !/^[A-Za-z0-9_-]{1,100}$/.test(attempt) || !/^\d{1,6}$/.test(String(id)))
    return null
  return <a className="text-link no-print" href={'#attempt/' + attempt + '/q/' + id}>返回原始作答中的这道题 ↗</a>
}

function Material({ context }: { context: Context }) {
  const href = sourceUrl(context.sourceUrl)
  const paragraphs = Array.isArray(context.paragraphs) && context.paragraphs.length
    ? context.paragraphs : String(context.text ?? '').split('\n\n')
  return (
    <details className="flow-context">
      <summary>必要原文 · {context.title}</summary>
      <div className="english-copy">
        {paragraphs.map((value, index) => <p key={index}><RichText html={value} /></p>)}
      </div>
      <div className="hub-source-note">
        {context.source}
        {href && <> <a href={href} target="_blank" rel="noopener noreferrer">原文 ↗</a></>}
      </div>
    </details>
  )
}

function Segments({ question }: { question: Question }) {
  return Object.entries(question.paragraphs ?? {}).map(([key, text]) => <p key={key}>{key} · {String(text)}</p>)
}

function Explanation({ entry, feedback }: { entry: Entry; feedback: Feedback }) {
  const q = entry.question
  return (
    <>
      <div className="flow-error-options">
        {q.options?.map((option, i) => {
          const letter = 'ABCD'[i]
          const correct = entry.correct.includes(letter)
          const selected = entry.selected.includes(letter)
          return (
            <div key={letter} className={correct ? 'is-correct' : selected ? 'is-selected' : ''}>
              <b>{letter}</b><span><RichText html={q.optionsHtml?.[i]} text={option} /></span>
              <small>{correct ? '参考答案' : selected ? '首次所填' : ''}</small>
            </div>
          )
        })}
      </div>
      <div className="flow-feedback-grid">
        <section>
          <h3>定位 / 规则依据</h3><div><RichText html={q.analysisHtml} text={q.analysis} /></div>
          <h3>所填项的差别</h3><p>{feedback.optionAnalysis}</p>
        </section>
        <section>
          <h3>下一次怎样判断</h3><ol>{feedback.method.map((m, i) => <li key={i}>{m}</li>)}</ol>
          <h3>本题知识点 / 语料</h3><ul>{feedback.learningPoints.map((m, i) => <li key={i}>{m}</li>)}</ul>
        </section>
      </div>
    </>
  )
}

export function ErrorAnalysis({ snapshot, feedback, onAction }: AnalysisProps) {
  return snapshot.entries.map((entry, index) => {
    const q = entry.question
    const text = textQuestion(q)
    return (
      <article className="hub-panel flow-error-card flow-space" key={entry.qid}>
        <div className="flow-error-heading">
          <span className="question-num">{entry.qid}</span><h2>{q.tag || '知识点'}</h2>
          {!text && <span className="flow-error-choice">首次所填 {entry.selected} → 参考 {entry.correct}</span>}
        </div>
        <OriginalLink attempt={snapshot.sourceAttemptId} id={entry.qid} />
        <div className="flow-question-source"><RichText html={q.stemHtml} text={q.stem} /></div>
        {entry.context && <Material context={entry.context} />}
        {text ? (
          <>
            <Segments question={q} />
            <p>首次作答：{entry.selected}</p><p>参考答案：{entry.correct}</p>
            <p><RichText html={q.analysisHtml} text={q.analysis} /></p>
          </>
        ) : (
          <>
            <Explanation entry={entry} feedback={feedback(entry)} />
            {onAction && <button type="button" className="btn secondary no-print" data-flow="error-variant"
              data-entry={index} onClick={() => onAction('error-variant', index)}>生成同知识点练习 ↗</button>}
          </>
        )}
      </article>
    )
  })
}

// Redo receives the saved response draft but never renders the original
// selection, the key or an explanation until the user switches views.
export function RedoQuestions({ entries, answers, onAnswer }: RedoProps) {
  return (
    <>
      <div className="notice">本轮为复习，首次作答与记录会保留。只核对这组已报告题。</div>
      {entries.map(entry => {
        const q = entry.question
        const id = String(entry.qid)
        const multi = q.kind === 'multiple' || q.kind === 'indefinite'
        const answer = answers[id] ?? ''
        return (
          <article key={id} className="question" aria-label={'第 ' + id + ' 题'}>
            <div className="question-head">
              <span className="question-num">{id}</span>
              <div className="question-stem"><RichText html={q.stemHtml} text={q.stem} /></div>
            </div>
            {entry.context && <details className="flow-context"><summary>查看原文</summary>
              <div className="english-copy"><Paragraphs text={entry.context.text} /></div></details>}
            {textQuestion(q) ? (
              <>
                <Segments question={q} />
                <label>本次答案<input maxLength={40000} type="text" data-redo-answer={id}
                  defaultValue={answer} onInput={e => onAnswer(id, e.currentTarget.value)} /></label>
              </>
            ) : (
              <div className="options">
                {q.options?.map((option, index) => {
                  const letter = 'ABCD'[index]
                  return (
                    <label key={letter} className="option">
                      <input type={multi ? 'checkbox' : 'radio'} name={'redo-' + id} data-redo-answer={id}
                        value={letter} defaultChecked={answer.includes(letter)}
                        onChange={event => {
                          const element = event.currentTarget
                          const values = element.closest('.options')?.querySelectorAll<HTMLInputElement>('input:checked')
                          onAnswer(id, multi && values ? Array.from(values, box => box.value).sort().join('') : letter)
                        }} />
                      <span className="option-letter">{letter}</span>{' '}
                      <RichText html={q.optionsHtml?.[index]} text={option} />
                    </label>
                  )
                })}
              </div>
            )}
          </article>
        )
      })}
    </>
  )
}

type ReviewProps = AnalysisProps & Omit<RedoProps, 'entries'> & {
  id: string
  redo: boolean
  blocked: boolean
  latest?: string
  warning: string
  cloud?: string
  sending: boolean
  pending: boolean
  saving: boolean
  reflection: string
  reflectionStatus: string
  result: string
  onNote: (value: string) => void
  onAction: OnAction
}

export function MistakeRecord(props: ReviewProps) {
  const { snapshot, answers, onAction, redo } = props
  const answered = Object.values(answers).filter(value => value.trim()).length
  return (
    <div data-mistake-controls="">
      <a className="back-link" href="#mistakes">← 返回错题快录</a>
      <header className="exam-header">
        <div><h1>错题分析与复习</h1>
          <div className="meta">{snapshot.packet.title} · 已报{snapshot.reported ?? snapshot.entries.length}题 · 错题{snapshot.entries.length}题 · {snapshot.unreported ?? '未知'}题未记录</div>
        </div><span className="hub-cloud-state saved">✓ 首次报错已归档</span>
      </header>
      <div className="toolbar no-print">
        <a className="btn secondary" href={'/?reviewError=' + encodeURIComponent(props.id) + '#today'}>安排下一次复习</a>
        <button type="button" className="btn primary" data-flow="toggle-redo" aria-pressed={redo}
          onClick={() => onAction('toggle-redo')}>{redo ? '返回首次选项与解析' : '遮住答案重做'}</button>
        <button type="button" className="btn secondary" data-flow="export-errors" onClick={() => onAction('export-errors')}>导出原题与分析</button>
        <button type="button" className="btn secondary" data-flow="print-errors" onClick={() => onAction('print-errors')}>打印 / 存为PDF</button>
      </div>
      {!!snapshot.consistent?.length && <div className="hub-form-note">第 {snapshot.consistent.join('、')} 题的所填选项与当前参考答案一致，未列入错题。</div>}
      <div className="review-head">
        <span id="review-progress" role="status">{answered} / {snapshot.entries.length} 题已答</span>
        <button type="button" className="text-link" data-flow="review-local" onClick={() => onAction('review-local')}>导出本机复习草稿</button>
        {props.blocked && <button type="button" className="text-link" data-flow="review-original" onClick={() => onAction('review-original')}>导出本机原件</button>}
        <a id="review-latest" className="text-link" href={props.latest ? '#attempt/' + encodeURIComponent(props.latest) : undefined} hidden={!props.latest}>打开已保存的上一轮</a>
      </div>
      <div id="review-warning" role="status">{props.warning}</div>
      <aside id="review-compare" hidden={props.cloud === undefined}>
        <b>云端复盘</b><blockquote>{props.cloud}</blockquote>
        <button type="button" className="btn secondary" data-flow="review-compare" onClick={() => onAction('review-compare')}>已对照，用当前云端版本作为保存基准</button>
      </aside>
      {redo ? (
        <>
          <RedoQuestions entries={snapshot.entries} answers={answers} onAnswer={props.onAnswer} />
          <button type="button" className="btn primary no-print" data-flow="submit-redo" disabled={props.sending}
            onClick={() => onAction('submit-redo')}>{props.sending ? '正在确认…' : props.pending ? '重试上次提交' : '核对并另存本轮复习'}</button>
          <div id="mistake-redo-result" className="hub-form-note" role="status">{props.result}</div>
        </>
      ) : <ErrorAnalysis snapshot={snapshot} feedback={props.feedback} onAction={onAction} />}
      <section className="hub-panel flow-space no-print">
        <h2>补充自己的错因与改进</h2>
        <textarea className="flow-full-textarea" id="mistake-reflection" aria-label="个人复盘" maxLength={40000} rows={4}
          defaultValue={props.reflection} onInput={e => props.onNote(e.currentTarget.value)} />
        <button type="button" className="btn secondary flow-space" data-flow="save-error-reflection"
          disabled={props.saving} onClick={() => onAction('save-error-reflection')}>保存复盘补充</button>
        <span id="mistake-reflection-status" className="hub-form-note" role="status">{props.reflectionStatus}</span>
      </section>
    </div>
  )
}

type Round = {
  title: string
  date: string
  parent: string
  summary?: string
  questions: { id: string; answer: string; outcome: string; q: Question }[]
  onDownload: () => void
}

export function ReviewReceipt({ title, date, parent, summary, questions, onDownload }: Round) {
  const group = '#mistake/' + encodeURIComponent(parent)
  return (
    <div className="review-sheet">
      <a className="back-link" href="#saved">← 学习档案</a>
      <header className="exam-header"><div><h1>本轮复习记录</h1><div className="meta">{title} · {date}</div></div></header>
      <div className="toolbar">
        <a className="btn primary" href={group + '/redo'}>再练一轮</a>
        <a className="btn secondary" href={group}>首次记录与解析</a>
        <a className="text-link" href={'/?reviewError=' + encodeURIComponent(parent) + '#today'}>安排复习</a>
      </div>
      <button type="button" className="text-link" id="review-file" onClick={onDownload}>导出本轮原件</button>
      {!summary ? <p className="notice">旧快照结构不足以重新核对，已保留原件。可导出档案或返回原错题组。</p> : (
        <>
          <p className="review-summary">{summary}</p>
          <p className="hub-form-note">已交卷，以下为本轮保存的题目和答案。再次练习会另建记录。</p>
          {questions.map(({ q, id, answer, outcome }) => (
            <article key={id} className="hub-panel flow-space">
              <div className="review-head"><h2>第 {id} 题</h2><strong>{outcome}</strong></div>
              <p><RichText html={q.stemHtml} text={q.stem} /></p>
              {Array.isArray(q.options) ? (
                <ul>{q.options.map((option, i) => <li key={i}>{'ABCD'[i]} · <RichText html={q.optionsHtml?.[i]} text={option} /></li>)}</ul>
              ) : q.paragraphs && <ul>{Object.entries(q.paragraphs).map(([k, v]) => <li key={k}>{k} · {String(v)}</li>)}</ul>}
              <p>本轮作答 · {answer || '未答'}</p>
              <p>参考答案 · {Array.isArray(q.accepted) ? q.accepted.join(' / ') : q.answer}</p>
              <p><RichText html={q.analysisHtml} text={q.analysis} /></p>
            </article>
          ))}
        </>
      )}
    </div>
  )
}

export function ReviewOriginal({ onDownload }: { onDownload: () => void }) {
  return (
    <Fragment>
      <a className="back-link" href="#mistakes">← 错题库</a><h1>请核对旧档案格式</h1>
      <p>此记录暂时无法重新计分，已保留原卷和首次记录。</p>
      <button type="button" className="btn secondary" id="review-source" onClick={onDownload}>导出档案原件</button>
    </Fragment>
  )
}

export function ProgressMessage({ text }: { text: string }) {
  return <div className="loading" role="status">{text}</div>
}
