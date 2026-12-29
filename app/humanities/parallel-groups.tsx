'use client'
import { useMemo, useRef, useState } from 'react'
import { passages } from '../../lib/humanities/statistics'
import {
  locateQuote,
  type ReadingText,
  type QuoteInput,
  type ReadingGroup,
  type ReadingRole,
  type Decision,
  type Protocol,
  type Choice,
} from '../../lib/humanities/parallel'
import { roles, decisions, versionLabel, resourceLink } from './parallel-client'
import { sourceLink } from './links'

type Props = { docs: ReadingText[]; p: Protocol; update: (fields: Partial<Protocol>) => void }
type Quoting = {
  doc: ReadingText
  side: number
  id: string
  from: number
  body: string
  add: (q: QuoteInput) => void
}
function QuotePanel({ doc, side, id, body, from, add }: Quoting) {
  const [value, fill] = useState('')
  const [start, select] = useState<number>()
  const [role, assign] = useState<ReadingRole>('background')
  const [comment, note] = useState(''),
    [error, show] = useState('')
  const para = useRef<HTMLParagraphElement>(null),
    opened = useRef<HTMLDetailsElement>(null)
  const hits = useMemo(
    () =>
      value.trim() && value.length <= 1200 && !/[\ud800-\udfff]/u.test(value)
        ? locateQuote({ ...doc, body }, value)
        : null,
    [doc, body, value],
  )
  function selected() {
    const s = window.getSelection()
    if (!s || s.rangeCount !== 1 || s.isCollapsed) return
    const r = s.getRangeAt(0)
    if (r.startContainer !== para.current?.firstChild || r.endContainer !== r.startContainer) return
    const str = r.toString()
    if (!str.trim() || str.length > 1200) return
    fill(str)
    select(r.startOffset)
    show('')
    if (opened.current) opened.current.open = true
  }
  const valid =
    start !== undefined &&
    value.trim() &&
    value.length <= 1200 &&
    body.slice(start, start + value.length) === value
  function commit() {
    if (!valid || start === undefined || !comment.trim()) {
      show('请选择引文的确切位置，写明用途。')
      return
    }
    add({ side, passage: id, start: from + start, quote: value, role, comment })
    note('')
    fill('')
    select(undefined)
    show('')
    if (opened.current) opened.current.open = false
  }
  return (
    <>
      <p
        className="pr-body"
        lang={doc.metadata.language}
        ref={para}
        tabIndex={0}
        onPointerUp={selected}
        onKeyUp={selected}
      >
        {body}
      </p>
      <details ref={opened} data-quote-panel={side + '-' + id}>
        <summary>摘录 {id} 作为证据</summary>
        <label>
          原文片段
          <input
            data-quote-text
            maxLength={1200}
            value={value}
            onChange={(e) => {
              const v = e.currentTarget.value
              fill(v)
              show('')
              const pos = body.indexOf(v)
              select(v.trim() && pos !== -1 && body.lastIndexOf(v) === pos ? pos : undefined)
            }}
          />
        </label>
        {hits && (
          <small>
            {hits.count
              ? '本段逐字匹配 ' +
                hits.count +
                ' 处。' +
                (hits.count > 20 ? '列出前 20 处，也可直接划选原文。' : '')
              : '本段无匹配，请核对字形。'}
          </small>
        )}
        {hits &&
          hits.count > 1 &&
          hits.candidates.map((h) => (
            <button
              type="button"
              className="pr-anchor"
              key={h.start}
              aria-pressed={h.start === start}
              onClick={() => select(h.start)}
            >
              {h.start + from} · {h.prefix}
              <mark>{h.quote}</mark>
              {h.suffix}
            </button>
          ))}
        {!!valid && start !== undefined && (
          <p>
            已定位到 {id} · [{from + start}, {from + start + value.length})
          </p>
        )}
        <label>
          用途
          <select data-quote-role value={role} onChange={(e) => assign(e.target.value as ReadingRole)}>
            {Object.entries(roles).map(([k, v]) => (
              <option value={k} key={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
        <label>
          与研究问题的关系
          <textarea
            data-quote-note
            rows={2}
            maxLength={1000}
            value={comment}
            onChange={(e) => note(e.target.value)}
          />
        </label>
        <button type="button" data-add-quote disabled={!valid || !comment.trim()} onClick={commit}>
          加入证据
        </button>
        {error && <p role="alert">{error}</p>}
      </details>
    </>
  )
}

type PanelProps = {
  doc: ReadingText
  side: number
  ids: string[]
  lock: Set<string>
  change: (ids: string[]) => void
}
function Picker({ doc, side, ids, lock, change }: PanelProps) {
  const parts = useMemo(() => passages(doc.body), [doc])
  const [search, find] = useState('')
  const [offset, move] = useState(0)
  const matches = useMemo(
    () =>
      parts.filter(
        (p) => !search || p.text.includes(search) || p.id === search || p.chapter.includes(search),
      ),
    [parts, search],
  )
  const start = Math.min(offset, Math.max(0, matches.length - 1))
  return (
    <details data-picker={side}>
      <summary>
        选择段落 · {ids.length} / {parts.length}
      </summary>
      <label>
        段号、章节或字词
        <input
          type="search"
          placeholder="p3"
          value={search}
          onChange={(e) => {
            find(e.target.value)
            move(0)
          }}
        />
      </label>
      <div className="pr-bar">
        <button type="button" disabled={!offset} onClick={() => move(Math.max(0, offset - 6))}>
          上页
        </button>
        <small>
          {matches.length ? start + 1 : 0}–{Math.min(start + 6, matches.length)} / {matches.length}
        </small>
        <button type="button" disabled={offset + 6 >= matches.length} onClick={() => move(offset + 6)}>
          下页
        </button>
      </div>
      {matches.slice(start, start + 6).map((p) => {
        const selected = ids.includes(p.id)
        return (
          <button
            type="button"
            data-pick={side + '-' + p.id}
            key={p.id}
            className="pr-anchor"
            aria-pressed={selected}
            disabled={lock.has(p.id) || (!selected && ids.length >= 24)}
            onClick={() =>
              change(
                selected
                  ? ids.filter((id) => id !== p.id)
                  : [...ids, p.id].sort((a, b) => Number(a.slice(1)) - Number(b.slice(1))),
              )
            }
          >
            <b>
              {p.id} · {p.chapter} {lock.has(p.id) ? ' · 已在其他组' : selected ? ' · 已选' : ''}
            </b>
            <br />
            {p.text.length > 85 ? Array.from(p.text).slice(0, 85).join('') + '…' : p.text}
          </button>
        )
      })}
    </details>
  )
}
const idsFor = (group: ReadingGroup, i: number) =>
  !i ? group.source : i === 1 ? group.first.ids : group.second?.ids || []
const ordinal = (id: string) => Number(id.slice(1))
const limit = (n: number, max: number) => Number.isSafeInteger(n) && n > 0 && n <= max
export function Segments({ docs, p, update }: Props) {
  const [cursor, move] = useState(0),
    [next, setNext] = useState('')
  const [warning, warn] = useState('')
  const pages = useMemo(() => docs.map((d) => passages(d.body)), [docs])
  const index = Math.min(p.groups.length - 1, cursor),
    g = p.groups[index]
  const help = useRef<HTMLHeadingElement>(null)
  function go(i: number) {
    move(i)
    warn('')
    requestAnimationFrame(() => help.current?.focus())
  }
  const locked = docs.map(
    (_, i) => new Set(p.groups.flatMap((group, j) => (index === j ? [] : idsFor(group, i)))),
  )
  function replace(fields: Partial<ReadingGroup>) {
    warn('')
    update({ groups: p.groups.map((old, i) => (i === index ? { ...old, ...fields } : old)) })
  }
  function choose(side: number, ids: string[], state?: Decision) {
    if (!side && !ids.length) {
      warn('每组至少留一个原文段。请先添加新段，再移除旧段。')
      return
    }
    if (
      p.evidence.some(
        (e) => e.side === side && idsFor(g, side).includes(e.passage) && !ids.includes(e.passage),
      )
    ) {
      warn('该段已有引文，请先核对并移除引文。')
      return
    }
    if (!side) {
      if (
        (index && ordinal(ids[0]) <= ordinal(p.groups[index - 1].source.at(-1)!)) ||
        (p.groups[index + 1] && ordinal(ids.at(-1)!) >= ordinal(p.groups[index + 1].source[0]))
      ) {
        warn('组与组之间须按原文顺序排列。')
        return
      }
      const reset = (v: Choice): Choice => ({ ...v, state: v.ids.length ? 'suggested' : 'pending' })
      replace({ source: ids, first: reset(g.first), ...(g.second ? { second: reset(g.second) } : {}) })
    } else {
      const choice: Choice = { ids, state: state ?? (ids.length ? 'suggested' : 'pending') }
      replace(side === 1 ? { first: choice } : { second: choice })
    }
  }
  const end = ordinal(p.groups.at(-1)!.source.at(-1)!)
  const target = next === '' ? end + 1 : Number(next)
  function append() {
    if (p.groups.length >= 60 || !limit(target, pages[0].length) || target <= end) {
      warn('请选择末组之后的有效原文段，本次记录最多 60 组。')
      return
    }
    const id = 'p' + target
    const suggest = (side: number): Choice =>
      pages[side][target - 1] && !p.groups.some((x) => idsFor(x, side).includes(id))
        ? { ids: [id], state: 'suggested' }
        : { ids: [], state: 'pending' }
    const groups = [
      ...p.groups,
      { source: [id], first: suggest(1), ...(docs[2] ? { second: suggest(2) } : {}), note: '' },
    ]
    update({ groups })
    setNext('')
    go(groups.length - 1)
  }
  function remove() {
    if (p.evidence.some((e) => idsFor(g, e.side).includes(e.passage))) {
      warn('本组已有引文，请先移除对应引文。')
      return
    }
    if (p.groups.length < 2 || !confirm('从本次记录移除这一组及其说明？原文保持不变。')) return
    update({ groups: p.groups.filter((_, i) => i !== index) })
    go(Math.max(0, index - 1))
  }
  const columns =
    docs.length === 3 ? { gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,16rem),1fr))' } : undefined
  return (
    <section data-read-groups>
      <h2 tabIndex={-1} ref={help}>
        逐段对读 · 第 {index + 1} 组
      </h2>
      <p>
        同序号仅为建议。两边可分别多选，先勾选要加入的原文段再移除旧段。更换原文段会清除对应判断。划选或输入原文可标注证据。
      </p>
      <div className="pr-tabs" aria-label="对读组">
        {p.groups.map((row, i) => (
          <button type="button" aria-current={i === index} key={row.source[0]} onClick={() => go(i)}>
            {i + 1} · {row.source[0]}
            {row.source.length > 1 ? ' 等 ' + row.source.length + ' 段' : ''}
          </button>
        ))}
      </div>
      {warning && <p role="alert">{warning}</p>}
      <div className="pr-grid" style={columns} key={index}>
        {docs.map((d, side) => {
          const ids = idsFor(g, side),
            choice = side ? (side === 1 ? g.first : g.second) : null
          return (
            <article data-read-side={side} className="pr-card" key={side}>
              <small>
                {side ? '对照 ' + side : '原文'} · {versionLabel(d)}
              </small>
              <Picker doc={d} side={side} ids={ids} lock={locked[side]} change={(ids) => choose(side, ids)} />
              {choice && (
                <label>
                  对应判断
                  <select
                    data-decision={side}
                    value={choice.state}
                    onChange={(e) => choose(side, ids, e.target.value as Decision)}
                  >
                    {(ids.length
                      ? ['suggested', 'confirmed']
                      : ['pending', 'no-equivalent', ...(p.mode === 'editions' ? [] : ['omission'])]
                    ).map((k) => (
                      <option key={k} value={k}>
                        {decisions[k as Decision]}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {!ids.length && <p>当前未选段落。若原件不全或译文未收录，请保留待查。</p>}
              {ids.map((id) => {
                const part = pages[side][ordinal(id) - 1]
                return (
                  <section key={id} data-segment={side + '-' + id}>
                    <a href={sourceLink(d.id, d.revision, id)} target="_blank" rel="noopener noreferrer">
                      {id} · {part.chapter} ↗
                    </a>
                    <QuotePanel
                      doc={d}
                      side={side}
                      id={id}
                      from={part.start}
                      body={part.text}
                      add={(item) => update({ evidence: [...p.evidence, item] })}
                    />
                  </section>
                )
              })}
            </article>
          )
        })}
      </div>
      <label>
        本组说明 · 判断无对应或缺译时请写明依据
        <textarea
          maxLength={600}
          data-group-note
          rows={2}
          value={g.note}
          onChange={(e) => replace({ note: e.target.value })}
        />
      </label>
      <div className="pr-bar">
        {end < pages[0].length && p.groups.length < 60 ? (
          <>
            <label>
              下一组从第几段开始
              <input
                type="number"
                data-next-source
                min={end + 1}
                max={pages[0].length}
                value={next}
                placeholder={String(end + 1)}
                onChange={(e) => setNext(e.target.value)}
              />
            </label>
            <button type="button" data-add-group onClick={append}>
              添加对读组
            </button>
          </>
        ) : (
          <span>{p.groups.length === 60 ? '本次已满 60 组，保存后可另起记录。' : '已选到原文末段。'}</span>
        )}
        <button type="button" disabled={p.groups.length < 2} onClick={remove}>
          移除本组
        </button>
      </div>
      <h3>已选证据 · {p.evidence.length}</h3>
      {p.evidence.map((item, i) => (
        <article data-selected-quote key={i}>
          <a href={resourceLink(item, docs[item.side])} target="_blank" rel="noopener noreferrer">
            {roles[item.role]} · {docs[item.side].metadata.title} · {item.passage} ↗
          </a>
          <blockquote>{item.quote}</blockquote>
          <p>{item.comment}</p>
          <button type="button" onClick={() => update({ evidence: p.evidence.filter((_, j) => j !== i) })}>
            移除这条引文
          </button>
        </article>
      ))}
    </section>
  )
}
