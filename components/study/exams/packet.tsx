import { type ComponentType } from 'react'
import type { OralItem } from '../feedback'
import { Paragraphs, RichText } from '../progress/content'
import { MixedBlock, Options, type PaperState } from './questions'
import { externalUrl, type Answers, type Block } from './types'

type PacketBase = {
  id: string
  schoolId: string
  schoolName: string
  title: string
  count: number
  createdAt: string
  note?: string
}
type Written = PacketBase & {
  schema: 1 | 2
  kind: 'written'
  subject: string
  minutes: number
  blocks: Block[]
}
type Oral = PacketBase & { schema: 1; kind: 'oral'; items: OralItem[] }
type PacketProps = PaperState & {
  packet: Written | Oral
  created: string
  time?: string
  saved: boolean
  saveError?: string
  attemptSaved?: boolean
  hasAttempt?: boolean
  dirty?: boolean
  busy?: boolean
  saveAttemptError?: string
  signin?: string
  score?: { score: number; correct: number; answered: number; total: number }
  types?: Record<string, string>
  oralReference?: ComponentType<{ item: OralItem }>
}

function PacketTools({ authenticated, signin }: Pick<PacketProps, 'authenticated' | 'signin'>) {
  return <>
    <div className="hub-packet-tools no-print">
      <button className="btn secondary" data-hub="packet-json">导出试卷与作答</button>
      <button className="btn secondary" data-hub="import-packet">导入试卷</button>
      <button className="btn secondary" data-hub="packet-markdown">导出题目与参考</button>
      <button className="btn secondary" data-hub="print">打印 / 存为 PDF</button>
      <a className="text-link" href="#saved">学习档案</a>
    </div>
    {!authenticated && <div className="notice">
      当前试卷未保存，请先导出再登录。
      <a className="btn primary" target="_top" href={signin}>登录并使用私人资料库 ↗</a>
    </div>}
  </>
}

function AttemptRetry({ saveAttemptError, packet }: PacketProps) {
  if (!saveAttemptError) return null
  return <div className="notice" role="status">
    {saveAttemptError}{' '}
    {packet.schema === 2 ?
      <button type="button" data-flow="submit-mixed" className="text-link">重试保存作答</button> :
      <button type="button" data-hub="written-submit" className="text-link">重试保存作答</button>}
  </div>
}

function Toolbar({ packet, review, time, busy, dirty, result, hasAttempt, saveAttemptError, authenticated, answers = {} }: PacketProps) {
  const submit = busy ? '正在交卷…' : saveAttemptError ? '重试保存作答' :
    hasAttempt ? (dirty ? '保存自评' : '查看本次成绩') : '交卷并查看解析'
  const answered = Object.values(answers).filter((answer) => String(answer).trim()).length
  return (
    <div className="hub-written-toolbar no-print">
      <div>
        <b id="hub-written-clock" role="timer">{time}</b>
        <button className="btn secondary" data-hub="written-timer" id="hub-written-timer-button">开始计时</button>
        <span id="hub-written-progress">已答 {answered}/{packet.count}</span>
      </div>
      {packet.schema === 1 ? <div>
        <button className="btn primary" data-hub="written-submit">核对答案</button>
        <button className="btn secondary" data-hub="written-answers">{review ? '隐藏参考' : '查看参考'}</button>
      </div> : <div>
        <button className="btn primary" data-flow="submit-mixed" disabled={busy}>{submit}</button>
        {result || hasAttempt ?
          <button className="btn secondary" data-flow="mixed-reference">{review ? '隐藏解析' : '查看解析'}</button> :
          <span className="hub-form-note">交卷前不显示答案</span>}
        {authenticated && result && hasAttempt && !dirty &&
          <button className="btn secondary" data-flow="archive-attempt-errors">归档本次错题</button>}
        {authenticated ? <button className="btn secondary" data-flow="packet-errors">只录入错题 →</button> :
          result && <a className="btn secondary" href="#mistakes">本次错题复习</a>}
      </div>}
    </div>
  )
}

export function Results({ packet, result, score, attemptSaved, dirty }: PacketProps) {
  if (packet.schema === 1) return score && (
    <div className="hub-result no-print">
      <strong>{score.score}<small> / 100</small></strong>
      <span>答对 {score.correct}/{score.total} · 未答 {score.total - score.answered} 题<br />
        {attemptSaved ? '本次作答已保存云端' : '本次核分尚未保存云端'}
      </span>
    </div>
  )
  if (!result) return null
  return (
    <div className="hub-result flow-mixed-result no-print">
      <strong>{result.objectiveScore}<small> / {result.objectiveMax} 客观分</small></strong>
      <span>
        {result.pendingSubjective ?
          '主观题 ' + result.subjectiveMax + '分，尚有 ' + result.pendingSubjective + '题待批改或自评；完整总分暂不计。' :
          '完整总分 ' + result.total + '/100'}<br />
        {attemptSaved && !dirty ? '本次作答已保存云端' : '本次作答未保存云端，可导出'}
      </span>
    </div>
  )
}

