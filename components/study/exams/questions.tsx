import { useState, type ComponentType } from 'react'
import type { GradePanelProps } from '../feedback'
import { Paragraphs, RichText } from '../progress/content'
import { externalUrl, type Block, type Marking, type Question } from './types'

const sections: Record<string, string> = {
  'cn-mc': '语文单选', 'cn-multiple': '语文多选', 'cn-indefinite': '语文不定项', 'cn-subjective': '语文主观题',
  'math-multiple': '数学多选', 'math-indefinite': '数学不定项', 'cn-modern': '现代文阅读',
  'cn-classical': '文言文阅读', 'cn-poem': '古诗词鉴赏', 'cn-language': '语言文字运用', 'cn-literary': '文学文化常识',
  'cn-writing': '语文作文', 'math-mc': '数学单选', 'math-fill': '数学填空', 'math-solution': '数学解答与证明',
  modern: '现代文阅读', classical: '文言文阅读', poem: '古诗阅读', algebra: '代数与函数', geometry: '几何与向量',
  counting: '计数与概率', number: '数论与离散', reading: '阅读理解', mc: '语言知识', fill: '语法填空',
  cloze: '完形填空', ordering: '语篇排序', 'gap-seven': '七选五', literary: '英语文学与文化常识',
  correction: '改错', 'zh-en': '中翻英', 'en-zh': '英翻中', translation: '翻译', writing: '写作',
}

type GradePanel = ComponentType<GradePanelProps>
export type PaperState = Marking & {
  gradePanel?: GradePanel
  gradeById?: Record<string, GradePanelProps>
}
type QuestionProps = Marking & {
  question: Question
  section?: string
  gradePanel?: GradePanel
  gradeProps?: GradePanelProps
}

export function Options({ question: q, value, review, legacy, compact }: {
  question: Question; value: string; review: boolean; legacy?: boolean; compact?: boolean
}) {
  const multi = !legacy && (q.kind === 'multiple' || q.kind === 'indefinite')
  return (
    <>
      {multi && <p className="hub-form-note">{q.kind === 'multiple' ? '多选（至少两项正确）' : '不定项（可能一项或多项正确）'} · 全部选对得分，不计部分分</p>}
      <div className={'options' + (compact ? ' compact' : '')} role={multi ? 'group' : 'radiogroup'} aria-label={'第 ' + q.id + ' 题'}>
        {q.options?.map((option, i) => {
          const letter = 'ABCD'[i]
          const good = multi ? q.answer?.includes(letter) : q.answer === letter
          const selected = multi ? value.includes(letter) : value === letter
          const verdict = !review ? '' : good ? ' correct' : selected ? ' wrong' : ''
          return (
            <label key={letter} className={'option' + verdict}>
              <input type={multi ? 'checkbox' : 'radio'} name={(legacy ? 'hub-q-' : 'flow-q-') + q.id}
                data-flow-answer={!legacy && !multi ? q.id : undefined} data-flow-multi={multi ? q.id : undefined}
                data-hub-question={legacy ? q.id : undefined} disabled={!legacy && review}
                value={letter} defaultChecked={selected} />
              <span className="option-letter">{letter}</span>
              <span><RichText html={q.optionsHtml?.[i]} text={option} /></span>
            </label>
          )
        })}
      </div>
    </>
  )
}

function reference(q: Question, local: boolean) {
  switch (q.kind) {
    case 'mc':
    case 'multiple':
    case 'indefinite':
      return (q.answer || '') + ' · ' + (q.analysis || '')
    case 'fill':
    case 'order':
      return (q.accepted || []).join(' / ') + ' · ' + (q.analysis || '')
    default: {
      const category = local ? '参考解答' : q.kind === 'writing' ? '参考范文' : '参考译文'
      return [
        q.analysis,
        q.reference && category + '：\n' + q.reference,
        q.guide && '思路：\n' + q.guide.join('\n'),
      ].filter(Boolean).join('\n\n')
    }
  }
}

