import { GradePanel, type GradePanelProps } from './grading'
import { Paragraphs, Points } from './shared'
import type { Essay, Review } from './writing-types'

export function FeedbackActions({ grade }: { grade: GradePanelProps }) {
  return <section className="writing-feedback no-print">
    <h2>批改与反馈</h2>
    <GradePanel {...grade} />
    <details className="writing-details essay-review-import">
      <summary>使用已有的对话批改</summary>
      <p>请先保存原稿。下方请求会包含原文与题目，复制或发送给其他人前请自行核对分享范围。</p>
      <div className="toolbar">
        <button type="button" className="btn secondary" data-flow="copy-essay-request">复制批改请求</button>
        <button type="button" className="btn secondary" data-flow="export-essay">导出原稿与请求</button>
        <button type="button" className="btn secondary" data-flow="show-essay-request">展开请求文本</button>
      </div>
      <textarea id="essay-request" className="flow-full-textarea" rows={9} aria-label="批改请求" readOnly hidden />
      <details className="writing-details">
        <summary>导入逐句批改 JSON</summary>
        <p>核对档案、原稿指纹和版本。批改需要覆盖每一句原文，按照六维百分制填写，后续复评保留首次批改。</p>
        <textarea id="essay-review-json" className="flow-full-textarea" rows={7} aria-label="批改 JSON"
          placeholder="粘贴完整 JSON 或从文件读取" />
        <div className="toolbar">
          <button type="button" className="btn primary" data-flow="import-essay-review">核对并归档批改</button>
          <button type="button" className="btn secondary" data-flow="review-json-file">选择 JSON 文件</button>
        </div>
        <input id="essay-review-file" type="file" accept="application/json,.json" hidden />
        <div id="essay-review-status" className="hub-form-note" role="status" />
      </details>
    </details>
  </section>
}

const headings: Record<string, string> = { index: '段落', role: '作用', chain: '论证链', gap: '缺口', fix: '补链建议' }
function EssayDetails({ review }: { review: Review }) {
  return <>
    <h3>最先改的三项</h3>
    <ol>{review.priorities.map((item, i) => (
      <li key={i}>{typeof item === 'string' ? item : JSON.stringify(item)}</li>
    ))}</ol>
    <h3>完整逐句精批</h3>
    <div className="flow-sentence-list">
      {review.sentences.map((sentence, i) => <article key={i}>
        <div className="hub-kicker">SENTENCE {i + 1}</div>
        <blockquote>{sentence.original}</blockquote>
        <dl>
          <dt>语言诊断</dt><dd>{sentence.languageIssue}</dd>
          <dt>逻辑诊断</dt><dd>{sentence.logicIssue}</dd>
          <dt>最小修改</dt><dd className="en">{sentence.minimalEdit}</dd>
          <dt>成熟表达</dt><dd className="en">{sentence.matureExpression}</dd>
        </dl>
      </article>)}
    </div>
    <h3>段落论证与衔接</h3>
    {review.paragraphs.map((paragraph, i) => <article key={i} className="flow-paragraph-note">
      {typeof paragraph === 'string' ? <Paragraphs text={paragraph} /> :
        Object.entries(paragraph).map(([key, value]) => (
          <p key={key}><b>{Object.hasOwn(headings, key) ? headings[key] : key}</b> {String(value ?? '')}</p>
        ))}
    </article>)}
    <h3>可迁移词块</h3>
    <div className="flow-config-table"><table>
      <thead><tr><th scope="col">原表达 / 推荐</th><th scope="col">意义与条件</th><th scope="col">例句</th></tr></thead>
      <tbody>{review.vocabulary.map((word, i) => <tr key={i}>
        <td>{word.original} → {word.recommended}</td>
        <td>{word.meaning}<br />{word.condition}</td>
        <td className="en">{word.example}</td>
      </tr>)}</tbody>
    </table></div>
    <h3>优化全文</h3>
    <div className="english-copy flow-optimized"><Paragraphs text={review.optimizedText} /></div>
    {!!review.nextSteps?.length && <><h3>下一篇目标</h3><Points values={review.nextSteps} /></>}
  </>
}

const scoreLabel = (value?: number | null) => value == null ? '暂评' : value + '/100'
type ReviewProps = { draft: Essay; dateText: (stamp: string) => string }
export function EssayReviews({ draft, dateText }: ReviewProps) {
  const review = draft.latestReview || draft.firstReview
  const history = draft.reviews ?? []
  return <div id="essay-reviews">
    {draft.transcriptionHistory?.map((entry, i) => <details className="hub-panel flow-space" key={i}>
      <summary>校对前原稿与暂评 {i + 1}</summary>
      <Paragraphs text={entry.originalText} />
      <p>{entry.firstReview?.summary}</p>
    </details>)}
    {!review ? <section className="hub-panel flow-space flow-warm"><h2>批改结果</h2><p>待 AI 批改</p></section> :
      <section className="hub-panel flow-space">
        <div className="section-top">
          <div>
            <span className="hub-kicker">原稿成绩 · 历次复评</span>
            <h2>首次 {scoreLabel(draft.firstReview?.total)} <span className="flow-score-latest">本次 {scoreLabel(review.total)}</span></h2>
            <p>{review.reviewer || '导入批改'} · {review.reviewedAt && dateText(review.reviewedAt)} · 共{history.length || 1}次</p>
          </div>
          <button type="button" className="btn secondary no-print" data-flow="export-essay-review">导出完整批改</button>
        </div>
        <p>{review.summary}</p>
        <div className="flow-config-table"><table>
          <thead><tr><th scope="col">评分维度</th><th scope="col">原稿得分</th><th scope="col">依据</th></tr></thead>
          <tbody>{review.dimensions.map((d, i) => <tr key={i}>
            <th scope="row">{d.name}</th><td>{d.score ?? '暂评'}/{d.max}</td><td>{d.reason}</td>
          </tr>)}</tbody>
        </table></div>
        <div className="toolbar no-print">
          <button className="btn secondary" type="button" data-flow="duplicate-essay">基于原稿继续修改</button>
          <button className="btn secondary" type="button" data-flow="essay-plan">将首项建议加入今日任务</button>
          <button className="btn secondary" type="button" data-flow="essay-ai-practice">按首项建议准备专项题</button>
          <a className="btn secondary" href="#saved">打开学习档案</a>
          <a className="btn secondary" href="#mistakes">查看错题库</a>
        </div>
        <EssayDetails review={review} />
        {history.length > 1 && <details className="flow-space">
          <summary>查看历次批改记录（首次保留）</summary>
          {history.map((prior, i) => <article key={i} className="flow-paragraph-note">
            <h4>第{i + 1}次 · {scoreLabel(prior.total)}</h4>
            <p>{prior.reviewer} · {prior.reviewedAt && dateText(prior.reviewedAt)}</p>
            <p>{prior.summary}</p>
          </article>)}
        </details>}
      </section>}
  </div>
}
