'use client'
import { useEffect, useRef, useState } from 'react'
import {
  editions,
  catalogVersion,
  readingPair,
  citation,
  editionLocation,
  type Edition,
} from '../../lib/humanities/editions'
import { researchRequest, researchActive } from '../../lib/research-session'
import { entityHref } from './atlas/identity'
import { sourceLink } from '../humanities/links'
import './editions.css'
type Selection = { pair: string; version: string; fragment: string; alongside?: string }
type Receipt = {
  pair: string
  documents: { id: string; revision: number; digest: string; edition: string }[]
}

const initial: Selection = { pair: 'hana', version: 'hana-ws-2150454', fragment: '' }
function linked() {
  const q = new URL(location.href).searchParams
  const pair = readingPair(q.get('pair') ?? initial.pair)
  const side = pair?.versions.find((v) => v.id === (q.get('edition') ?? pair?.versions[1]?.id))
  const fragment = q.get('fragment') || '',
    alongside = q.get('alongside') || ''
  if (!pair || !side || !editionLocation(pair.id, side.id, fragment, alongside)) return
  return { pair: pair.id, version: side.id, fragment, alongside }
}

export function EditionDesk({ writable }: { writable: boolean }) {
  const [selection, select] = useState<Selection | undefined>(initial)
  const [copyStatus, notify] = useState('')
  const [receipt, saveReceipt] = useState<Receipt>()
  const [working, busy] = useState(false)
  const request = useRef({ serial: 0 })
  const pair = selection && readingPair(selection.pair)
  const active = pair?.versions.find((v) => v.id === selection?.version)
  const primary = pair?.versions[0]
  const translation =
    active === primary
      ? pair?.versions.find((v) => v.id === selection?.alongside) || pair?.versions[1]
      : active
  function reset(value: Selection | undefined) {
    request.current.serial++
    select(value)
    notify('')
    saveReceipt(undefined)
    busy(false)
  }
  useEffect(() => {
    const generation = request.current
    const sync = () => {
      if (location.hash === '#editions') reset(linked())
    }
    sync()
    window.addEventListener('popstate', sync)
    return () => {
      generation.serial++
      window.removeEventListener('popstate', sync)
    }
  }, [])
  function move(item: string, v: Edition, fragment = '') {
    const alongside =
      item === selection?.pair && v === primary && pair && pair.versions.length > 2
        ? translation?.id
        : undefined
    const href = editionLocation(item, v.id, fragment, alongside)
    if (!href) return
    history.pushState(null, '', href)
    if (item !== selection?.pair) reset({ pair: item, version: v.id, fragment, alongside })
    else {
      notify('')
      select({ pair: item, version: v.id, fragment, alongside })
    }
  }
  const link =
    active && pair
      ? editionLocation(pair.id, active.id, selection?.fragment, selection?.alongside)
      : undefined
  async function copy() {
    if (!active || !pair || !link) return
    const mark = request.current.serial
    const text = citation(pair, active, selection?.fragment) + '\n' + new URL(link, location.href).href
    try {
      await navigator.clipboard.writeText(text)
      if (mark === request.current.serial) notify('已复制版本出处与选段链接。')
    } catch {
      if (mark === request.current.serial) notify('浏览器未允许复制，可直接选中下方出处。')
    }
  }
  async function acquire() {
    if (!pair || working || !writable || !researchActive()) return
    const mark = ++request.current.serial
    busy(true)
    notify('正在确认个人资料库中的版本…')
    try {
      const response = await researchRequest('/api/humanities', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'adoptEditions', pair: pair.id, catalogVersion, confirm: true }),
      })
      const result = (await response.json()) as Receipt & { error?: string }
      if (mark !== request.current.serial || !researchActive()) return
      if (!response.ok) throw Error(result.error || '保存未确认，请按原版本重试。')
      if (
        result.pair !== pair.id ||
        result.documents.length !== 2 ||
        result.documents.some((d, i) => d.revision !== 1 || d.edition !== pair.versions[i]?.id)
      )
        throw Error('回执与当前版本不符，请重试。')
      saveReceipt(result)
      notify('两份节选已存入本人资料库，可单独打开核对。')
    } catch (error) {
      if (mark === request.current.serial) notify((error as Error).message + ' 重试会复用原版本。')
    } finally {
      if (mark === request.current.serial) busy(false)
    }
  }
  const header = (
    <div className="edition-picker">
      <label htmlFor="ed-work">选择作品</label>
      <select
        id="ed-work"
        value={pair?.id ?? ''}
        onChange={(event) => {
          const next = readingPair(event.target.value)
          if (next) move(next.id, next.versions[1])
        }}
      >
        {!pair && <option value="">选择有效的作品</option>}
        {editions.map((book) => (
          <option key={book.id} value={book.id}>
            {book.work} · {book.creator}
          </option>
        ))}
      </select>
    </div>
  )
  if (!pair || !primary || !active || !translation || !selection)
    return (
      <section className="ed-desk">
        {header}
        <p role="alert">此链接与所选版本或选段不匹配。请重新选择作品。</p>
      </section>
    )
  const target = selection.fragment
  const currentFragment = active.fragments?.find(([key]) => key === target)
  function heading(v: Edition) {
    return (
      <div className="ed-head">
        <small>
          {v.role} · {v.credit}
        </small>
        <h3 lang={v.language}>{v.label}</h3>
        <p>{v.edition}</p>
        <a target="_blank" rel="noopener noreferrer" href={v.source || v.reference}>
          {v.source ? '核对原页' : '书目卡'} ↗
        </a>
      </div>
    )
  }
  function passage(v: Edition, order: number) {
    const fragment = v.fragments?.[order]
    if (!fragment || !pair) return null
    const [key, text] = fragment
    return (
      <button
        type="button"
        className="ed-fragment"
        lang={v.language}
        data-ed-id={v.id + '-' + key}
        aria-pressed={v === active && key === target}
        onClick={() => move(pair.id, v, key)}
      >
        <span lang="zh-CN">
          {v.role} · 选段 {order + 1}
        </span>
        {text}
      </button>
    )
  }
  function sources(v: Edition) {
    return (
      <details className="ed-source" key={v.id} open={v.id === active?.id}>
        <summary>
          {v.role} · {v.credit} · {v.edition}
        </summary>
        <dl>
          {[
            ['出版', v.publication],
            ['所据版本', v.base],
            ['定位', v.locator],
            ['权利与整理', v.rights],
          ].map(([term, value]) => (
            <div key={term}>
              <dt>{term}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
        <div className="ed-tools">
          <a href={v.reference} target="_blank" rel="noopener noreferrer">
            核对书目与版本 ↗
          </a>
          {v.entity && <a href={entityHref(v.entity)}>查看资料层关系</a>}
        </div>
      </details>
    )
  }
  return (
    <section className="ed-desk" aria-labelledby="ed-title" data-ed-pair={pair.id}>
      <header className="ed-header">
        <div>
          <span>中日原典与译本</span>
          <h2 id="ed-title">{pair.work}</h2>
        </div>
        {header}
        <div className="edition-picker">
          <label htmlFor="ed-translation">对读版本</label>
          <select
            id="ed-translation"
            value={translation.id}
            onChange={(event) => {
              const next = pair.versions.find((v) => v.id === event.target.value)
              if (next) move(pair.id, next)
            }}
          >
            {pair.versions.slice(1).map((v) => (
              <option key={v.id} value={v.id}>
                {v.credit} · {v.role}
                {v.source ? '' : ' · 仅书目'}
              </option>
            ))}
          </select>
        </div>
      </header>
      <p className="ed-question">
        <small>可追问的问题</small>
        {pair.question}
      </p>
      <p>
        {pair.scope} {translation.fragments ? '下列分段是编辑建议，点选任一侧可定位出处。' : ''}
      </p>
      <div className="ed-sheet" key={pair.id + translation.id}>
        <div className="ed-line ed-headings">
          {heading(primary)}
          {heading(translation)}
        </div>
        {translation.fragments ? (
          primary.fragments?.map(([id], i) => (
            <div key={id} data-ed-row={id} className={'ed-line' + (target === id ? ' ed-active' : '')}>
              {passage(primary, i)}
              {passage(translation, i)}
            </div>
          ))
        ) : (
          <div className="ed-line">
            <div>
              {primary.fragments?.map(([id], i) => (
                <div key={id}>{passage(primary, i)}</div>
              ))}
            </div>
            <div className="ed-gap">
              <strong>仅收录书目信息</strong>
              <p>译本正文未收录。此处无法判断是否缺译。</p>
              <a target="_blank" rel="noopener noreferrer" href={translation.reference}>
                查看{translation.credit}的底本和阅读入口 ↗
              </a>
            </div>
          </div>
        )}
      </div>
      <p>{pair.note}</p>
      <div className="ed-citation" aria-live="polite">
        <h3>{currentFragment ? '选中片段与出处' : '当前版本出处'}</h3>
        {currentFragment && <blockquote lang={active.language}>{currentFragment[1]}</blockquote>}
        <p>{citation(pair, active, target)}</p>
        <div className="ed-tools">
          <button type="button" onClick={copy}>
            复制出处与链接
          </button>
          <a data-ed-location href={link}>
            当前定位
          </a>
          {pair.entity && <a href={entityHref(pair.entity)}>作品关系</a>}
        </div>
      </div>
      <h3>版本说明</h3>
      {sources(primary)}
      {sources(translation)}
      {translation.fragments && (
        <section className="ed-save">
          <h3>继续研读</h3>
          {writable ? (
            receipt?.pair === pair.id ? (
              <div className="ed-tools">
                <a
                  data-ed-study
                  href={
                    '/humanities?' +
                    new URLSearchParams({
                      parallel: '1',
                      pair: pair.id,
                      id: receipt.documents[0].id,
                      revision: '1',
                      other: receipt.documents[1].id,
                      otherRevision: '1',
                    })
                  }
                >
                  带这两个版本开始对读
                </a>
                {receipt.documents.map((doc, i) => (
                  <a key={doc.id} data-ed-open={i} href={sourceLink(doc.id, doc.revision, 'p1')}>
                    打开{pair.versions[i].role} v1
                  </a>
                ))}
              </div>
            ) : (
              <details key={pair.id}>
                <summary>将两份节选保存到我的数字人文资料库</summary>
                <p>
                  保存本页展示的两段正文、版本和来源，仅本人可见。相同版本只存一次，不覆盖已有编辑。内容不会自动发送给模型或共享给项目成员。
                </p>
                <button disabled={working} data-ed-save onClick={acquire}>
                  确认保存两份节选
                </button>
              </details>
            )
          ) : (
            <p>确认登录后可保存到本人的数字人文资料库。</p>
          )}
        </section>
      )}
      <p className="ed-message" role="status">
        {copyStatus}
      </p>
    </section>
  )
}
