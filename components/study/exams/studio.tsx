import { useEffect, useRef, useState } from 'react'
import { externalUrl } from './types'

type School = {
  id: string
  name: string
  short: string
  subjects: string[]
  writtenNote?: string
  track: string
  region: string
  focus: string[]
  languageIds: string[]
  languagePolicy: { note: string; sourceUrl?: string }
  examStandardStatus: string
}
type Entry = { id: string; label: string }
type Section = Entry & { unit: string }
type Tier = Entry & { description: string }
type Selection = { section: string; tier: string; count: number }
type Config = {
  schoolId: string
  subject: string
  name: string
  minutes: number
  topics: string[]
  rows: Selection[]
  fullReadingSets: boolean
  excludeAttempted: boolean
  excludeGenerated: boolean
  excludeMaterials: boolean
}
type CatalogItem = {
  id: string
  title?: string
  section: string
  tier: string
  source?: string
  reason?: string
  classificationStatus?: string
  questions: { stem?: string }[]
}
type Inventory = { sections: Section[]; tiers: Tier[]; items: CatalogItem[] }
type Preview = { stocks: (number | null)[]; error: string; count: number }
type LanguageProps = { school: School; languages: Record<string, { label: string }>; language: string }
type StudioProps = LanguageProps & {
  schools: School[]
  config: Config
  standard: { code: string; label: string; description: string }
  topics: Record<string, string>
  sections: Section[]
  tiers: Tier[]
  notice: string
  sampleNeeds: string[]
  presetName?: string
  undoIndex?: number
  warning?: string
  reload: (button: HTMLButtonElement) => void
  authenticated: boolean
}
const numberLabel = (n: number) => String(n).padStart(2, '0')
const tierLabel = (tiers: Tier[], tier: string) =>
  tier === 'any' ? '混合已标级' : tiers.find((t) => t.id === tier)?.label || tier

function Language({ school, languages, language }: LanguageProps) {
  const url = externalUrl(school.languagePolicy.sourceUrl)
  return (
    <div className="school-language-filter">
      <label>目标语种
        <select key={school.id} data-school-language={school.id} defaultValue={language}>
          {school.languageIds.map((key) => <option key={key} value={key}>{languages[key].label}</option>)}
        </select>
      </label>
      <details className="language-policy">
        <summary>招生语种与训练范围</summary>
        <p>{school.languagePolicy.note}</p>
        <p>历史招生资料请按报考年份核对。{url && <a className="text-link" href={url} target="_blank" rel="noopener noreferrer">查看来源</a>}</p>
      </details>
    </div>
  )
}

