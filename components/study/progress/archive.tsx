import { useRef } from 'react'

type Row = {
  id: string
  title: string
  kind: string
  label: string
  revision: number
  date: string
  school: string
  href: string
  downloadable: boolean
  downloading: boolean
}
type Rows = {
  rows: Row[]
  onDownload: (index: number) => void
}
type Props = Rows & {
  kinds: Record<string, string>
  schools: { id: string; label: string }[]
  initial: { school: string; kind: string }
  link: string
  status: string
  busy: boolean
  more: boolean
  retry: boolean
  onQuery: () => void
  onSubmit: () => void
  onRefresh: () => void
}

export function ArchiveRows({ rows, onDownload }: Rows) {
  return rows.map((r, i) => (
    <article className="archive-row" key={r.id}>
      <span className="archive-type">{r.label}</span>
      <div>
        <h3>{r.href ? <a href={r.href}>{r.title}</a> : r.title}</h3>
        <p>{r.school} · 更新于 {r.date} · 版本 {r.revision}</p>
        {!r.href && <p className="archive-warning">格式需要核对，原件已保留。</p>}
      </div>
      <div className="archive-row-tools">
        {r.href && <a className="text-link" href={r.href}>打开<span className="visually-hidden"> {r.title}</span></a>}
        {r.downloadable && <button type="button" className="text-link" data-export-saved={i}
          disabled={r.downloading} onClick={() => onDownload(i)}>导出<span className="visually-hidden"> {r.title}</span></button>}
        {r.href && r.kind === 'error-set' && <a className="text-link" href={r.href + '/redo'}>重练</a>}
      </div>
    </article>
  ))
}

export function StudyArchive(props: Props) {
  const school = useRef<HTMLSelectElement>(null)
  const kind = useRef<HTMLSelectElement>(null)
  const query = useRef<HTMLInputElement>(null)
  function reset() {
    if (!school.current || !kind.current || !query.current) return
    school.current.value = 'all'
    kind.current.value = 'all'
    query.current.value = ''
    props.onRefresh()
    query.current.focus()
  }
  return (
    <section className="saved-library">
      <header className="page-heading page-heading--split">
        <div><h1>学习档案</h1><p>按学校、练习类型和关键词找回作答与批改。</p></div>
        <div className="archive-jumps"><a className="btn primary" href="#studio">新建训练</a>
          <a className="btn secondary" href="#report">学习报告</a></div>
      </header>
      <nav className="archive-jumps" aria-label="常用档案">
        <a href="#saved/written-attempt" className="text-link">笔试作答</a>
        <a href="#saved/oral-attempt" className="text-link">口试复盘</a>
        <a href="#saved/essay" className="text-link">作文与翻译</a>
        <a href="#reviews" className="text-link">复习队列</a>
        <a href="#feedback" className="text-link">我的反馈</a>
      </nav>
      <form id="archive-filters" className="hub-panel" onSubmit={event => { event.preventDefault(); props.onSubmit() }}>
        <label>学校<select ref={school} id="flow-archive-school" defaultValue={props.initial.school}>
          <option value="all">全部学校</option>
          {props.schools.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}
          <option value="legacy">旧版三科</option>
        </select></label>
        <label>类型<select ref={kind} id="flow-archive-kind" defaultValue={props.initial.kind}>
          <option value="all">全部档案</option>
          {Object.entries(props.kinds).map(([id, title]) => <option key={id} value={id}>{title}</option>)}
        </select></label>
        <label><span className="visually-hidden">检索档案</span>
          <input ref={query} id="flow-archive-query" type="search" maxLength={200} placeholder="标题或内容" onInput={props.onQuery} />
        </label>
        <button className="btn secondary" type="submit">检索</button>
        <div className="archive-jumps">
          <button type="button" className="text-link" id="archive-reset" onClick={reset}>重置</button>
          <a id="archive-scope-link" className="text-link" href={props.link}>筛选链接</a>
        </div>
      </form>
      <div className="archive-tools-secondary">
        <details><summary>导入和备份</summary>
          <div className="archive-jumps">
            <button type="button" className="text-link" data-hub="import-packet">导入训练卷</button>
            <button type="button" className="text-link" data-hub="backup-legacy">备份本机旧练习</button>
            <a href="#records" className="text-link">本机练习记录</a>
          </div>
          <p>旧版三科作答保留在本机。备份另存到当前账户，原件保留。</p>
        </details>
        <button type="button" className="text-link" id="archive-refresh" onClick={props.onRefresh}>刷新</button>
      </div>
      <p id="archive-summary" tabIndex={-1} role="status">{props.status}</p>
      <div id="flow-archive-results" aria-busy={props.busy}>
        <ArchiveRows rows={props.rows} onDownload={props.onDownload} />
      </div>
      <button type="button" className="btn secondary flow-space" data-flow="archive-more" id="flow-archive-more"
        hidden={!props.more} disabled={props.busy}>{props.retry ? '重试读取' : '显示更多档案'}</button>
    </section>
  )
}
