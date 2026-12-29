'use client'
import { researchActive, researchRequest } from '@/lib/research-session'
import { useMemo, useState, type ReactNode } from 'react'
import { passages } from '../../lib/humanities/statistics'
import type { AlignmentInput, ComparisonMode } from '../../lib/humanities/comparison'
import { graphLink, sourceLink } from './links'
type Choice = { text_id: string; revision: number; metadata: string }
type Version = { id: string; revision: number }
type Loaded = Version & { digest: string; title: string; parts: ReturnType<typeof passages> }
type Mapping = { left: string; right: string; note: string }
type SaveBody = Version & {
  action: 'comparisonSave'
  mode: ComparisonMode
  workTitle: string
  documents: Version[]
  alignments: AlignmentInput[]
  keywordMappings: Mapping[]
  note: string
}
type Span = { text: string; start: number; end: number }
type Excerpt = { id: string; text: string }
type Summary = Version & {
  digest: string
  title: string
  author?: string
  translator?: string
  source: string
  languageLabel: string
  totalWords: number
  paragraphCount: number
  keywords: { word: string }[]
  topWords: {
    word: string
    count: number
    perThousand: number
    positions: { passage: string; start: number }[]
  }[]
}
type Alignment = {
  source: Excerpt
  first: Excerpt | null
  second: Excerpt | null
  translationDiff: { leftRemoved: Span[]; rightAdded: Span[]; truncated: boolean } | null
}
type FindingGroup = {
  analysisId: string
  document: { title: string }
  items: {
    kind: 'theme' | 'imagery'
    name: string
    explanation: string
    evidence: { passage: string; quote: string }[]
  }[]
}
type ComparisonResult = {
  mode: ComparisonMode
  workTitle: string
  algorithm: string
  createdAt: string
  documents: Summary[]
  alignments: Alignment[]
  keywordMappings: (Mapping & { leftOccurrences: Span[]; rightOccurrences: Span[] })[]
  findings?: FindingGroup[]
  note: string
  method: Record<string, string>
  limitations: string[]
}
type Report = { id: string; kind: 'comparison'; created_at: string; result: ComparisonResult }
type Props = {
  id: string
  revision: number
  list: Choice[]
  record: Report | null
  busy: boolean
  act: (label: string, fn: () => Promise<void>) => void
  onRecord: (record: Report | null) => void | Promise<void>
}

// Read only the fields used by the viewer and local Markdown export. Older
// reports predate the optional confirmed findings section.
const object = (v: unknown): v is Record<string, unknown> =>
  v !== null && typeof v === 'object' && !Array.isArray(v)
