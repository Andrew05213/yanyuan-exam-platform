import { Fragment } from 'react'
import type { Pointer, Hypothesis } from '../../../lib/research-projects/model'
import type { benchView } from '../../../lib/research-projects/view'

type View = Awaited<ReturnType<typeof benchView>>
type Position = View['positions'][string]
type Props = { project: { id: string; status: string; question?: string }; data: View; graph: string }
const labels = {
  reference: '学术文献', note: '私人笔记', text: '原文段落', analysis: '数字人文成果',
  entity: '文学知识实体', ai: 'AI 研究任务', report: '既有归档报告',
}
const sides = { support: '支持证据', counter: '反面证据', background: '背景材料' }

function evidenceStatus(p?: Position) {
  if (!p) return '请核对引文。'
  if (p.status === 'exact' && p.span) return '已定位 · UTF-16 [' + p.span.start + ', ' + p.span.end + ')'
  if (p.status === 'linked') return '已核对来源版本'
  if (p.status === 'missing') return '来源或原句已无法找到。旧引文保留，请查回原件。'
  if (p.status === 'candidate') return '内容已更新，新版有一处候选，请核对后手动重新登记。'
  if (p.status === 'ambiguous') return '有 ' + (p.count || '多') + ' 处可能匹配，须人工重新定位。'
  return '来源版本已变化，须人工核对。'
}
function Lines({ lines }: { lines: string[] }) {
  return <p>{lines.map((line, i) => <Fragment key={i}>{i > 0 && <br />}{line}</Fragment>)}</p>
}
function sourceInfo(data: View, pointer: Pointer) {
  return data.sources[JSON.stringify(pointer)]
}
function Source({ data, pointer, position }: { data: View; pointer: Pointer; position?: Position }) {
  const source = sourceInfo(data, pointer)
  if (!source) return <>来源已不可用</>
  return <><a data-evidence-open={position?.status === 'exact' ? '' : undefined}
    href={position?.href || source.href}>{source.title}</a> · {source.citation}</>
}
function Picker({ review = false }: { review?: boolean }) {
  return <fieldset data-source=""><legend>从已有资料选取来源</legend>
    <label>资料类型<select data-kind="">
      {Object.entries(labels).filter(([key]) => review || !['ai', 'entity'].includes(key))
        .map(([key, name]) => <option key={key} value={key}>{name}</option>)}
    </select></label>
    <label>标题或名称<input data-term="" maxLength={120} type="search" /></label>
    <button type="button" className="btn secondary" data-search="">查找资料</button>
    <label>来源<select data-source-id="" required><option value="">请先查找</option></select></label>
    <label data-passage-row="" hidden>原文段落编号<input data-passage="" placeholder="p1" maxLength={6} /></label>
    <button type="button" className="btn secondary" data-peek="">核对来源</button>
    <div data-source-preview="" aria-live="polite" />
  </fieldset>
}
function field(name: string, title: string, value: string, max: number, required = false) {
  return <label>{title}<textarea name={name} maxLength={max} rows={2} required={required} defaultValue={value} /></label>
}

function Review({ data, active }: { data: View; active: boolean }) {
  return <details><summary>文献综述（{data.bench.review.length}）</summary>
    <h4>项目关联资料</h4>
    <ul>{data.bench.materials?.map((pointer, i) => <li key={i}>
      <Source data={data} pointer={pointer} />{' '}
      {active && <button type="button" className="btn secondary" data-detach-source={i}>解除资料关联</button>}
    </li>)}</ul>
    <h4>文献综述</h4>
    <ul>{data.bench.review.map((item, index) => <li key={index}>
      <p><Source data={data} pointer={item.source} /></p>
      {sourceInfo(data, item.source)?.version !== item.version && <p className="ref-error">综述来源已变化，请重新核对。</p>}
      <Lines lines={[item.view, item.locator, item.relevance, item.evaluation].filter(Boolean)} />
      {active && <button type="button" className="btn secondary" data-remove-review={index}>移除综述记录</button>}
    </li>)}</ul>
    {active && <form data-bench="bench-review">
      <Picker review />
      {field('view', '主要观点或待核查建议', '', 1000, true)}
      {field('locator', '重要段落或引文位置', '', 240)}
      {field('relevance', '与研究问题的关系', '', 700)}
      {field('evaluation', '个人评价', '', 700)}
      <button className="btn primary">保存综述条目</button>
    </form>}
  </details>
}

