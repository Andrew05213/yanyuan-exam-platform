import { useRef, useState, type FormEvent } from 'react'
import { isRecord } from '../../../lib/value-guards'

type Identity = { id: string; title: string }
type Project = Identity & {
  revision: number
  status: 'active' | 'archived'
  role: 'invited' | 'collaborator' | 'owner'
  question?: string
  description?: string
  milestones?: (Identity & { done: boolean })[]
  links?: (Identity & { folder: 'active' | 'archived' | 'trash' | 'missing' })[]
  members?: { id: string; state: 'pending' | 'active' | 'declined' | 'revoked' }[]
}
type Query = { offset: number; search: string }
type Services = {
  current(): boolean
  open(id?: string, offset?: number, search?: string): Promise<void>
  send(body: Record<string, unknown>): Promise<unknown>
  navigate(id?: string): void
  exportRaw(text: string): void
  pendingKey: string
}
type Creation = { action: 'create'; title: string; question: string; requestId: string }
type Recovery = { pending?: Creation; damaged?: string }

export function recoverCreation(raw: string | null): Recovery {
  if (!raw) return {}
  try {
    const data: unknown = JSON.parse(raw)
    if (isRecord(data) && data.action === 'create' && typeof data.title === 'string' &&
        typeof data.question === 'string' && typeof data.requestId === 'string' && data.requestId)
      return { pending: { action: 'create', requestId: data.requestId, title: data.title, question: data.question } }
  } catch {
    return { damaged: raw }
  }
  return { damaged: raw }
}

function readCreation(key: string) {
  try {
    return recoverCreation(sessionStorage.getItem(key))
  } catch {
    return {}
  }
}

const message = (error: unknown) => error instanceof Error ? error.message : '项目未能保存。'
const formQuery = (form: HTMLFormElement) => String(new FormData(form).get('q') || '')

function CreateProject({ services }: { services: Services }) {
  const key = services.pendingKey
  const [record, setRecord] = useState(() => readCreation(key))
  const [status, setStatus] = useState(record.pending ? '上次创建仍待确认，请核对项目列表后重试。' : '')
  const [busy, setBusy] = useState(false)
  const active = useRef(false)
  const { pending, damaged } = record
  function clear(saved?: Creation) {
    try {
      // A late acknowledgement may belong to a previous attempt.
      if (!saved || readCreation(key).pending?.requestId === saved.requestId) sessionStorage.removeItem(key)
    } catch {}
    setRecord({})
  }
  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (damaged || active.current || !services.current()) return
    const form = event.currentTarget
    const data = new FormData(form)
    const body: Creation = pending ?? {
      action: 'create', requestId: crypto.randomUUID(),
      title: String(data.get('title') || ''), question: String(data.get('question') || ''),
    }
    active.current = true
    setBusy(true)
    setRecord({ pending: body })
    setStatus('正在核对项目…')
    try {
      try {
        sessionStorage.setItem(key, JSON.stringify(body))
      } catch {
        setStatus('无法在本机保留副本，请等待确认。')
      }
      const result = await services.send(body)
      if (!services.current() || !form.isConnected) return
      if (!isRecord(result) || typeof result.id !== 'string' || !/^[a-zA-Z0-9_-]{1,100}$/.test(result.id))
        throw Error('未收到完整的项目回执。')
      clear(body)
      services.navigate(result.id)
    } catch (error) {
      if (!services.current() || !form.isConnected) return
      const rejected = isRecord(error) && (error.status === 400 || error.status === 413)
      if (rejected) clear(body)
      setStatus(message(error) + (rejected ? '' : ' 请核对后重试。'))
    } finally {
      active.current = false
      setBusy(false)
    }
  }
  return <form className="hub-panel" data-create="" onSubmit={create}>
    <h2>新建项目</h2>
    <label>项目名称<input name="title" required maxLength={120} readOnly={!!pending} defaultValue={pending?.title} /></label>
    <label>研究问题（可稍后补充）<textarea rows={2} name="question" maxLength={1000}
      readOnly={!!pending} defaultValue={pending?.question} /></label>
    <div className="toolbar">
      <button className="btn primary" disabled={!!damaged || busy}>{pending ? '重试并核对项目' : '创建项目'}</button>
      {pending && <button className="btn secondary" type="button" data-release-create="" disabled={busy}
        onClick={() => {
          if (services.current() && confirm('若保存已经成功，重新提交会新建项目。请先核对项目列表。')) {
            clear(pending)
            setStatus('原有项目未改动。')
          }
        }}>结束核对并继续编辑</button>}
    </div>
    <p role="status">{damaged ? '待确认记录无法读取，请先导出核对。' : status}</p>
    {damaged && <>
      <button className="btn secondary" type="button"
        onClick={() => { if (services.current()) services.exportRaw(damaged) }}>导出原始记录</button>
      <button className="btn secondary" type="button" onClick={() => {
        if (services.current() && confirm('清除待确认副本？不会删除已创建的项目。')) {
          clear()
          void services.open()
        }
      }}>放弃本机副本</button>
    </>}
  </form>
}

