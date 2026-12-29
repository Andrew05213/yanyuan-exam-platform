'use client'
import { useMemo, useState } from 'react'
import {
  type Listed,
  type Selected,
  modeText,
  loadDocs,
  versionLabel,
  begin,
  type Draft,
} from './parallel-client'
import { type ReadingText, type ReadingMode } from '../../lib/humanities/parallel'
import { passages, languages } from '../../lib/humanities/statistics'
import { readingPair } from '../../lib/humanities/editions'
type Props = { list: Listed[]; start: (docs: ReadingText[], draft: Draft) => void }
export function ReadingSetup({ list, start }: Props) {
  const query = new URLSearchParams(location.search)
  const [mode, choose] = useState<ReadingMode>('cross-language')
  const options = useMemo(
    () =>
      list.map((row) => {
        let m
        try {
          m = JSON.parse(row.metadata)
        } catch {}
        const label = [
          m?.title || row.text_id,
          m?.translator || m?.author,
          m?.language ? languages[m.language as keyof typeof languages] : '待查',
          '最新 v' + row.revision,
          row.text_id.slice(-7),
        ]
          .filter(Boolean)
          .join(' · ')
        return { ...row, label }
      }),
    [list],
  )
  const initial = (id: string, revision: string): Selected => {
    const ref = query.get(id) || '',
      item = list.find((x) => x.text_id === ref)
    const rev = Number(query.get(revision) || item?.revision || 1)
    return { id: item?.text_id || '', revision: rev }
  }
  const [items, pick] = useState<Selected[]>(() => [
    initial('id', 'revision'),
    initial('other', 'otherRevision'),
    { id: '', revision: 1 },
  ])
  const [error, fail] = useState(''),
    [busy, wait] = useState(false),
    [loaded, select] = useState<ReadingText[]>([])
  const [from, move] = useState('1')
  function update(index: number, selected: Selected) {
    pick((rows) => rows.map((r, i) => (i === index ? selected : r)))
    select([])
    fail('')
  }
  async function submit() {
    wait(true)
    fail('')
    try {
      select(await loadDocs(items.slice(0, mode === 'translation-versions' ? 3 : 2), mode))
      move('1')
    } catch (e) {
      fail((e as Error).message)
    } finally {
      wait(false)
    }
  }
  const first = loaded[0] ? passages(loaded[0].body) : []
  const position = Number(from) - 1
  const opened = loaded[0]?.metadata.editionRef?.version
  const book = opened && readingPair(query.get('pair') || '')
  const question =
    book && loaded.every((d, i) => d.metadata.editionRef?.version === book.versions[i]?.id)
      ? book.question
      : ''
  return (
    <>
      <h1>原典与版本对读</h1>
      <p className="pr-lead">
        从你的资料中选定修订，核对段落，再用原文记录研究判断。可从任意段开始，每次保存最多 60 组。
      </p>
      <div className="pr-bar">
        <a href="/literature#editions">中日对读选段</a>
        <a href="/humanities#dh-documents">导入或校对文本</a>
      </div>
      {list.length ? (
        <fieldset disabled={busy}>
          <legend>选择版本</legend>
          <label>
            对读方式
            <select
              data-parallel-mode
              value={mode}
              onChange={(e) => {
                choose(e.target.value as ReadingMode)
                select([])
                fail('')
              }}
            >
              {Object.entries(modeText).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </label>
          {items.slice(0, mode === 'translation-versions' ? 3 : 2).map((item, i) => {
            const max = list.find((x) => x.text_id === item.id)?.revision
            return (
              <div key={i} className="pr-version">
                <label>
                  {i ? '对照 ' + i : '起始原文'}
                  <select
                    data-select-doc={i}
                    value={item.id}
                    onChange={(e) => {
                      const id = e.target.value
                      update(i, { id, revision: list.find((d) => d.text_id === id)?.revision || 1 })
                    }}
                  >
                    <option value="">请选择已保存资料</option>
                    {options.map((x) => (
                      <option key={x.text_id} value={x.text_id}>
                        {x.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  修订号
                  <input
                    data-select-v={i}
                    type="number"
                    disabled={!max}
                    min={1}
                    max={max}
                    value={item.revision || ''}
                    onChange={(e) => update(i, { ...item, revision: Number(e.target.value) })}
                  />
                </label>
              </div>
            )
          })}
          <button
            className="main-action"
            data-load-docs
            type="button"
            onClick={submit}
            disabled={items
              .slice(0, mode === 'translation-versions' ? 3 : 2)
              .some((x) => !x.id || !Number.isInteger(x.revision) || x.revision < 1)}
          >
            {busy ? '正在核对…' : '读取并核对版本'}
          </button>
          {error && <p role="alert">{error}</p>}
          {!!first.length && (
            <section data-version-preview>
              {loaded.map((d) => (
                <article key={d.id + d.revision} className="pr-card">
                  <strong>
                    {versionLabel(d)} · {passages(d.body).length} 段
                  </strong>
                  <p>{d.metadata.source}</p>
                  <p>{d.metadata.editionRef?.rights || '请核对本人的研究使用权限。'}</p>
                  <small>版本摘要 {d.digest.slice(0, 16)}…</small>
                </article>
              ))}
              <label>
                原文起始段号 · 共 {first.length} 段
                <input
                  data-start-at
                  type="number"
                  value={from}
                  min={1}
                  max={first.length}
                  onChange={(e) => move(e.target.value)}
                />
              </label>
              {first[position] && (
                <p>
                  {first[position].chapter} · {first[position].text.slice(0, 120)}
                </p>
              )}
              <button
                data-begin-reading
                type="button"
                className="main-action"
                disabled={!first[position]}
                onClick={() => start(loaded, begin(loaded, mode, question, position))}
              >
                开始对读
              </button>
            </section>
          )}
        </fieldset>
      ) : (
        <p>当前资料库没有已保存的文本。可先选取公开节选，或自行导入文本。</p>
      )}
    </>
  )
}