const string = (v: unknown): v is string => typeof v === 'string'
const integer = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0
function list(v: unknown, valid: (value: unknown) => boolean): v is unknown[] {
  return Array.isArray(v) && v.every(valid)
}
function summary(v: unknown): v is Summary {
  return (
    object(v) &&
    string(v.id) &&
    !!v.id &&
    integer(v.revision) &&
    v.revision > 0 &&
    string(v.digest) &&
    !!v.digest &&
    string(v.title) &&
    (v.author === undefined || string(v.author)) &&
    (v.translator === undefined || string(v.translator)) &&
    string(v.source) &&
    string(v.languageLabel) &&
    integer(v.totalWords) &&
    integer(v.paragraphCount) &&
    list(v.keywords, (k) => object(k) && string(k.word)) &&
    list(
      v.topWords,
      (w) =>
        object(w) &&
        string(w.word) &&
        integer(w.count) &&
        typeof w.perThousand === 'number' &&
        Number.isFinite(w.perThousand) &&
        list(w.positions, (p) => object(p) && integer(p.start) && string(p.passage)),
    )
  )
}
function span(v: unknown): v is Span {
  return (
    object(v) &&
    string(v.text) &&
    integer(v.start) &&
    integer(v.end) &&
    v.end > v.start &&
    v.end - v.start === v.text.length
  )
}
function excerpt(v: unknown): v is Excerpt {
  return object(v) && string(v.id) && string(v.text)
}
function aligned(v: unknown, translations: boolean) {
  if (
    !object(v) ||
    !excerpt(v.source) ||
    !(v.first === null || excerpt(v.first)) ||
    !(v.second === null || (translations && excerpt(v.second)))
  )
    return false
  const { first, second, translationDiff: diff } = v
  if (diff === null) return true
  if (!first || !second || !object(diff) || typeof diff.truncated !== 'boolean') return false
  return (
    list(diff.leftRemoved, (s) => span(s) && first.text.slice(s.start, s.end) === s.text) &&
    list(diff.rightAdded, (s) => span(s) && second.text.slice(s.start, s.end) === s.text)
  )
}
function findings(v: unknown) {
  return (
    object(v) &&
    string(v.analysisId) &&
    object(v.document) &&
    string(v.document.title) &&
    list(
      v.items,
      (item) =>
        object(item) &&
        (item.kind === 'theme' || item.kind === 'imagery') &&
        string(item.name) &&
        string(item.explanation) &&
        list(item.evidence, (e) => object(e) && string(e.passage) && string(e.quote)),
    )
  )
}
function validReport(value: unknown, id: string, revision: number): value is Report {
  if (
    !object(value) ||
    value.kind !== 'comparison' ||
    !string(value.id) ||
    !value.id ||
    !string(value.created_at) ||
    !object(value.result)
  )
    return false
  const r = value.result
  const translations = r.mode === 'translation-versions'
  if (!translations && r.mode !== 'cross-language') return false
  if (
    !Array.isArray(r.documents) ||
    r.documents.length !== (translations ? 3 : 2) ||
    !r.documents.every(summary)
  )
    return false
  const source = r.documents[0]
  return (
    source.id === id &&
    source.revision === revision &&
    string(r.workTitle) &&
    string(r.createdAt) &&
    string(r.algorithm) &&
    string(r.note) &&
    object(r.method) &&
    Object.values(r.method).every(string) &&
    list(r.limitations, string) &&
    list(r.alignments, (row) => aligned(row, translations)) &&
    r.alignments.length > 0 &&
    list(
      r.keywordMappings,
      (m) =>
        object(m) &&
        string(m.left) &&
        string(m.right) &&
        string(m.note) &&
        list(m.leftOccurrences, span) &&
        list(m.rightOccurrences, span),
    ) &&
    (r.findings === undefined || list(r.findings, findings))
  )
}
function describe(item: Choice) {
  let data: unknown
  try {
    data = JSON.parse(item.metadata)
  } catch {
    data = null
  }
  return {
    ...item,
    title: object(data) && string(data.title) && data.title ? data.title : item.text_id,
    language: object(data) && string(data.language) && data.language ? data.language : 'und',
  }
}
async function request(query: string, payload?: SaveBody): Promise<unknown> {
  const response = await researchRequest(
    '/api/humanities' + query,
    payload
      ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }
      : { cache: 'no-store' },
  )
  let data: unknown
  try {
    data = await response.json()
  } catch {
    throw Error('比较服务返回了无法读取的内容，请稍后重试。')
  }
  if (!researchActive()) throw Error('账户已变更，请重新打开工作台。')
  if (!response.ok)
    throw Error(object(data) && string(data.error) && data.error ? data.error : '请求失败。')
  return data
}
async function readText(id: string, revision: number): Promise<Loaded> {
  const data = await request('?' + new URLSearchParams({ id, revision: String(revision) }))
  const doc = object(data) ? data.doc : null
  if (
    !object(doc) ||
    doc.text_id !== id ||
    doc.revision !== revision ||
    !string(doc.digest) ||
    !doc.digest ||
    !string(doc.body) ||
    !object(doc.metadata) ||
    !string(doc.metadata.title)
  )
    throw Error('无法核对比较文本与所选版本，请重新读取。')
  return { id, revision, title: doc.metadata.title, digest: doc.digest, parts: passages(doc.body) }
}
async function storeReport(payload: SaveBody, loaded: Loaded[]) {
  const response = await request('', payload)
  if (!object(response) || !string(response.run) || !response.run)
    throw Error('未收到有效报告编号，请先检查分析档案。')
  const report = await request('?run=' + encodeURIComponent(response.run))
  if (
    !validReport(report, payload.id, payload.revision) ||
    report.id !== response.run ||
    report.result.mode !== payload.mode ||
    report.result.documents.some((doc, index) => {
      const selected = loaded[index]
      return (
        !selected ||
        selected.id !== doc.id ||
        selected.revision !== doc.revision ||
        selected.digest !== doc.digest
      )
    })
  )
    throw Error('已保存的报告与比较版本不符，请在分析档案中核对。')
  return report
}

