import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { latestRead, workspaceJSON, type WorkspaceRequest } from '../../../lib/workspace-request'
import { appendPage, categories, safeDestination, searchGroups, type SearchGroup } from '../../../lib/workspace-search'
import { isList, isRecord } from '../../../lib/value-guards'

const prompt = '输入关键词搜索站内资料。'
const subjects = ['英语', '语文', '数学', '文学口试', '日本国别']
const languages = {
  zh: '中文', ja: '日语', en: '英语', de: '德语', fr: '法语', es: '西班牙语', ru: '俄语',
  ar: '阿拉伯语', ko: '朝鲜语／韩语', hi: '印地语', he: '希伯来语', 'sa-pi': '梵语与巴利语',
  ur: '乌尔都语', other: '其他语言', unknown: '未分类',
}
type QuickHit = { title: string; description: string; open(): void }
type Services = {
  request: WorkspaceRequest
  current(): boolean
  quick?(query: string): Promise<QuickHit[]>
}
export type SearchOpen = { trigger: HTMLElement | null }
type Result = { message: string; groups: SearchGroup[]; quick: QuickHit[] }
const initial: Result = { message: prompt, groups: [], quick: [] }

function Field({ name, label, options }: { name: string; label: string; options: string[][] }) {
  return <label>{label}<select name={name}>
    {name !== 'category' && <option value="">不限</option>}
    {options.map(([key, title]) => <option key={key} value={key}>{title}</option>)}
  </select></label>
}

function SchoolField() {
  const [schools, setSchools] = useState<string[][]>([])
  useEffect(() => {
    const controller = new AbortController()
    void fetch('/schools.json', { cache: 'force-cache', signal: controller.signal })
      .then(response => response.json())
      .then((data: unknown) => {
        if (controller.signal.aborted || !isRecord(data) || !isList(data.schools)) return
        setSchools(data.schools.flatMap(row => {
          if (!isRecord(row) || typeof row.id !== 'string') return []
          const name = row.short || row.name
          return typeof name === 'string' ? [[row.id, name]] : []
        }))
      }).catch(() => {})
    return () => controller.abort()
  }, [])
  return <Field name="school" label="学校" options={schools} />
}

export function Results({ groups, origin, close, more }: {
  groups: SearchGroup[]; origin: string; close(): void; more(group: SearchGroup): void
}) {
  return <div id="gs-results">
    {groups.filter(group => group.items.length > 0).map(group =>
      <section key={group.category} data-gs-category={group.category}>
        <h3>{categories[group.category]}</h3>
        {group.items.map(hit => {
          const href = safeDestination(hit.href, origin)
          return <article key={hit.id}>
            <strong>{hit.title}</strong><p>{hit.description}</p>
            {!!hit.stems?.length && <details><summary>查看题干</summary>
              {hit.stems.map((stem, index) => <p key={index}>{stem}</p>)}
            </details>}
            {href && <a href={href} onClick={close}>{hit.action || '打开原记录'}</a>}
          </article>
        })}
        {group.next !== null && <button type="button" data-gs-more="" onClick={() => more(group)}>
          加载更多{categories[group.category]}
        </button>}
      </section>)}
  </div>
}