function LegacyBlock({ block, subject, answers = {}, review = false }: {
  block: Block; subject: string; answers?: Answers; review?: boolean
}) {
  const url = externalUrl(block.sourceUrl)
  return (
    <section className="flow-paper-section">
      {block.text && (
        <article className={'reading' + (subject === '英语' ? ' english-text' : '')}>
          <h3>{block.title}</h3>
          <div className="reading-source">
            {block.source}{url && <> <a href={url} target="_blank" rel="noopener noreferrer">出处 ↗</a></>}
          </div>
          {block.poem ? <p className="poem">{block.text}</p> : block.paragraphs?.length ?
            block.paragraphs.map((text, i) => <p key={i}><RichText html={text} /></p>) : <Paragraphs text={block.text} />}
          {block.note && <div className="reading-note">{block.note}</div>}
        </article>
      )}
      {block.questions.map((q) =>
        <article key={q.id} className={'question flow-mixed-question' + (review ? ' review' : '')}>
          <div className="question-head">
            <span className="question-num">{q.id}</span>
            <div className={'question-stem' + (subject === '英语' ? ' en' : '')}>
              <RichText html={q.stemHtml} text={q.stem} />
            </div>
            <span className="question-points">{q.points} 分</span>
          </div>
          <Options legacy question={q} value={answers[q.id] || ''} review={review}
            compact={subject === '数学' || block.type === 'grammar'} />
          {review && <details className="analysis hub-reference" open>
            <summary>正确答案 {q.answer} · {q.tag}</summary>
            <p><RichText html={q.analysisHtml} text={q.analysis} /></p>
          </details>}
        </article>)}
    </section>
  )
}

function OralSession({ packet, types, oralReference: Reference }: {
  packet: Oral; types?: PacketProps['types']; oralReference?: PacketProps['oralReference']
}) {
  return <div className="hub-session-list">
    {packet.items.map((item, i) => {
      const url = externalUrl(item.source?.url)
      return (
        <article className="hub-session-item" key={item.id + ':' + i}>
          <div className="hub-session-number">{String(i + 1).padStart(2, '0')}</div>
          <div>
            <div className="hub-card-meta"><span>{types?.[item.type]}</span><span>{item.level}</span></div>
            <h2>{item.title}</h2>
            <div className="hub-session-prompt"><Paragraphs text={item.prompt} /></div>
            <div className="hub-source-note">
              {item.source?.label || '原创训练材料'}
              {url && <> <a href={url} target="_blank" rel="noopener noreferrer" className="text-link">原文 ↗</a></>}
            </div>
            {item.text && <div className={'hub-packet-passage' + (item.language === 'English' ? ' english-copy' : '')}>
              <Paragraphs text={item.text} />
            </div>}
            {Reference && <details className="hub-reference">
              <summary>参考思路与追问</summary><Reference item={item} />
            </details>}
            <a className="btn primary no-print" href={'#run/' + packet.id + '/' + i}>计时练习这一项 ↗</a>
          </div>
        </article>
      )
    })}
  </div>
}

export function Packet(props: PacketProps) {
  const { packet: p, saved, saveError, created, oralReference, types } = props
  const mixed = p.schema === 2
  return <>
    <a className="back-link" href={'#school/' + p.schoolId}>{mixed ? '← 返回学校专区' : '← 学校专区'}</a>
    <header className="exam-header">
      <div>
        {!mixed && <span className="eyebrow">训练卷 · {p.kind === 'written' ? '笔试' : '口试'}</span>}
        <h1>{p.title}</h1>
        <div className="meta">{p.schoolName} · {p.count} {p.kind === 'oral' ? '项口试任务' :
          mixed ? '小题 · 满分100 · ' + p.minutes + '分钟' : '题 · 100 分 · ' + p.minutes + ' 分钟'} · {created}</div>
      </div>
      <span className={'hub-cloud-state ' + (saved ? 'saved' : 'unsaved')}>
        {mixed ? (saved ? '✓ 训练卷已保存云端' : '训练卷尚未保存') : (saved ? '已保存' : '未保存')}
      </span>
    </header>
    {saveError && <div className={mixed ? 'notice' : 'notice no-print'}>
      {saveError} <button className="text-link" data-hub="retry-packet-save">{mixed ? '重试保存训练卷' : '重试保存'}</button>
    </div>}
    <PacketTools {...props} />
    {mixed && <AttemptRetry {...props} />}
    <details className="help-note"><summary>试卷说明</summary><p>{p.note}</p></details>
    {p.kind === 'oral' ? <OralSession packet={p} types={types} oralReference={oralReference} /> : <>
      {mixed ? <div className="flow-section-summary">
        {p.blocks.map((block, i) => <span key={i}>
          {block.title} · {block.questions.length}题 / {block.questions.reduce((n, q) => n + q.points, 0)}分
        </span>)}
      </div> : <AttemptRetry {...props} />}
      <Toolbar {...props} />
      <div data-exam-result="" style={{ display: 'contents' }} />
      <section className="exam-mode-tools no-print" aria-label="答题视图" />
      <div className={(mixed ? '' : 'hub-generated-paper ') + 'flow-mixed-paper'}
        data-legacy-written={mixed ? undefined : ''}>
        {p.blocks.map((block, i) => mixed ?
          <MixedBlock key={i} {...props} block={block} index={i + 1} /> :
          <LegacyBlock key={i} block={block} subject={p.subject} answers={props.answers} review={props.review} />)}
      </div>
    </>}
    <div className="hub-print-footer">和知 AI · {mixed ? '学校专项训练' : '非官方训练材料'} · {p.schoolName} · {p.createdAt?.slice(0, 10)}</div>
  </>
}

export function LegacyBackup({ date, count }: { date: string; count: number }) {
  return <>
    <a className="back-link" href="#saved">← 返回云端档案</a>
    <div className="page-heading">
      <h1>旧版三科练习备份</h1>
      <p>{date} · {count} 次提交。此副本保留原有试卷与版本标识。</p>
    </div>
    <button className="btn primary" data-hub="download-legacy">下载原格式 JSON</button>
    <p className="hub-form-note">下载后可在“旧版本机练习”中导入合并，原有记录会保留。</p>
  </>
}