function highlight(text: string, spans: Span[], className: string) {
  const sorted = [...spans].sort((a, b) => a.start - b.start),
    out: ReactNode[] = []
  let at = 0
  for (const span of sorted) {
    if (span.start < at || span.end > text.length) continue
    out.push(
      text.slice(at, span.start),
      <mark className={className} key={span.start}>
        {text.slice(span.start, span.end)}
      </mark>,
    )
    at = span.end
  }
  out.push(text.slice(at))
  return out
}
function exportMarkdown(result: ComparisonResult) {
  const lines = [
    '# ' + result.workTitle,
    '',
    '> 和知 AI · 数字人文比较报告',
    '',
    '- 比较方式：' + (result.mode === 'cross-language' ? '跨语言比较' : '原文与双译本对照'),
    '- 生成时间：' + result.createdAt,
  ]
  for (const d of result.documents) {
    lines.push(
      '',
      '## ' + d.title,
      '- 作者：' + (d.author || '未填写'),
      '- 译者：' + (d.translator || '未填写'),
      '- 来源：' + d.source,
      '- 版本：' + d.revision,
      '- 语言：' + d.languageLabel,
      '- 有效词次：' + d.totalWords,
      '- 段落数：' + d.paragraphCount,
      '',
      '关键词：' + d.keywords.map((x) => x.word).join('、'),
    )
  }
  lines.push('', '## 关键词频率')
  for (const d of result.documents) {
    lines.push(
      '',
      '### ' + d.title,
      '| 词语 | 次数 | 每千词 | 原文位置 |',
      '|---|---:|---:|---|',
      ...d.topWords.map(
        (w) =>
          '| ' +
          w.word +
          ' | ' +
          w.count +
          ' | ' +
          w.perThousand +
          ' | ' +
          w.positions.map((p) => p.passage + '@' + (p.start + 1)).join('、') +
          ' |',
      ),
    )
  }
  lines.push('', '## 关键词对应')
  for (const m of result.keywordMappings) {
    lines.push(
      '- ' + m.left + ' ↔ ' + m.right + (m.note ? '：' + m.note : ''),
      '  - 左侧位置：' + m.leftOccurrences.map((p) => p.start + 1).join('、'),
      '  - 右侧位置：' + m.rightOccurrences.map((p) => p.start + 1).join('、'),
    )
  }
  lines.push('', '## 段落对照')
  for (const [i, row] of result.alignments.entries()) {
    lines.push(
      '',
      '### 对照 ' + (i + 1) + ' · ' + row.source.id,
      '**原文：** ' + row.source.text,
      row.first
        ? '**对照文本一（' + row.first.id + '）：** ' + row.first.text
        : '**对照文本一：** 未匹配',
      row.second ? '**对照文本二（' + row.second.id + '）：** ' + row.second.text : '',
    )
    if (row.translationDiff)
      lines.push(
        '**译本差异（删除 / 新增）：**',
        '- 删除：' + (row.translationDiff.leftRemoved.map((s) => s.text).join('') || '无'),
        '- 新增：' + (row.translationDiff.rightAdded.map((s) => s.text).join('') || '无'),
      )
  }
  lines.push('', '## 已确认的意象与主题')
  for (const group of result.findings ?? []) {
    lines.push('', '### ' + group.document.title)
    for (const item of group.items)
      lines.push(
        '- ' + (item.kind === 'theme' ? '主题' : '意象') + '：' + item.name + '——' + item.explanation,
        '  - 证据：' + item.evidence.map((e) => e.passage + '「' + e.quote + '」').join('；'),
      )
  }
  lines.push(
    '',
    '## 我的比较笔记',
    result.note || '（未填写）',
    '',
    '## 方法与限制',
    ...Object.values(result.method).map((x) => '- ' + x),
    ...result.limitations.map((x: string) => '- ' + x),
    '',
  )
  return lines.join('\n')
}
function download(report: Report) {
  if (!researchActive()) throw Error('账户已更改，请重新打开工作台。')
  const blob = new Blob([exportMarkdown(report.result)], { type: 'text/markdown;charset=utf-8' })
  const url = URL.createObjectURL(blob),
    a = document.createElement('a')
  a.href = url
  a.download = (report.result.workTitle || 'humanities-comparison').replace(/[\\/:*?"<>|]/g, '-') + '.md'
  try {
    a.click()
  } finally {
    URL.revokeObjectURL(url)
  }
}

type Selection = {
  mode: ComparisonMode
  firstId: string
  secondId: string
  loaded: Loaded[]
  alignments: AlignmentInput[]
}
function emptySelection(mode: ComparisonMode): Selection {
  return { mode, firstId: '', secondId: '', loaded: [], alignments: [] }
}
function useComparison({ id, revision, list, onRecord }: Props) {
  const [selection, setSelection] = useState(() => emptySelection('cross-language'))
  const { mode, firstId, secondId, loaded, alignments } = selection
  const [workTitle, setWorkTitle] = useState('')
  const [mappings, setMappings] = useState<Mapping[]>([{ left: '', right: '', note: '' }])
  const [note, setNote] = useState('')
  const choices = useMemo(() => list.map(describe), [list])
  function changeMode(value: string) {
    if (value !== 'translation-versions' && value !== 'cross-language') return
    setSelection(emptySelection(value))
    void onRecord(null)
  }
  function changeVersion(key: 'firstId' | 'secondId', value: string) {
    setSelection((previous) => {
      const next = { ...previous, [key]: value, loaded: [], alignments: [] }
      if (next.firstId === next.secondId) next.secondId = ''
      return next
    })
    void onRecord(null)
  }
  async function load() {
    const selected = mode === 'cross-language' ? [id, firstId] : [id, firstId, secondId]
    const docs: Loaded[] = []
    for (let index = 0; index < selected.length; index++) {
      const key = selected[index],
        choice = choices.find((c) => c.text_id === key)
      if (!choice) throw Error('请选择已经保存的文本。')
      const selectedRevision = index === 0 ? revision : choice.revision
      docs.push(await readText(key, selectedRevision))
    }
    const source = docs[0].parts,
      first = docs[1].parts,
      second = docs[2]?.parts ?? []
    const rows = source.slice(0, 60).map((p, index) => ({
      sourcePassage: p.id,
      firstPassage: first[index]?.id ?? null,
      ...(docs[2] ? { secondPassage: second[index]?.id ?? null } : {}),
    }))
    if (!rows.length) throw Error('原文没有可用段落。')
    setSelection({ ...selection, loaded: docs, alignments: rows })
    setWorkTitle(workTitle || docs[0].title)
    await onRecord(null)
  }
  function updateAlignment(index: number, key: 'firstPassage' | 'secondPassage', value: string) {
    setSelection((previous) => ({
      ...previous,
      alignments: previous.alignments.map((row, i) =>
        i === index ? { ...row, [key]: value || null } : row,
      ),
    }))
  }
  function updateMapping(index: number, key: keyof Mapping, value: string) {
    setMappings((rows) => rows.map((row, i) => (i === index ? { ...row, [key]: value } : row)))
  }
  const addMapping = () => {
    if (mappings.length < 12) setMappings((rows) => [...rows, { left: '', right: '', note: '' }])
  }
  const removeMapping = (index: number) => setMappings((rows) => rows.filter((_, i) => i !== index))
  const save = async () => {
    if (!loaded.length) throw Error('请先读取比较文本。')
    if (mappings.some((m) => (m.left.trim() && !m.right.trim()) || (!m.left.trim() && m.right.trim()))) {
      throw Error('关键词对应需要同时填写两侧词语，或将两侧都留空。')
    }
    const report = await storeReport(
      {
        action: 'comparisonSave',
        id,
        revision,
        mode,
        workTitle,
        documents: loaded.map((d) => ({ id: d.id, revision: d.revision })),
        alignments,
        keywordMappings: mappings.filter((m) => m.left.trim() && m.right.trim()),
        note,
      },
      loaded,
    )
    await onRecord(report)
  }
  return {
    choices,
    mode,
    firstId,
    secondId,
    workTitle,
    setWorkTitle,
    loaded,
    alignments,
    mappings,
    note,
    setNote,
    changeMode,
    changeVersion,
    load,
    save,
    updateAlignment,
    updateMapping,
    addMapping,
    removeMapping,
  }
}
type Model = ReturnType<typeof useComparison>
type EditorProps = Pick<Props, 'busy' | 'act'> & { model: Model }
function ComparisonSetup({ id, revision, model, busy, act }: EditorProps & Version) {
  const { choices, mode, firstId, secondId, workTitle, setWorkTitle, changeMode, changeVersion, load } =
    model
  const source = choices.find((c) => c.text_id === id)
  return (
    <fieldset disabled={busy}>
      <legend>建立比较</legend>
      <label>
        比较方式
        <select value={mode} onChange={(e) => changeMode(e.target.value)}>
          <option value="cross-language">两种语言的文本比较</option>
          <option value="translation-versions">原文 + 两个同语种译本</option>
        </select>
      </label>
      <label>
        作品或比较主题
        <input
          value={workTitle}
          onChange={(e) => setWorkTitle(e.target.value)}
          placeholder="例如：月光意象在不同译本中的表达"
        />
      </label>
      <p>
        当前原文：{source?.title || '未命名'} ·{source?.language || '语言待确认'} · v{revision}
      </p>
      <label>
        {mode === 'cross-language' ? '另一种语言的文本' : '第一份译本'}
        <select value={firstId} onChange={(e) => changeVersion('firstId', e.target.value)}>
          <option value="">请选择</option>
          {choices
            .filter((c) => c.text_id !== id)
            .map((c) => (
              <option key={c.text_id} value={c.text_id}>
                {c.title} · {c.language} · v{c.revision}
              </option>
            ))}
        </select>
      </label>
      {mode === 'translation-versions' && (
        <label>
          第二份译本
          <select value={secondId} onChange={(e) => changeVersion('secondId', e.target.value)}>
            <option value="">请选择</option>
            {choices
              .filter((c) => c.text_id !== id && c.text_id !== firstId)
              .map((c) => (
                <option key={c.text_id} value={c.text_id}>
                  {c.title} · {c.language} · v{c.revision}
                </option>
              ))}
          </select>
        </label>
      )}
      <button
        disabled={!firstId || (mode === 'translation-versions' && !secondId)}
        onClick={() => act('读取比较文本', load)}
      >
        读取文本并生成段落对应
      </button>
    </fieldset>
  )
}
function KeywordEditor({ model }: { model: Model }) {
  const { mode, mappings, addMapping, removeMapping, updateMapping } = model
  return (
    <>
      <h3>关键词对应（可选）</h3>
      <p>填写的词语必须真实出现在相应文本中。它们是你的比较判断，不是系统自动认定的同义词。</p>
      {mappings.map((m, index) => (
        <div className="dh-compare-map" key={index}>
          <label>
            {mode === 'cross-language' ? '原文词语' : '译本一用词'}
            <input value={m.left} onChange={(e) => updateMapping(index, 'left', e.target.value)} />
          </label>
          <label>
            {mode === 'cross-language' ? '另一语言表达' : '译本二用词'}
            <input value={m.right} onChange={(e) => updateMapping(index, 'right', e.target.value)} />
          </label>
          <label>
            我的说明
            <input value={m.note} onChange={(e) => updateMapping(index, 'note', e.target.value)} />
          </label>
          {mappings.length > 1 && <button onClick={() => removeMapping(index)}>移除</button>}
        </div>
      ))}
      <button onClick={addMapping} disabled={mappings.length >= 12}>
        增加一组对应词
      </button>
    </>
  )
}
function AlignmentEditor({ model, busy, act }: EditorProps) {
  const { mode, loaded, alignments, updateAlignment, save, note, setNote } = model
  const firstPassages = loaded[1].parts,
    secondPassages = loaded[2]?.parts ?? [],
    sourcePassages = loaded[0].parts
  return (
    <fieldset disabled={busy}>
      <legend>检查段落对应（最多 60 组）</legend>
      <p>系统按段落顺序给出初始建议。请核对后调整；留空表示该段没有对应内容。</p>
      {alignments.map((row, index) => (
        <article className="dh-compare-row" key={row.sourcePassage}>
          <h3>原文 {row.sourcePassage}</h3>
          <p>{sourcePassages.find((p) => p.id === row.sourcePassage)?.text}</p>
          <label>
            {mode === 'cross-language' ? '对照段落' : '译本一段落'}
            <select
              value={row.firstPassage ?? ''}
              onChange={(e) => updateAlignment(index, 'firstPassage', e.target.value)}
            >
              <option value="">不对应</option>
              {firstPassages.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.id} · {p.text.slice(0, 48)}
                </option>
              ))}
            </select>
          </label>
          {loaded[2] && (
            <label>
              译本二段落
              <select
                value={row.secondPassage ?? ''}
                onChange={(e) => updateAlignment(index, 'secondPassage', e.target.value)}
              >
                <option value="">不对应</option>
                {secondPassages.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.id} · {p.text.slice(0, 48)}
                  </option>
                ))}
              </select>
            </label>
          )}
        </article>
      ))}
      <KeywordEditor model={model} />
      <label>
        我的比较笔记
        <textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} />
      </label>
      <button onClick={() => act('生成比较报告', save)}>保存并生成报告</button>
    </fieldset>
  )
}

