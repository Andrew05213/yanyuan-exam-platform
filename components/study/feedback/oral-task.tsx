import { Lines, Paragraphs, Steps } from './shared'
import { GradePanel, type GradePanelProps } from './grading'
import { SoundPanel, type SoundActions } from './sound'

export type OralItem = {
  id: string
  type: string
  title: string
  prompt: string
  language: string
  level: string
  prepSeconds: number
  answerSeconds: number
  text?: string
  reference?: string
  guide?: string[]
  followups?: string[]
  terms?: (string | { term: string; meaning?: string })[]
  source?: { label?: string; url?: string; note?: string }
}

type Reference = Pick<OralItem, 'type' | 'reference' | 'guide' | 'followups' | 'terms'>
const translation = (item: Reference) => ['zh-en', 'en-zh'].includes(item.type)

export function OralReference({ item }: { item: Reference }) {
  return <div className="hub-reference-body">
    <h3>参考思路</h3><Steps values={item.guide} />
    {!!item.terms?.length && <>
      <h3>词汇 / 术语</h3>
      <ul>{item.terms.map((entry, i) => <li key={i}>
        {typeof entry === 'string' ? entry : [entry.term, entry.meaning].filter(Boolean).join(' · ')}
      </li>)}</ul>
    </>}
    <h3>{translation(item) ? '参考译文' : '参考回答 / 组织方法'}</h3>
    <div className="hub-reference-answer"><Paragraphs text={item.reference} /></div>
    <h3>追问</h3><Steps values={item.followups} />
  </div>
}

type Draft = {
  targetLanguageId?: string | null
  archiveId?: string | null
  literatureWorkId?: string | null
  audioId?: string | null
  answer: string
  answerNeedsReview?: boolean
  reflection: string
  nextStep: string
  meta?: { id: string; revision: number } | null
}
type TaskProps = {
  item: OralItem
  school: string
  schoolId: string
  language?: string
  taskType: string
  sourceUrl?: string
  draft: Draft
  guest: boolean
  run?: { packetId: string; total: number; index: number } | null
  total: number | null
  format: (seconds: number) => string
  timer: { remaining: number; hideSource: boolean }
  grade: GradePanelProps
  sound?: SoundActions
}

function OralTimer({ item, timer, format }: Pick<TaskProps, 'item' | 'timer' | 'format'>) {
  return <section className="oral-timer" aria-label="训练计时">
    <div className="oral-clock">
      <span id="hub-phase" role="status">准备阶段</span>
      <strong id="hub-task-clock" role="timer" aria-label="本阶段剩余时间">{format(timer.remaining)}</strong>
    </div>
    <p>准备 {format(item.prepSeconds)} · 作答 {format(item.answerSeconds)}</p>
    <div className="oral-tools">
      <button type="button" className="btn primary" data-hub="timer" id="hub-task-timer-button">开始准备</button>
      <button type="button" className="btn secondary" data-hub="answer-phase">直接作答</button>
      <button type="button" className="text-link" data-hub="finish-task">结束计时</button>
    </div>
    {translation(item) && <label className="hub-check">
      <input id="hub-hide-source" type="checkbox" defaultChecked={timer.hideSource} /> 作答时遮盖原文
    </label>}
  </section>
}

function OralSave({ total, guest, run }: Pick<TaskProps, 'total' | 'guest' | 'run'>) {
  return <section className="oral-save">
    <h2>本次记录</h2>
    <p id="hub-total" hidden={total === null}>{total !== null && <>历史录入分数 {total} / 100</>}</p>
    {guest ? <p>访客可计时、本页作答与导出。刷新前请导出，登录后可以保存到学习档案。</p>
      : <button type="button" className="btn primary" data-hub="save-attempt" id="hub-save-attempt">保存作答与复盘</button>}
    <span id="hub-save-status" role="status" className="hub-form-note" />
    <button type="button" className="btn secondary" data-hub="attempt-export">导出当前练习</button>
    <button type="button" className="btn secondary" data-hub="export-oral-original" hidden>导出本机原稿</button>
    <button type="button" className="btn secondary" data-hub="fork-oral" hidden>另存作答，保留云端版本</button>
    <a className="text-link" id="oral-saved-link" hidden>打开云端复盘</a>
    <button type="button" className="btn secondary" data-hub="again-oral" hidden>再练一次</button>
    {run && run.index + 1 < run.total && <a className="btn secondary hub-next"
      href={'#run/' + run.packetId + '/' + (run.index + 1)}>下一项任务 →</a>}
  </section>
}