export function ProjectShell() {
  return <><section className="page-heading"><h1>研究项目</h1></section>
    <section className="project-workspace" data-study-outlet="" /></>
}

export function ProjectStatus({ error, back }: { error?: string; back?: () => void }) {
  return error ? <><p role="alert">{error}</p>
    <button type="button" className="btn secondary" onClick={back}>返回项目列表</button>
  </> : <p role="status">正在读取项目…</p>
}

type Directory = { projects: Project[]; next: number | null; collaborationCode?: string }
export function ProjectList({ data, offset, search, services }: Query & { data: Directory; services: Services }) {
  function page(value: number, label: string) {
    return <button className="btn secondary" type="button" data-offset={value}
      onClick={() => void services.open('', value, search)}>{label}</button>
  }
  return <>
    <CreateProject services={services} />
    <section className="hub-panel"><h2>我的项目</h2>
      <form data-project-search="" onSubmit={event => {
        event.preventDefault()
        void services.open('', 0, formQuery(event.currentTarget))
      }}>
        <label>搜索项目<input name="q" type="search" maxLength={120} defaultValue={search} /></label>
        <button className="btn secondary">搜索</button>
      </form>
      {data.collaborationCode && <p>我的协作编号 <code>{data.collaborationCode}</code></p>}
      {data.projects.length ? <ul className="project-list">{data.projects.map(p => <li key={p.id}>
        <button className="text-button" type="button" data-project={p.id}
          onClick={() => services.navigate(p.id)}>{p.title}</button>
        {p.role === 'owner' && p.question && <p>{p.question}</p>}
        <span>{p.role === 'invited' ? '待接受邀请' : p.role === 'collaborator' ? '协作项目' :
          p.status === 'archived' ? '已归档' : '进行中'}</span>
      </li>)}</ul> : <p>暂无项目。</p>}
      <div className="toolbar">
        {offset > 0 && page(Math.max(0, offset - 50), '上一页')}
        {data.next != null && page(data.next, '下一页')}
      </div>
    </section>
  </>
}

type Detail = { project: Project; notes: Identity[]; nextNoteOffset?: number | null; workbench?: unknown }
const memberNames = { active: '已接受', pending: '待接受', revoked: '已撤销', declined: '已拒绝' }
const folderNames = { archived: '已归档', trash: '回收站', missing: '不可用' }
type Change = 'archive' | 'restore' | 'delete' | 'leave' | 'update' | 'respond' | 'milestone-toggle' |
  'milestone-add' | 'link' | 'unlink' | 'revoke' | 'invite'
type Values = Record<string, unknown>

