import { useState } from 'react'
import { Options, Paragraphs, Points, Steps, type Choice } from './shared'
import { EssayPhotosPanel } from './photos'
import { EssayReviews, FeedbackActions } from './writing-review'
import type { GradePanelProps } from './grading'
import type { Essay, Kind, WritingTopic } from './writing-types'

function Reference({ topic, guest = false }: { topic: WritingTopic; guest?: boolean }) {
  const q = topic.questions[0]
  const label = q.kind === 'writing'
    ? guest ? '展开写作提纲' : '展开原题提纲和分析'
    : guest ? '展开参考译文' : '展开参考译文和分析'
  return <details className="hub-reference">
    <summary>{label}</summary>
    {q.reference && <Paragraphs text={q.reference} />}
    {!!q.guide?.length && <Steps values={q.guide} />}
    {!!q.learningPoints?.length && <Points values={q.learningPoints} />}
    <Paragraphs text={q.analysis} />
  </details>
}

type GuestProps = {
  kind: Kind
  index: number
  materials: WritingTopic[]
  answer: string
  signin: string
  onChoice: (kind: Kind, index: number) => void
  onAnswer: (text: string) => void
  onDownload: (text: string) => void
}
export function GuestWriting({ kind, index, materials, answer, signin, onChoice, onAnswer, onDownload }: GuestProps) {
  const [text, setText] = useState(answer)
  const topic = materials[index]
  const question = topic?.questions[0]
  function change(next: Kind, position: number, id: string) {
    onChoice(next, position)
    document.getElementById(id)?.focus()
  }
  return <>
    <div className="page-heading"><h1>作文与翻译</h1><p>从公开题库选题、独立作答，再对照写作提纲或参考译文。</p></div>
    <div className="notice guest-banner">访客作答仅保留在当前网页，刷新或关闭后清空。可下载原稿；登录后可使用拍照录入、AI 批改和云端档案。</div>
    <section className="hub-panel hub-form">
      <div className="hub-form-pair">
        <label>练习类型<select id="guest-writing-kind" value={kind}
          onChange={(e) => change(e.target.value === 'translation' ? 'translation' : 'writing', 0, e.target.id)}>
          <option value="writing">英语作文</option><option value="translation">双向笔译</option>
        </select></label>
        <label>题目<select id="guest-writing-topic" value={index} onChange={(e) => change(kind, Number(e.target.value), e.target.id)}>
          {materials.map((item, i) => <option key={item.materialId} value={i}>
            {kind === 'writing' ? item.questions[0]?.prompt || item.title : item.title}
          </option>)}
        </select></label>
      </div>
      {question ? <>
        <article className="guest-writing-prompt">
          <h2>本题要求</h2><Paragraphs text={question.stem} />
          {question.text && <Paragraphs text={question.text} />}
          <p className="hub-source-note">来源：{topic.source}</p>
        </article>
        <label>我的作答<textarea id="guest-writing-answer" rows={10} maxLength={40000} placeholder="请在这里独立作答"
          defaultValue={answer} onInput={(event) => {
            setText(event.currentTarget.value)
            onAnswer(event.currentTarget.value)
          }} /></label>
        <div className="toolbar">
          <button className="btn secondary" type="button" id="guest-writing-download" disabled={!text.trim()}
            onClick={() => onDownload(text)}>下载作答</button>
          <a className="btn primary" target="_top" href={signin}>登录使用档案与批改 ↗</a>
        </div>
        <Reference topic={topic} guest />
      </> : <p>暂时没有可用题目。</p>}
    </section>
  </>
}

export function LoadingEssay() {
  return <div className="loading" role="status">正在读取原稿、照片与历次批改…</div>
}
export function UnreadableEssay({ onDownload }: { onDownload: () => void }) {
  return <section className="hub-panel">
    <h1>这份原稿需要核对</h1><p>暂时无法安全读取原稿、照片或批改结构。云端内容已保留。</p>
    <button type="button" className="btn secondary" id="download-unreadable-essay" onClick={onDownload}>导出原始档案</button>{' '}
    <a className="text-link" href="#writing">返回写作练习</a>
  </section>
}

function DraftTools() {
  return <div className="essay-checkpoint">
    <p id="essay-draft-status" role="status" />
    <div className="toolbar">
      <button type="button" className="text-link" data-flow="download-essay">导出当前原稿</button>
      <button type="button" className="text-link" data-flow="reset-essay-draft" hidden>放弃本机修改</button>
      <button type="button" className="text-link" data-flow="raw-essay" hidden>导出本机原件</button>
      <button type="button" className="btn secondary" data-flow="fork-essay" hidden>另存修改稿，保留原档案</button>
    </div>
    <details id="essay-diff" hidden>
      <summary>查看云端原稿，和下方本机版本对照</summary>
      <pre style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }} />
    </details>
  </div>
}

type EditorProps = {
  draft: Essay
  recorded: boolean
  title: string
  school?: string
  schools: Choice[]
  topics: { label: string; options: Choice[] }[]
  material?: WritingTopic
  count: string
  grade: GradePanelProps
  dateText: (stamp: string) => string
}