function OralPrompt({ item, draft, sourceUrl }: Pick<TaskProps, 'item' | 'draft' | 'sourceUrl'>) {
  const work = draft.literatureWorkId
  return <article className="hub-task-prompt">
    <div className="oral-line"><h2>本题要求</h2><span>{item.language} · {item.level}</span></div>
    <div className="hub-instruction"><Lines text={item.prompt} /></div>
    {item.text && <>
      <div className="oral-line">
        <h3>阅读或口译材料</h3>
        <button type="button" className="text-link" data-hub="toggle-source" aria-controls="hub-source-panel"
          aria-expanded="true">显示或遮盖原文</button>
      </div>
      <div id="hub-source-panel" className={'hub-source-panel' + (item.language === 'English' ? ' english-copy' : '')}>
        <div className="hub-mask-note">原文已遮盖，先独立作答。</div>
        <div className="hub-source-content"><Paragraphs text={item.text} /></div>
      </div>
    </>}
    <div className="hub-source-note">
      {item.source?.label || '原创训练材料'}
      {sourceUrl?.startsWith('https://') && <> <a href={sourceUrl} target="_blank" rel="noopener noreferrer" className="text-link">原文 ↗</a></>}
      {item.source?.note && <><br />{item.source.note}</>}
    </div>
    {work && /^[A-Za-z0-9_-]{1,100}$/.test(work) && <div className="toolbar">
      <a className="text-link" href={'/literature?work=' + encodeURIComponent(work) + '#reader'}>回到作品</a>
      <a className="text-link" href="/reading-notes">读书笔记</a>
    </div>}
  </article>
}

function jump(id: string) {
  let target = document.getElementById(id)
  if (target?.matches(':disabled')) {
    target = document.querySelector<HTMLElement>('#oral-local-clip:not([hidden]) button:not(:disabled),#hub-record-stop:not(:disabled)') ?? target
  }
  target?.focus({ preventScroll: true })
  target?.scrollIntoView({ block: 'center', behavior: 'instant' })
}

export function OralTask({ item, school, schoolId, language, taskType, sourceUrl, draft, guest,
  run, total, format, timer, grade, sound }: TaskProps) {
  const group = draft.targetLanguageId ? '#oral/' + schoolId + '/' + draft.targetLanguageId : '#oral'
  const back = run ? '#packet/' + run.packetId : draft.archiveId ? '#saved' : group
  return <div className="oral-sheet">
    <header className="oral-heading">
      <div className="oral-line">
        <a className="back-link" href={back}>← {run ? '口试组合' : draft.archiveId ? '学习档案' : '口试题库'}</a>
        <span id="hub-draft-state" className="hub-cloud-state">{guest ? '访客练习 · 不上传' : draft.meta ? '已保存云端' : '尚未保存'}</span>
      </div>
      <p>{school}{language && ' · ' + language} · {taskType}{run && ' · ' + (run.index + 1) + ' / ' + run.total}</p>
      <h1>{item.title}</h1>
    </header>
    <div className="oral-desk">
      <div className="oral-body">
        <OralPrompt item={item} draft={draft} sourceUrl={sourceUrl} />
        <article className="hub-response">
          <div className="oral-line">
            <h2>作答与复盘</h2>
            {!guest && <button type="button" className="text-link" data-oral-go="hub-record-button"
              onClick={() => jump('hub-record-button')}>前往录音 ↓</button>}
            <button type="button" className="text-link" data-oral-go="oral-reflection"
              onClick={() => jump('oral-reflection')}>写复盘 ↓</button>
          </div>
          <section aria-labelledby="hub-oral-content-title">
            <h3 id="hub-oral-content-title">内容质量</h3>
            <label className="hub-field">作答转写或口头要点
              <textarea id="hub-answer" data-hub-field="answer" rows={6} maxLength={40000} defaultValue={draft.answer}
                placeholder="记录主要观点、例子和结论，或粘贴已核对的转写。" />
            </label>
            <div id="hub-oral-review" hidden={!draft.answerNeedsReview}>
              <p className="notice" role="status">录音已变化。请先核对作答文字，再确认用于本次批改。</p>
              <button className="btn secondary" type="button" data-hub="confirm-oral-answer">确认使用当前文字</button>
            </div>
            <GradePanel {...grade} />
          </section>
          <SoundPanel guest={guest} audioId={draft.audioId} actions={sound} />
          <details className="hub-reference">
            <summary>展开参考思路、参考回答与追问</summary>
            <OralReference item={item} />
          </details>
          <div className="hub-form-pair">
            <label className="hub-field">本次问题<textarea id="oral-reflection" data-hub-field="reflection"
              rows={4} maxLength={40000} placeholder="记录漏译、论证或表达上的问题" defaultValue={draft.reflection} /></label>
            <label className="hub-field">下次改进<textarea data-hub-field="nextStep"
              rows={4} maxLength={40000} placeholder="写下一条可执行的改进" defaultValue={draft.nextStep} /></label>
          </div>
        </article>
      </div>
      <div className="oral-rail">
        <OralTimer item={item} timer={timer} format={format} />
        <OralSave guest={guest} total={total} run={run} />
      </div>
    </div>
  </div>
}