export function SearchDialog({ opening, services }: { opening: SearchOpen; services: Services }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const form = useRef<HTMLFormElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const filters = useRef<HTMLDetailsElement>(null)
  const [reads] = useState(latestRead)
  const [result, setResult] = useState(initial)
  useLayoutEffect(() => {
    if (!services.current() || !dialog.current) return
    if (!dialog.current.open) dialog.current.showModal()
    input.current?.focus()
    return () => reads.cancel()
  }, [opening, reads, services])

  function close() {
    reads.cancel()
    dialog.current?.close()
  }
  function reset() {
    if (dialog.current?.open) return
    reads.cancel()
    form.current?.reset()
    if (filters.current) filters.current.open = false
    setResult(initial)
    if (opening.trigger?.isConnected) opening.trigger.focus()
  }
  function params() {
    const fields = new URLSearchParams()
    if (form.current) for (const [key, value] of new FormData(form.current))
      if (typeof value === 'string') fields.set(key, value.trim())
    return fields
  }
  function current(task: ReturnType<typeof reads.begin>) {
    return task.current() && dialog.current?.open && services.current()
  }
  async function quick(message?: string) {
    const task = reads.begin()
    const fields = params()
    const q = fields.get('q')
    setResult({ ...initial, message: message || (q ? '按回车搜索全部资料。' : prompt) })
    if (!q || !services.quick || !current(task)) return
    for (const [key, value] of fields) if (key !== 'q' && value && value !== 'all') return
    try {
      const hits = await services.quick(q)
      if (current(task)) setResult(previous => ({ ...previous, quick: hits }))
    } catch {
      // Optional local matches do not block a submitted all-site search.
    }
  }
  async function search(group?: SearchGroup) {
    const task = reads.begin()
    const fields = params()
    if (!fields.get('q')) {
      setResult({ ...initial, message: '请输入关键词。' })
      input.current?.focus()
      return
    }
    if (group) {
      fields.set('category', group.category)
      fields.set('offset', String(group.next))
    }
    setResult({ ...(group ? result : initial), message: '正在检索…' })
    try {
      const data = await workspaceJSON(services.request, '/api/global-search?' + fields, { signal: task.signal })
      if (!current(task)) return
      const page = searchGroups(data)
      const groups = group ? appendPage(result.groups, group, page) : page
      const count = page.reduce((n, row) => n + row.items.length, 0)
      if (!count && !group) return void quick('全站检索没有匹配结果。')
      const message = count ? (group ? '已加载 ' : '本页 ') + count + (group ? ' 条。' : ' 条匹配结果。') : '已到末页。'
      setResult({ groups, message, quick: [] })
    } catch (error) {
      if (!current(task)) return
      const message = (error instanceof Error ? error.message : '检索失败') + ' 可以重新搜索。'
      if (group) setResult(previous => ({ ...previous, message }))
      else void quick(message)
    }
  }
  return <dialog ref={dialog} id="global-search-dialog" className="global-search-dialog" aria-labelledby="gs-title"
    onClose={reset} onKeyDown={event => {
      if (event.key === 'Escape' && !event.nativeEvent.isComposing) {
        event.preventDefault()
        close()
      }
    }}>
    <header><h2 id="gs-title">全站搜索</h2><button type="button" onClick={close}>关闭</button></header>
    <form ref={form} id="gs-form" onSubmit={event => { event.preventDefault(); void search() }}
      onInput={() => void quick()}>
      <div className="gs-query-row">
        <input ref={input} name="q" type="search" maxLength={100} required autoComplete="off"
          placeholder="搜索题目、作品、笔记或学校" aria-label="搜索关键词" />
        <button type="submit">搜索</button>
      </div>
      <details ref={filters} className="gs-filter-panel">
        <summary>筛选条件</summary>
        <div className="gs-filters">
          <Field name="category" label="资料类型" options={Object.entries(categories)} />
          <Field name="subject" label="科目" options={subjects.map(s => [s, s])} />
          <Field name="language" label="语种" options={Object.entries(languages)} />
          <SchoolField />
        </div>
        <p className="gs-help">筛选只匹配有相应标注的资料。</p>
      </details>
    </form>
    <p role="status">{result.message}</p>
    <div className="gs-quick">{!!result.quick.length && <section><h3>训练速查</h3>
      {result.quick.map((hit, index) => <button key={index} type="button" className="gs-quick-hit"
        onClick={() => { close(); if (services.current()) hit.open() }}>
        <strong>{hit.title}</strong><span>{hit.description}</span>
      </button>)}
    </section>}</div>
    <Results groups={result.groups} origin={location.origin} close={close} more={group => void search(group)} />
  </dialog>
}