export function ProjectDetail({ data, offset, search, services }: Query & { data: Detail; services: Services }) {
  const { project: p, notes, nextNoteOffset } = data
  const owner = p.role === 'owner'
  const active = p.status === 'active'
  const edit = owner && active
  const invited = p.role === 'invited'
  const linked = new Set(p.links?.map(note => note.id))
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)
  const sending = useRef(false)

  async function submit(action: Change, values: Values = {}) {
    if (sending.current || !services.current()) return
    if (action === 'delete' && !confirm('删除这份项目记录？已关联的原笔记会保留。')) return
    sending.current = true
    setBusy(true)
    setStatus('正在保存…')
    try {
      await services.send({ ...values, action, id: p.id, revision: p.revision,
        ...(action === 'delete' ? { confirm: true } : {}) })
      if (!services.current()) return
      if (['delete', 'leave'].includes(action) || (action === 'respond' && !values.accept)) services.navigate()
      else await services.open(p.id)
    } catch (error) {
      if (services.current()) setStatus(message(error))
    } finally {
      sending.current = false
      setBusy(false)
    }
  }
  function form(action: Change) {
    return {
      'data-action': action,
      onSubmit: (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault()
        void submit(action, Object.fromEntries(new FormData(event.currentTarget)))
      },
    }
  }
  function button(action: Change, label: string, values: Values = {}, id?: string) {
    return <button className="btn secondary" type="button" data-action={action} data-key={id}
      data-accept={values.accept === true ? 'true' : undefined}
      data-done={typeof values.done === 'boolean' ? String(values.done) : undefined}
      onClick={() => void submit(action, values)}>{label}</button>
  }
  function pickPage(n: number, label: string) {
    return <button className="btn secondary" type="button" data-note-offset={n}
      onClick={() => void services.open(p.id, n, search)}>{label}</button>
  }
  return <fieldset disabled={busy} style={{ display: 'contents' }} aria-label="项目操作">
    <div className="toolbar">
      <button type="button" className="btn secondary" data-back="" onClick={() => services.navigate()}>返回项目列表</button>
      {owner && <>{active ? button('archive', '归档') : button('restore', '恢复项目')}{button('delete', '删除项目')}</>}
      {p.role === 'collaborator' && button('leave', '退出协作')}
    </div>
    {!invited && <div data-workspace-kind="project" data-workspace-id={p.id} />}
    {edit ? <section className="hub-panel project-brief">
      <small>进行中 · 修订 {p.revision}</small><h2>{p.title}</h2><p>{p.question || '请先写下待检验的研究问题。'}</p>
      <details><summary>编辑项目信息</summary>
        <p>已加入的协作者可以查看项目名称、问题与简介。个人证据与研究报告仅本人可见。</p>
        <form {...form('update')}>
          <label>项目名称<input name="title" maxLength={120} required defaultValue={p.title} /></label>
          <label>研究问题<textarea name="question" maxLength={1000} rows={2} defaultValue={p.question} /></label>
          <label>项目简介<textarea name="description" maxLength={4000} rows={4} defaultValue={p.description} /></label>
          <div className="toolbar"><button className="btn primary">保存项目信息</button></div>
        </form>
      </details>
    </section> : <section className="hub-panel">
      <h2>{p.title}</h2>
      {invited ? <p>接受后可查看项目与里程碑。</p> : <><p>{p.question}</p><p>{p.description}</p></>}
    </section>}
    <p role="status" aria-live="polite">{status}</p>
    {edit && <section className="hub-panel"><h2>数字人文成果</h2>
      <p>可在私人图谱中查看或手动关联比较报告、阅读资料和已确认的解读；不会分享给协作者。</p>
      <a href={'/?kgFocus=' + encodeURIComponent('project:' + JSON.stringify([p.id])) + '#knowledge-graph'}>
        查看及关联个人研究成果</a> · <a href="/humanities">数字人文工作台</a>
    </section>}
    {owner && !!data.workbench && <div data-project-workbench="" />}
    {invited ? <div className="toolbar">
      {button('respond', '接受邀请', { accept: true })}{button('respond', '拒绝邀请', { accept: false })}
    </div> : <>
      <section className="hub-panel"><h2>里程碑</h2>
        <ul className="project-list">{p.milestones?.map(m => <li key={m.id}>
          {m.title} <span>{m.done ? '已完成' : '待完成'}</span>
          {edit && button('milestone-toggle', m.done ? '标为待完成' : '标为完成', { milestoneId: m.id, done: !m.done }, m.id)}
        </li>)}</ul>
        {edit && <form {...form('milestone-add')}>
          <label>新里程碑<input name="title" required maxLength={120} /></label>
          <button className="btn secondary">添加里程碑</button>
        </form>}
      </section>
      <section className="hub-panel"><h2>我的关联笔记</h2>
        <ul className="project-list">{p.links?.map(n => <li key={n.id}>
          {n.folder === 'active' ? <a href={'/reading-notes#note/' + encodeURIComponent(n.id)}>{n.title}</a>
            : n.title + ' · ' + folderNames[n.folder]}
          {active && button('unlink', '解除关联', { noteId: n.id }, n.id)}
        </li>)}</ul>
        {active && <>
          <form data-note-search="" onSubmit={event => {
            event.preventDefault()
            void services.open(p.id, 0, formQuery(event.currentTarget))
          }}>
            <label>搜索我的笔记<input type="search" name="q" maxLength={120} defaultValue={search} /></label>
            <button className="btn secondary">搜索笔记</button>
          </form>
          <form {...form('link')}>
            <label>选择我的笔记<select name="noteId" required>
              <option value="">请选择</option>
              {notes.filter(n => !linked.has(n.id)).map(n => <option key={n.id} value={n.id}>{n.title}</option>)}
            </select></label>
            <button className="btn secondary">关联笔记</button>
          </form>
          <div className="toolbar">
            {offset > 0 && pickPage(Math.max(0, offset - 50), '上一页笔记')}
            {nextNoteOffset != null && pickPage(nextNoteOffset, '下一页笔记')}
          </div>
        </>}
      </section>
      {owner && <section className="hub-panel"><h2>协作者</h2>
        <ul className="project-list">{p.members?.map((m, i) => <li key={m.id}>
          协作者 {i + 1} <span>{memberNames[m.state]}</span>
          {active && ['pending', 'active'].includes(m.state) && button('revoke', '撤销', { memberId: m.id }, m.id)}
        </li>)}</ul>
        {active && <form {...form('invite')}>
          <label>对方的协作编号<input name="code" required maxLength={36} autoComplete="off" /></label>
          <button className="btn secondary">发出邀请</button>
        </form>}
      </section>}
    </>}
  </fieldset>
}