function ComparisonEvidence({ current }: { current: ComparisonResult }) {
  return (
    <>
      <h3>段落与译文差异</h3>
      {current.alignments.map((row, index) => (
        <article className="dh-compare-row" key={index}>
          <h4>
            对照 {index + 1} · {row.source.id}
          </h4>
          <p>
            <strong>原文：</strong>
            {row.source.text}{' '}
            <a href={sourceLink(current.documents[0].id, current.documents[0].revision, row.source.id)}>
              查看原段
            </a>
          </p>
          {row.first && (
            <p>
              <strong>{current.documents[1].title}：</strong>
              {row.first.text}{' '}
              <a href={sourceLink(current.documents[1].id, current.documents[1].revision, row.first.id)}>
                查看原段
              </a>
            </p>
          )}
          {row.second && (
            <p>
              <strong>{current.documents[2]?.title}：</strong>
              {row.second.text}{' '}
              <a href={sourceLink(current.documents[2].id, current.documents[2].revision, row.second.id)}>
                查看原段
              </a>
            </p>
          )}
          {row.translationDiff && row.first && row.second && (
            <div>
              <p>
                <strong>译本一删除或改写：</strong>
                {highlight(row.first.text, row.translationDiff.leftRemoved, 'dh-removed')}
              </p>
              <p>
                <strong>译本二新增或改写：</strong>
                {highlight(row.second.text, row.translationDiff.rightAdded, 'dh-added')}
              </p>
              {row.translationDiff.truncated && (
                <small>段落较长，差异算法仅处理前 180 个切分单元。</small>
              )}
            </div>
          )}
        </article>
      ))}
      <h3>已确认的意象与主题</h3>
      {current.findings?.length ? (
        current.findings.map((group) => (
          <article key={group.analysisId}>
            <h4>{group.document.title}</h4>
            {group.items.map((item, index) => (
              <p key={index}>
                <strong>
                  {item.kind === 'theme' ? '主题' : '意象'} · {item.name}
                </strong>
                ：{item.explanation}
                <small>{item.evidence.map((e) => e.passage + '「' + e.quote + '」').join('；')}</small>
              </p>
            ))}
          </article>
        ))
      ) : (
        <p>尚无已确认的意象或主题。可先在当前文本的「意象与主题」中保存个人分析，再重新生成报告。</p>
      )}
    </>
  )
}
function ComparisonReport({ report, busy, act }: { report: Report } & Pick<Props, 'busy' | 'act'>) {
  const current = report.result
  return (
    <section>
      <h2>{current.workTitle} · 比较报告</h2>
      <p>
        <a href={graphLink('dh_analysis', report.id)}>在私人图谱中查看并关联研究项目</a>
      </p>
      <p>
        生成时间：{current.createdAt} · 算法：{current.algorithm}
      </p>
      <h3>文本与词频</h3>
      {current.documents.map((d) => (
        <article key={d.id + ':' + d.revision}>
          <h4>
            {d.title} · {d.languageLabel} · v{d.revision}
          </h4>
          <p>
            {d.author && '作者：' + d.author + ' · '}
            {d.translator && '译者：' + d.translator + ' · '}
            {d.source} · {d.totalWords} 个有效词次 · {d.paragraphCount} 段
          </p>
          <p>关键词：{d.keywords.map((w) => w.word).join('、') || '暂无'}</p>
          <ol>
            {d.topWords.slice(0, 10).map((w) => (
              <li key={w.word}>
                {w.word}：{w.count} 次（每千词 {w.perThousand}）
                {w.positions.map((p) => (
                  <small key={p.start}>
                    {' '}
                    ·{' '}
                    <a href={sourceLink(d.id, d.revision, p.passage)}>
                      {p.passage}@{p.start + 1}
                    </a>
                  </small>
                ))}
              </li>
            ))}
          </ol>
        </article>
      ))}
      <h3>关键词对应</h3>
      {current.keywordMappings.length ? (
        current.keywordMappings.map((m, index) => (
          <p key={index}>
            <strong>
              {m.left} ↔ {m.right}
            </strong>{' '}
            · {m.note || '个人对应'}{' '}
            <a href={graphLink('dh_mapping', report.id, String(index))}>图谱对应节点</a>
            <small>
              （原文位置 {m.leftOccurrences.map((p) => p.start + 1).join('、')}； 对照位置{' '}
              {m.rightOccurrences.map((p) => p.start + 1).join('、')}）
            </small>
          </p>
        ))
      ) : (
        <p>尚未添加对应词。</p>
      )}
      <ComparisonEvidence current={current} />
      <h3>我的比较笔记</h3>
      <p>{current.note || '未填写'}</p>
      <details>
        <summary>计算方法与使用限制</summary>
        <ul>
          {Object.values(current.method).map((x, index) => (
            <li key={index}>{x}</li>
          ))}
          {current.limitations.map((x, index) => (
            <li key={'l' + index}>{x}</li>
          ))}
        </ul>
      </details>
      <button disabled={busy} onClick={() => act('导出报告', async () => download(report))}>
        导出 Markdown 报告
      </button>
    </section>
  )
}

export function ComparisonDesk(props: Props) {
  const model = useComparison(props)
  const { id, revision, busy, act, record } = props
  const valid = useMemo(() => validReport(record, id, revision), [record, id, revision])
  return (
    <section className="dh-compare">
      <h2>跨语言比较与译本对照</h2>
      <p>选择已保存的文本。系统计算各文本的词频、保留段落编号，并把需要判断的词语对应关系交给你确认。</p>
      <ComparisonSetup id={id} revision={revision} model={model} busy={busy} act={act} />
      {model.loaded.length > 0 && <AlignmentEditor model={model} busy={busy} act={act} />}
      {record &&
        (valid ? (
          <ComparisonReport report={record} busy={busy} act={act} />
        ) : (
          <p role="alert">比较报告不完整或与当前原文版本不符，请重新打开分析档案核对。</p>
        ))}
    </section>
  )
}