function Claim({ data, active, claim: h }: { data: View; active: boolean; claim: Hypothesis }) {
  const verified = h.evidence.every(ev => data.positions[ev.id]?.href)
  return <article className="ref-item">
    <h4>{h.claim}</h4><p>{!verified ? '来源需重新核对' : h.confirmed ? '本人已确认' : '待复核'}</p>
    <ul>{h.evidence.map(ev => {
      const position = data.positions[ev.id]
      return <li key={ev.id}>
        <p><strong>{sides[ev.side] || '其他资料'}</strong> · <Source data={data} pointer={ev.source} position={position} />
          {ev.reading && position?.href && <> · <a data-ev-run=""
            href={'/humanities?run=' + encodeURIComponent(ev.reading.source.id) + '#pr-evidence'}>
            对读记录 · 引文 {ev.reading.index + 1}</a></>}
        </p>
        <p data-proof-status="" className={position?.href ? 'muted' : 'ref-error'}>{evidenceStatus(position)}</p>
        <Lines lines={[ev.locator, ev.quote && '「' + ev.quote + '」', ev.reason].filter(Boolean)} />
        {active && <button className="btn secondary" type="button" data-remove-evidence={ev.id}
          data-hypothesis={h.id}>移除此证据</button>}
      </li>
    })}</ul>
    {active ? <>
      <details><summary>登记支持、反面或背景材料</summary>
        <form data-bench="bench-evidence" data-hypothesis={h.id}>
          <Picker />
          <label>证据方向<select name="side">
            <option value="support">支持</option><option value="counter">反面</option><option value="background">背景</option>
          </select></label>
          {field('locator', '页码、章节或段落', '', 240)}
          {field('quote', '逐字引文（原文段落必填）', '', 1200)}
          <button type="button" className="btn secondary" data-check-quote="">核对引文位置</button>
          <div data-choices="" aria-live="polite" />
          {field('reason', '这条材料如何影响判断', '', 1000, true)}
          <button className="btn primary">登记证据</button>
        </form>
      </details>
      <form data-bench="bench-update-hypothesis" data-hypothesis={h.id}>
        {field('judgment', '修正判断', h.revision, 1400)}
        <label><input type="checkbox" name="confirmed" defaultChecked={h.confirmed && verified} /> 我确认此判断可以写入报告</label>
        <button className="btn primary">保存修正判断</button>
        <button type="button" className="btn secondary" data-drop-hypothesis={h.id}>删除初步判断</button>
      </form>
    </> : <p>{h.revision}</p>}
  </article>
}