function ResponseField({ question: q, section, answers, review = false, manualScores, pending,
  wordCount, authenticated, gradePanel: Grade, gradeProps }: QuestionProps) {
  const value = answers?.[q.id] || ''
  if (q.kind === 'mc' || q.kind === 'multiple' || q.kind === 'indefinite')
    return <Options question={q} value={value} review={review} />
  if (q.kind === 'fill') return (
    <label className="flow-answer-label">第 {q.id} 题答案
      <input data-flow-answer={q.id} type="text" defaultValue={value} disabled={review} autoComplete="off"
        aria-label={'第 ' + q.id + ' 题填空答案'} />
    </label>
  )
  if (q.kind === 'order') return <>
    <div className="flow-order-paragraphs">
      {Object.entries(q.paragraphs ?? {}).map(([letter, text]) => <p key={letter}><b>{letter}</b>{text}</p>)}
    </div>
    <label className="flow-answer-label">{section === 'gap-seven' ? '依次填写五个选项' : '排序答案'}
      <input data-flow-answer={q.id} type="text" maxLength={30} defaultValue={value} disabled={review}
        placeholder="如CEADB" aria-label={'第 ' + q.id + ' 题排序答案'} />
    </label>
  </>
  if (localMark(q, section)) return <>
    <label className="hub-field">第 {q.id} 题作答
      <textarea rows={9} data-flow-answer={q.id} disabled={review} defaultValue={value} placeholder="写下完整答案或解题过程" />
    </label>
    <p className="hub-form-note">参照标准答案及采分点自行核对；本题暂不使用英语 AI 批改。</p>
    {review && <label className="flow-answer-label">自评得分（满分 {q.points}）
      <input data-flow-manual={q.id} type="number" min="0" max={q.points} step="0.5"
        disabled={pending} defaultValue={manualScores?.[q.id] ?? ''} />
    </label>}
  </>
  return <>
    {q.text && <div className="flow-translation-source"><Paragraphs text={q.text} /></div>}
    <label className="hub-field">第 {q.id} 题作答
      <textarea rows={q.kind === 'writing' ? 9 : 7} data-flow-answer={q.id} disabled={review}
        placeholder={authenticated ? '写下你的原稿；也可在作文与翻译中上传照片。' : '写下你的原稿。'}
        defaultValue={value} />
    </label>
    <div className="flow-answer-bottom no-print">
      <span data-flow-wordcount={q.id}>{wordCount?.(value) ?? 0} words</span>
      {authenticated && <button type="button" className="text-link" data-flow="to-essay" data-question-id={q.id}>移入主观题档案 →</button>}
    </div>
    {Grade && gradeProps && <Grade {...gradeProps} />}
  </>
}

function localMark(q: Question, section = '') {
  return /^(cn-|math-)/.test(section) && q.kind === 'writing'
}

export function MixedQuestion(props: QuestionProps) {
  const { question: q, review, result, section } = props
  const assessed = q.kind === 'writing' || q.kind === 'translation'
  const outcome = review && result?.details.find((item) => item.id === q.id)
  const retry = outcome && ['待订正', '未答'].includes(outcome.status)
  return (
    <article className={'question flow-mixed-question' + (review ? ' review' : '')}>
      <div className="question-head">
        <span className="question-num">{q.id}</span>
        <div className="question-stem en"><RichText html={q.stemHtml} text={q.stem} /></div>
        <span className="question-points">{q.points}分</span>
      </div>
      {typeof q.sourceId === 'string' && q.sourceId.startsWith('private-import:') && typeof q.source === 'string' &&
        <div className="hub-source-note" data-import-source="">出处：{q.source}</div>}
      <ResponseField {...props} />
      {review && (
        <details className="analysis hub-reference" open>
          <summary>{assessed ? '参考思路' : '参考答案与依据'} · {q.tag}</summary>
          <div className="hub-reference-answer"><Paragraphs text={reference(q, localMark(q, section))} /></div>
          {Array.isArray(q.evidence) && <div className="hub-source-note">
            <b>材料依据（生成时快照，待审核）</b>
            {q.evidence.map((item, i) => <p key={i}>{item.title} · {item.version} · 第{item.paragraph}段：{item.quote}</p>)}
          </div>}
          {q.difficulty && <div className="hub-source-note">难度：{q.difficulty.label} · {q.difficulty.status}<br />{q.difficulty.reason}</div>}
          {retry && <button type="button" className="btn secondary no-print" data-flow="retry-question" data-question-id={q.id}>重做本题</button>}
        </details>
      )}
    </article>
  )
}