function Row({ row, i, sections, tiers }: Pick<StudioProps, 'sections' | 'tiers'> & { row: Selection; i: number }) {
  return (
    <div className="tier-row" role="group" aria-label={'第 ' + (i + 1) + ' 行'} data-tier-row={i}>
      <span className="tier-index">{numberLabel(i + 1)}</span>
      <label>部分
        <select data-tier-field="section" defaultValue={row.section}>
          {sections.map((s) => <option key={s.id} value={s.id}>{s.label} · {s.unit}</option>)}
        </select>
      </label>
      <label>难度
        <select data-tier-field="tier" defaultValue={row.tier}>
          <option value="any">混合已标级</option>
          {tiers.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
        </select>
      </label>
      <label>数量<input data-tier-field="count" inputMode="numeric" type="number" min="0" max="100" defaultValue={row.count} required /></label>
      <div className="tier-stock"><b data-tier-stock={i}>—</b><small>可用</small></div>
      <button type="button" className="icon-button" data-tier-action="remove" data-index={i} aria-label={'删除第' + (i + 1) + '行'}>
        <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 6h12M8 6V4h4v2M6 6l1 10h6l1-10M9 9v4M11 9v4" /></svg>
      </button>
    </div>
  )
}

function Settings({ config, topics, presetName, authenticated }: StudioProps) {
  return (
    <>
      <details className="build-fold">
        <summary>材料、主题与去重</summary>
        {config.subject === '英语' && <>
          <fieldset className="build-topics">
            <legend>阅读与完形主题 · 留空表示不限</legend>
            {Object.entries(topics).map(([key, label]) =>
              <label key={key}><input name="tier-topic" type="checkbox" value={key} defaultChecked={config.topics.includes(key)} />{label}</label>)}
          </fieldset>
          <label className="build-check-reading">
            <input id="tier-full-reading" type="checkbox" defaultChecked={config.fullReadingSets} />阅读只选每篇 5 题的完整题组
          </label>
        </>}
        <div className="build-checks">
          <label><input id="tier-attempted" type="checkbox" disabled={!authenticated} defaultChecked={authenticated && config.excludeAttempted} />排除已练题目</label>
          <label><input id="tier-generated" type="checkbox" disabled={!authenticated} defaultChecked={authenticated && config.excludeGenerated} />排除已生成题目</label>
          <label><input id="tier-materials" type="checkbox" disabled={!authenticated} defaultChecked={authenticated && config.excludeMaterials} />排除已生成篇章</label>
        </div>
      </details>
      <details className="build-fold">
        <summary>试卷名称与保存预设</summary>
        <div className="build-presets">
          <label>训练卷名称<input id="tier-title" maxLength={120} defaultValue={config.name} /></label>
          <label>个人预设名称<input id="tier-preset-name" maxLength={80} placeholder="例如 周末阅读" defaultValue={presetName || ''} /></label>
          <button className="btn secondary" type="button" data-tier-action="save-preset" disabled={!authenticated}>
            {authenticated ? '保存预设' : '登录后保存预设'}
          </button>
        </div>
        <p>保存当前的题型、难度、数量和排除规则，之后可以重新抽取一份试卷。</p>
      </details>
    </>
  )
}

export function PresetOptions({ records }: { records: { id: string; title: string }[] }) {
  return <>
    <option value="default">默认专项训练</option>
    {records.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
  </>
}

export function Studio(props: StudioProps) {
  const { config, schools, school, standard, tiers, sections, undoIndex, warning, reload, authenticated } = props
  const rows = (active: boolean) => config.rows.map((row, i) =>
    (row.count > 0) === active ? <Row key={i} row={row} i={i} sections={sections} tiers={tiers} /> : null)
  return (
    <>
      <div className="page-heading page-heading--split build-title">
        <div><h1>组卷工作台</h1></div>
        <p><a href="#exam-imports">{authenticated ? '导入自己的试卷 ↗' : '私人试卷导入（需登录）'}</a></p>
      </div>
      <div className="flow-tabs build-choices">
        <button type="button" className="active" aria-pressed="true">笔试组卷</button>
        <button type="button" data-tier-action="oral">口试专项</button>
      </div>
      {warning && <div className="notice" role="status">{warning}
        <button type="button" className="btn secondary" onClick={(event) => reload(event.currentTarget)}>重新读取库存</button>
      </div>}
      <form id="tier-form" className="build-form">
        <section className="build-scope">
          <div className="build-controls">
            <label>训练学校<select id="tier-school" defaultValue={config.schoolId}>
              {schools.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select></label>
            <label>笔试科目<select id="tier-subject" defaultValue={config.subject}>
              {school.subjects.map((s) => <option key={s}>{s}</option>)}
            </select></label>
            <label>限时（分钟）<input id="tier-minutes" type="number" min="5" max="240" defaultValue={config.minutes} required /></label>
            <label>个人预设<select id="tier-preset" disabled={!authenticated} /></label>
          </div>
          <div className="build-evidence" data-standard={standard.code}>
            <span>{standard.label}</span>
            {standard.code === 'reported' ? <a href={'#exam-standard/' + school.id}>考试结构与缺口 ↗</a> :
              <a href={'#school/' + school.id}>学校资料 ↗</a>}
          </div>
          <details className="build-fold">
            <summary>笔试设置与口试方向</summary>
            <p>{standard.description} 目标语种只影响口试国别题，笔试内容由所选科目决定。</p>
            <Language {...props} />
          </details>
        </section>
        <section className="build-work">
          <div className="build-head">
            <h2>题型与难度</h2>
            {config.subject === '英语' && <button type="button" className="build-link" data-tier-action="english-practice">英语八题型综合练习 →</button>}
          </div>
          <p>按行设置档位和数量，填 0 可跳过。初筛数量尚未扣除个人记录与行间重复。</p>
          {undoIndex != null && <button type="button" className="build-link" data-tier-action="undo-row">
            第 {undoIndex + 1} 行已移除，点击撤销
          </button>}
          <div id="tier-rows">
            {rows(true)}
            {config.rows.some((row) => !row.count) && (
              <details className="build-fold build-extra" open={!config.rows.some((row) => row.count)}>
                <summary>其他题型 · 填写数量即可加入</summary>
                {rows(false)}
              </details>
            )}
          </div>
          <div className="build-head">
            <button type="button" className="build-link" data-tier-action="add">＋ 添加一行</button>
            <button type="button" className="build-link" data-tier-action="reset">恢复学校默认</button>
          </div>
          <Settings {...props} />
          <details className="build-fold">
            <summary>难度说明</summary>
            {tiers.map((tier) => <p key={tier.id}><b>{tier.label}</b>　{tier.description}</p>)}
            <p>{props.notice} “混合已标级”允许跨档抽题，指定档位只从该档抽取。</p>
          </details>
          <button className="btn primary build-mobile-submit" type="submit">核对题量与库存 →</button>
        </section>
        <aside className="build-check" aria-label="本次组卷">
          <h2>本次组卷</h2>
          <div id="build-outline" />
          <button className="btn primary" type="submit" id="tier-preview-button">核对题量与库存 →</button>
          <p id="tier-status" tabIndex={-1} role="status" />
        </aside>
        <section id="tier-preview" className="hub-panel build-preview" hidden />
        <details className="build-fold build-inventory">
          <summary>题库库存与分级依据</summary>
          <p>仅按学校和科目统计，未扣除重复内容、主题和学习记录。0 表示尚无该档材料。</p>
          <div id="build-matrix" />
          <button type="button" className="build-link" data-tier-action="catalog" aria-controls="tier-catalog" aria-expanded="false">展开题库与标注依据</button>
          <div id="tier-catalog" hidden />
          <details>
            <summary>补充题库的材料建议</summary>
            <p>请按科目、档位和题型整理有出处、具备授权的样卷，注明参考答案与分级依据。</p>
            <ul>{props.sampleNeeds.map((text) => <li key={text}>{text}</li>)}</ul>
          </details>
        </details>
      </form>
    </>
  )
}

type Outline = Pick<StudioProps, 'config' | 'sections'> & { stocks: (number | null)[]; confirmed?: Preview }
export function StudioOutline({ config, sections, stocks, confirmed }: Outline) {
  const rows = config.rows.map((row, i) => ({ ...row, i })).filter((row) => row.count > 0)
  const shortage = rows.find((row) => (stocks[row.i] ?? Infinity) < row.count)
  const filters = [config.excludeAttempted && '已练题', config.excludeGenerated && '已生成题', config.excludeMaterials && '已生成篇章'].filter(Boolean)
  return <>
    <strong className="build-score">{Number(config.minutes)} <small>分钟</small>　100 <small>分</small></strong>
    <ul>{rows.map((row) => {
      const part = sections.find((s) => s.id === row.section)
      return <li key={row.i}><span>{part?.label}</span><b>{row.count} {part?.unit}</b></li>
    })}</ul>
    {!rows.length ? <p>请添加至少一项训练。</p> : confirmed && !confirmed.error ?
      <p>已核对，共 <strong>{confirmed.count} 小题</strong>。</p> : <p>核对后显示实际小题数。成组材料不拆分。</p>}
    {shortage && <button type="button" className="build-link" data-tier-action="focus" data-index={shortage.i}>
      第 {shortage.i + 1} 行库存不足 · 去调整 →
    </button>}
    <p className="build-filter-note">{filters.length ? '排除' + filters.join('、') : '未按个人记录排除题目'}</p>
  </>
}

type Check = Pick<StudioProps, 'config' | 'sections' | 'school' | 'tiers'> & { result: Preview }
export function StudioPreview({ config, sections, school, tiers, result }: Check) {
  const shortage = config.rows.findIndex((row, i) => (result.stocks[i] ?? Infinity) < row.count)
  return <>
    <div className="build-head">
      <h2>{school.short} · {config.subject} · {config.minutes} 分钟</h2>
      <strong>{result.error ? (shortage < 0 ? '需要调整' : '库存不足') : result.count + ' 小题 / 100 分'}</strong>
    </div>
    <p>可用数量已扣除排除条件及其他行优先分配的材料。</p>
    <table>
      <thead><tr><th scope="col">题型与档位</th><th scope="col">需要</th><th scope="col">可用</th></tr></thead>
      <tbody>{config.rows.map((row, i) => {
        if (!row.count) return null
        const part = sections.find((s) => s.id === row.section)
        return (
          <tr key={i} className={shortage === i ? 'tier-shortage' : ''}>
            <th scope="row">第 {i + 1} 行 · {part?.label}<small>{tierLabel(tiers, row.tier)}</small></th>
            <td>{row.count} {part?.unit}</td><td>{result.stocks[i] ?? '未核对'}{shortage === i ? '（不足）' : ''}</td>
          </tr>
        )
      })}</tbody>
    </table>
    {result.error ? <>
      <div className="notice">{result.error}</div>
      <button type="button" className="btn secondary" data-tier-action="focus"
        data-index={shortage < 0 ? config.rows.findIndex((row) => row.count) : shortage}>去调整数量 ↑</button>
    </> : <>
      <p>各档位随卷保存，打开解析可查看每题的分级依据。</p>
      <button className="btn primary" type="button" data-tier-action="generate">按核对结果生成试卷 ↗</button>
    </>}
  </>
}

export function InventoryMatrix({ items, tiers, sections }: Inventory) {
  const totals = new Map<string, number>()
  for (const item of items) {
    const key = item.section + '/' + item.tier
    totals.set(key, (totals.get(key) || 0) + 1)
  }
  return (
    <div className="flow-config-table" tabIndex={0} role="region" aria-label="各档位库存（可横向滚动）">
      <table>
        <thead><tr><th scope="col">题型与单位</th>{tiers.map((t) => <th key={t.id} scope="col">{t.label}</th>)}</tr></thead>
        <tbody>{sections.map((section) => (
          <tr key={section.id}>
            <th scope="row">{section.label}（{section.unit}）</th>
            {tiers.map((t) => <td key={t.id}>{totals.get(section.id + '/' + t.id) || 0}</td>)}
          </tr>
        ))}</tbody>
      </table>
    </div>
  )
}

const normalized = (s: string) => s.normalize('NFKC').toLocaleLowerCase().trim()
export function Catalog({ items, tiers, sections }: Inventory) {
  const [query, setQuery] = useState('')
  const [limit, setLimit] = useState(30)
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => { input.current?.focus() }, [])
  const labels = new Map(sections.map((s) => [s.id, s.label]))
  const needle = normalized(query)
  const found = items.filter((item) => !needle || normalized([
    labels.get(item.section), tierLabel(tiers, item.tier), item.id, item.title, item.source,
    ...item.questions.map((q) => q.stem),
  ].join(' ')).includes(needle))
  return (
    <>
      <label>筛选材料<input ref={input} type="search" autoComplete="off" placeholder="题型、档位、编号、来源或题干"
        defaultValue="" onInput={(event) => { setQuery(event.currentTarget.value); setLimit(30) }}
        onKeyDown={(event) => { if (event.key === 'Enter') event.preventDefault() }} /></label>
      <p role="status">{found.length ? '显示 ' + Math.min(limit, found.length) + ' / ' + found.length + ' 组' : '没有符合条件的材料。'}</p>
      <div>{found.slice(0, limit).map((item) =>
        <details key={item.id} className="tier-catalog-item">
          <summary>{labels.get(item.section)} · {tierLabel(tiers, item.tier)} · {item.title} <small>{item.questions.length} 题 / {item.classificationStatus || '待核对'}</small></summary>
          <p>{item.reason || '未提供分级依据'}</p><p>{item.source || '未标来源'}</p>
          <p>{item.id} · {item.questions[0]?.stem}</p>
        </details>)}</div>
      <button className="build-link" type="button" hidden={limit >= found.length} onClick={() => setLimit((n) => n + 30)}>再看 30 组</button>
    </>
  )
}

type BaseProps = LanguageProps & {
  schools: Entry[]
  oralOnly: boolean
  mode: 'oral' | 'written'
  subject: string
  scope: string
  level: string
  types: Entry[]
  type: string
  recipe: string
  available: number
  count: number
  pool: number
  authenticated: boolean
}

function Levels({ level, disabled }: { level: string; disabled?: boolean }) {
  return <label>训练层级
    <select name="level" defaultValue={level} disabled={disabled}>
      <option value="all">全部层级</option>
      {['基础', '进阶', '挑战'].map((value) => <option key={value}>{value}</option>)}
    </select>
  </label>
}

function OralFields({ types, type, recipe, available, count, level }: BaseProps) {
  const session = type === 'session'
  const choices = session ? [1, 3, 5] : [1, 2, 3, 5].filter((n) => n <= available)
  return <>
    <label>口试类型
      <select id="hub-type" name="type" defaultValue={type}>
        <option value="session">按该校配置组合一场</option>
        {types.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
      </select>
    </label>
    <div className="hub-form-pair">
      <Levels level={level} />
      <label>专项抽题数
        <select id="hub-count" name="count" key={type + ':' + available} disabled={session || !choices.length}
          defaultValue={choices.includes(count) ? count : choices.at(-1)}>
          {choices.map((n) => <option key={n} value={n}>{n} 项</option>)}
        </select>
      </label>
    </div>
    <p id="hub-pool-info" className="hub-form-note">
      {session ? recipe + '；各抽一项。' : '当前目标语种、题型与层级可用 ' + available + ' 项；国别题为本站原创训练，不代表正式校测要求。'}
    </p>
  </>
}

function WrittenFields({ subject, school, level, scope }: BaseProps) {
  const chinese = subject === '语文'
  const counts = chinese ? [25] : subject !== '英语' ? [5, 10, 15, 20] :
    scope === 'cloze' ? [15] : scope === 'reading' ? [5, 10, 15] : scope === 'mixed' ? [10, 15, 20] : [5, 10, 15, 20]
  return <>
    <label>笔试科目<select name="subject" id="hub-subject" defaultValue={subject}>
      {school.subjects.map((item) => <option key={item}>{item}</option>)}
    </select></label>
    <div id="hub-written-options" key={subject}>
      {subject === '英语' && <label>题型范围<select name="scope" id="hub-scope" defaultValue={scope}>
        <option value="mixed">综合：语言知识 + 完整阅读</option>
        <option value="grammar">语言知识：词汇与语法</option>
        <option value="reading">阅读理解：整篇抽取</option>
        <option value="cloze">完形填空：完整一篇</option>
      </select></label>}
      <div className="hub-form-pair">
        <Levels level={level} disabled={chinese} />
        <label>题量<select name="count" id="hub-written-count" key={scope} defaultValue={counts.at(-1)}>
          {counts.map((n) => <option key={n} value={n}>{n} 题</option>)}
        </select></label>
      </div>
      <label>限时（分钟）<input name="minutes" type="number" defaultValue={chinese ? 60 : 30} min="1" max="240" required /></label>
      <p className="hub-form-note">
        {school.writtenNote}<br />
        {chinese ? '当前语文为文学素养提升版作家选文整卷，保留一篇中国、一篇外国现代文及全部配套题；本次不会生成新文章。' :
          '本版专项卷统一折合100分，题量与限时属于训练设置。层级为命题标记，未经过实测等值。'}
      </p>
    </div>
  </>
}

export function BaseStudio(props: BaseProps) {
  const { schools, school, mode, language, oralOnly, authenticated } = props
  return <>
    <div className="page-heading page-heading--split">
      <div><h1>组卷工作台</h1><p>设定学校、方式与题量，生成后可直接作答。</p></div>
      <a className="btn secondary" href="#saved">学习档案</a>
    </div>
    {oralOnly && <div className="flow-tabs">
      <button type="button" data-tier-action="written">← 分部分笔试组卷</button>
      <button className="active" type="button" aria-pressed="true">口试组合 / 专项</button>
    </div>}
    <div className="studio-layout">
      <form id="hub-studio" className="hub-panel hub-form studio-form">
        <div className="form-block">
          <div className="form-block-head"><span className="form-step">01</span><h2>学校与方式</h2></div>
          <div className="hub-form-pair">
            <label>目标学校<select name="school" id="hub-school" defaultValue={school.id}>
              {schools.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
            </select></label>
            <label>训练方式<select name="mode" id="hub-mode" defaultValue={mode}>
              <option value="oral">口试组合 / 专项</option>
              {!oralOnly && <option value="written">笔试专项模拟卷</option>}
            </select></label>
          </div>
          <div id="school-studio-language">
            <Language {...props} />
            {school.examStandardStatus === 'pending' && <p className="notice">考试标准待补充；当前开放通用练习，题型、题量与限时不代表正式校测。</p>}
          </div>
          <div id="hub-dynamic-fields" key={school.id + ':' + language + ':' + mode}>
            {mode === 'oral' ? <OralFields {...props} /> : <WrittenFields {...props} />}
          </div>
        </div>
        <div className="form-block">
          <div className="form-block-head"><span className="form-step">02</span><h2>训练卷名称</h2></div>
          <label>名称 <span className="hub-muted">可选</span><input name="title" maxLength={120} placeholder="留空则按学校与训练类型命名" /></label>
        </div>
        <div className="hub-form-footer">
          <button type="submit" className="btn primary" id="hub-generate">生成训练卷</button>
          <span id="hub-studio-status" role="status" />
        </div>
      </form>
      <aside className="studio-aside">
        <div id="studio-outline" className="hub-panel outline-panel">
          <span className="eyebrow">当前学校</span>
          <h2>{school.name}</h2><p className="outline-track">{school.track} · {school.region}</p>
          <div className="hub-tags">{school.focus.map((topic) => <span key={topic}>{topic}</span>)}</div>
          <dl className="outline-list">
            <div><dt>笔试科目</dt><dd>{school.subjects.join(' / ')}</dd></div>
            <div><dt>口试任务</dt><dd>{props.pool} 项</dd></div>
          </dl>
          <a className="text-link" href={'#school/' + school.id}>查看学校专区</a>
        </div>
        <div className="aside-note">
          <span className="aside-note-rule" aria-hidden="true" />
          <p>{authenticated ? '生成卷保存在学习档案中，可继续作答、导出或打印。' : '游客可生成口试组合并逐题计时；需要留存时可导出。'}</p>
        </div>
      </aside>
    </div>
  </>
}