export function Workbench({ data, graph, project }: Props) {
  const { bench, entities } = data
  const active = project.status === 'active'
  const counts = bench.hypotheses.flatMap(h => h.evidence)
  const archiveLink = (report: string, format: string) => '/api/research-projects?' +
    new URLSearchParams({ id: project.id, mode: 'bench-report', report, format })
  return <section className="hub-panel">
    <h2>独立研究工作台</h2>
    <p role="status" data-bench-status="" tabIndex={-1} />
    <nav className="toolbar" aria-label="研究工作台相关资料">
      <a href="#references">私人文献库</a><a href="/reading-notes">阅读笔记</a>
      <a href="/humanities">数字人文</a><a href={graph}>私人知识图谱</a>
    </nav>
    <div className="proof-summary"><div><strong>证据记录</strong>
      <p>此处的引文、判断和报告仅本人可见。背景材料不能单独支持判断。</p>
    </div><dl>{Object.entries(sides).map(([side, label]) => <div key={side}>
      <dt>{label}</dt><dd>{counts.filter(ev => ev.side === side).length}</dd>
    </div>)}</dl></div>
    <details open><summary>研究问题、计划与进度</summary>
      <p>{project.question || '请在项目信息中填写研究问题。'}</p>
      {active ? <form data-bench="bench-plan">
        {field('theme', '主题', bench.theme, 160)}
        {field('purpose', '研究目的', bench.purpose, 1600)}
        {field('plan', '研究计划', bench.plan, 2400)}
        {field('progress', '进度记录', bench.progress, 1200)}
        <button className="btn primary">保存研究计划</button>
      </form> : <Lines lines={[bench.theme, bench.purpose, bench.plan, bench.progress]} />}
      <ul>{entities.map(entity => <li key={entity.id}>
        <a href={'/literature?entity=' + encodeURIComponent(entity.id) + '#relations'}>{entity.title}</a>{' '}
        {active && <button type="button" className="btn secondary" data-detach-entity={entity.id}>解除关联</button>}
      </li>)}</ul>
    </details>
    <Review active={active} data={data} />
    <details><summary>AI 研究助手</summary>
      <p>用已有材料拆解问题、整理资料、总结文献、比较观点或辅助撰写报告。请求前可核对发送的材料，完成后由你审核。</p>
      {active && <>
        <label>AI 任务<select data-ai-mode="">
          <option value="questions">拆解问题</option><option value="literature">整理资料</option>
          <option value="summary">总结文献</option><option value="synthesis">比较观点</option>
          <option value="report">辅助撰写报告</option>
        </select></label>
        <button type="button" className="btn secondary" data-bench-ai="">用当前问题创建 AI 任务</button>
      </>}
      <p><a href="#deep-research">打开已有 AI 研究任务</a></p>
    </details>
    <details><summary>假设与证据（{bench.hypotheses.length}）</summary>
      {bench.hypotheses.map(h => <Claim key={h.id} data={data} active={active} claim={h} />)}
      {active && <form data-bench="bench-hypothesis">
        {field('claim', '初步判断', '', 1000, true)}<button className="btn primary">新增判断</button>
      </form>}
    </details>
    <details><summary>研究报告与归档（{bench.reports.length}）</summary>
      {active && <>
        <form data-bench="bench-draft">
          {field('background', '研究背景', bench.draft.background, 2400)}
          {field('method', '分析过程', bench.draft.method, 2400)}
          {field('limitations', '不足与局限', bench.draft.limitations, 1800)}
          {field('conclusion', '结论', bench.draft.conclusion, 2400)}
          <button className="btn primary">保存报告草稿</button>
        </form>
        <button type="button" className="btn secondary" data-archive="">从已确认判断生成并归档报告</button>
      </>}
      <ul>{bench.reports.map(r => <li key={r.id}>
        {r.at.slice(0, 10)} · {r.report.title} · {r.sources == null ? '旧版，无完整来源清单' : r.sources + ' 份来源'} · {' '}
        <button type="button" className="btn secondary" data-report={r.id}>查看报告</button>
        <button type="button" className="btn secondary" data-report-check={r.id}>复核来源</button>
        <span role="status" data-check-status="" />{' '}
        <a href={'/literature?' + new URLSearchParams({ trainKind: 'report', trainId: r.id, trainVersion: r.at }) +
          '#training-source'}>用报告做训练</a> · <a href={archiveLink(r.id, 'docx')}>DOCX</a> · {' '}
        <a href={archiveLink(r.id, 'markdown')}>Markdown</a> · {' '}
        <a target="_blank" rel="noopener" href={archiveLink(r.id, 'print')}>打印或保存 PDF</a>
      </li>)}</ul>
      <div data-report-body="" data-study-outlet="" tabIndex={-1} />
    </details>
  </section>
}

type Report = {
  report: { title: string; sections: { heading: string; paragraphs: string[] }[] }
  links?: { title: string; href: string }[]
}
export function ArchivedReport({ data }: { data: Report }) {
  return <>
    <h3>{data.report.title}</h3>
    {data.report.sections.map((section, index) => <section key={index}>
      <h4>{section.heading}</h4>
      {section.paragraphs.map((p, i) => <Lines key={i} lines={p.split('\n')} />)}
    </section>)}
    <ul>{data.links?.map((link, i) => <li key={i}><a href={link.href}>{link.title}</a></li>)}</ul>
  </>
}