export function MixedBlock({ block, index, gradeById, ...state }: PaperState & { block: Block; index: number }) {
  const kind = block.kind || ''
  const url = externalUrl(block.sourceUrl)
  return (
    <section className="flow-paper-section">
      <h2>{index}. {Object.hasOwn(sections, kind) ? sections[kind] : '训练'} <span>{block.title}</span></h2>
      {!block.text && (block.importId || kind === 'literary') && block.source &&
        <div className="hub-source-note">出处：{block.source}
          {url && <> <a href={url} target="_blank" rel="noopener noreferrer">原出处</a></>}
        </div>}
      {block.text && <article className="reading english-text">
        <div className="reading-source">
          {block.source}{url && <> <a href={url} target="_blank" rel="noopener noreferrer">原文 ↗</a></>}
        </div>
        {(block.paragraphs || block.text.split('\n\n')).map((paragraph, i) => <p key={i}><RichText html={paragraph} /></p>)}
      </article>}
      {block.questions.map((q) =>
        <MixedQuestion key={q.id} {...state} section={kind} question={q} gradeProps={gradeById?.[q.id]} />)}
    </section>
  )
}

type RetryProps = {
  question: Question
  text?: string
  evaluate: (answer: string) => boolean
  back: () => void
  next?: () => void
}

export function RetryQuestion({ question: q, text, evaluate, back, next }: RetryProps) {
  const [status, setStatus] = useState<'empty' | 'correct' | 'wrong' | ''>('')
  const choices = q.options?.length
  return (
    <form onInput={() => setStatus('')} onSubmit={(event) => {
      event.preventDefault()
      const data = new FormData(event.currentTarget)
      const answer = choices ? data.getAll('choice').join('') : String(data.get('answer') || '').trim()
      setStatus(!answer ? 'empty' : evaluate(answer) ? 'correct' : 'wrong')
    }}>
      <h2>重做第 {q.id} 题</h2>
      {text && <details><summary>查看材料</summary><Paragraphs text={text} /></details>}
      <div className="question-stem"><RichText html={q.stemHtml} text={q.stem} /></div>
      {Object.entries(q.paragraphs ?? {}).map(([key, paragraph]) => <p key={key}>{key}　{paragraph}</p>)}
      {choices ? q.options?.map((option, i) =>
        <label key={i} className="option">
          <input name="choice" type={q.kind === 'mc' ? 'radio' : 'checkbox'} value={'ABCD'[i]} />
          {'ABCD'[i]}　<RichText html={q.optionsHtml?.[i]} text={option} />
        </label>) :
        <label>答案<input name="answer" required autoComplete="off" /></label>}
      <p role="status">{status === 'empty' ? '请先作答。' : status === 'correct' ? '本次作答正确。' :
        status === 'wrong' ? '本次作答有误，可再试一次或返回原题查看解析。' : ''}</p>
      <button className="btn primary">核对本次作答</button>
      <button type="button" className="btn secondary" data-return="" onClick={back}>返回原题</button>
      {next && <button type="button" className="btn secondary" data-next-review=""
        hidden={status !== 'correct' && status !== 'wrong'} onClick={next}>下一道待订正题</button>}
    </form>
  )
}