function DraftInformation({ draft, school, schools, recorded }: Pick<EditorProps, 'draft' | 'school' | 'schools' | 'recorded'>) {
  const locked = !!draft.firstReview
  return <details className="writing-details">
    <summary>题目与档案信息 · {school || '历史练习'} · {draft.kind === 'translation' ? '翻译' : '作文'}</summary>
    <div className="hub-form-pair">
      <label>学校<select id="essay-school" disabled={recorded} defaultValue={draft.schoolId}>
        {!school && <option value={draft.schoolId}>历史学校</option>}<Options values={schools} />
      </select></label>
      <label>训练类型<select id="essay-kind" disabled={locked} defaultValue={draft.kind}>
        <option value="writing">英语作文</option><option value="translation">翻译或其他主观题</option>
      </select></label>
    </div>
    <label>档案名称<input id="essay-title" maxLength={180} defaultValue={draft.title} placeholder="如 巴院观点作文 · 第一次原稿" /></label>
    <label>题目与任务要求<textarea id="essay-prompt" rows={5} readOnly={locked} defaultValue={draft.prompt}
      placeholder="粘贴完整题目。缺少题目时审题项只能暂评。" /></label>
    <label>字数要求<input id="essay-wordlimit" maxLength={100} defaultValue={draft.wordLimit} readOnly={locked} placeholder="如 200—250 词" /></label>
  </details>
}

function SelfReview({ draft }: Pick<EditorProps, 'draft'>) {
  const prior = draft.selfReview
  return <details className="writing-details writing-self" open={!!(prior?.notes || prior?.next)}>
    <summary>自己复盘</summary>
    <p>只记入这份原稿，不改变客观分、初评或复评。</p>
    <label>这次最想修正的一处<textarea id="essay-self-note" rows={3} maxLength={3000} defaultValue={prior?.notes}
      placeholder="例如，主张和论据之间漏了一步，或原文的限定词没有译出。" /></label>
    <label>下次要做什么<textarea id="essay-self-next" rows={2} maxLength={600} defaultValue={prior?.next}
      placeholder="写下一条可复查的行动" /></label>
  </details>
}

export function WritingEditor({ draft, recorded, title, school, schools, topics, material, count, grade, dateText }: EditorProps) {
  const locked = !!draft.firstReview
  const textLocked = locked && !(draft.firstReview?.total === null && !draft.textConfirmed)
  return <div className="writing-workspace">
    <header className="writing-header">
      <div className="writing-section">
        <h1>{title}</h1>
        <div className="toolbar">
          <button type="button" className="btn secondary" data-flow="new-essay">新建原稿</button>
          {recorded && <button type="button" className="text-link" data-flow="refresh-essay">刷新批改结果</button>}
          <button type="button" className="text-link" data-flow="my-essays">我的原稿 ↓</button>
        </div>
      </div>
      <DraftTools />
      <div id="essay-status" className="hub-form-note" role="status" />
      {!recorded && !draft.materialId && !draft.parentPacketId && <div className="writing-topics">
        <label>公开题库<select id="essay-topic" defaultValue="">
          <option value="">选择作文或双向翻译题</option>
          {topics.map((group) => <optgroup key={group.label} label={group.label}><Options values={group.options} /></optgroup>)}
        </select></label>
        <button type="button" className="btn secondary" data-flow="essay-topic-open">打开题目</button>
      </div>}
    </header>
    <div className="flow-essay-columns writing-editor">
      <div className="writing-source">
        {(material || draft.prompt) && <article className="writing-material">
          {material ? <div className="writing-section">
            <h2>本题要求</h2><a className="text-link" href={'#writing/' + material.materialId}>公开原题 ↗</a>
          </div> : <h2>题目与要求</h2>}
          <Paragraphs text={draft.prompt} />
          {material && <><p className="hub-source-note">{material.source}</p><Reference topic={material} /></>}
        </article>}
        <EssayPhotosPanel draft={draft} />
      </div>
      <article className="hub-form writing-answer">
        <div className="writing-section"><h2>我的原稿</h2><span id="essay-wordcount" aria-live="off">{count}</span></div>
        <DraftInformation draft={draft} recorded={recorded} school={school} schools={schools} />
        {locked && <div className="writing-section">
          <p>{textLocked ? '首次原稿已锁定' : '暂评原稿仍可校对，更正后保留原批改'}</p>
          <button type="button" className="text-link" data-flow="duplicate-essay">另存修改稿 →</button>
        </div>}
        <label><span className="writing-label">原稿文字</span>
          <textarea id="essay-original" maxLength={40000} rows={12} readOnly={textLocked} defaultValue={draft.originalText}
            placeholder="在这里作答，也可以先选择照片，识别后核对原文。" />
        </label>
        <label className="hub-check"><input id="essay-confirm" type="checkbox" defaultChecked={draft.textConfirmed}
          disabled={textLocked} />我已核对原文，保留原稿中的语法和拼写错误</label>
        <SelfReview draft={draft} />
        <button type="button" className="btn primary flow-wide" data-flow="save-essay" id="essay-save-button">保存原稿</button>
      </article>
    </div>
    <FeedbackActions grade={grade} />
    <EssayReviews draft={draft} dateText={dateText} />
    <section className="writing-files">
      <h2>我的原稿与批改档案</h2>
      <div className="writing-topics">
        <label>关键词<input id="essay-query" type="search" placeholder="题目、原句或词块" /></label>
        <button type="button" className="btn secondary" data-flow="search-essays">检索</button>
      </div>
      <div id="essay-records" />
      <button type="button" className="btn secondary" data-flow="more-essays" hidden>查看更多档案</button>
    </section>
  </div>
}

type FileRow = { id: string; title: string; school: string; subtype: Kind; date: string; revision: number }
export function WritingFiles({ rows, message }: { rows?: FileRow[]; message?: string }) {
  if (message) return <div className="hub-empty" role="status">{message}</div>
  return <div className="record-list">{rows?.map((row) => <article className="record-row" key={row.id}>
    <div className="record-detail">
      <h3><a href={'#essay/' + row.id}>{row.title}</a></h3>
      <p>{row.school} · {row.subtype === 'translation' ? '翻译' : '作文'} · {row.date} · 版本 {row.revision}</p>
    </div>
    <a className="btn secondary" href={'#essay/' + row.id}>打开 ↗</a>
  </article>)}</div>
}
