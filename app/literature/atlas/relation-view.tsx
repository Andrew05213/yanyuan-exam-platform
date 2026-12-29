'use client'
import { WorkspaceLink } from "../../../components/workspace-links";
import { useState } from 'react'
import { researchRequest, researchActive } from '../../../lib/research-session'
import {
  editionLinks,
  provenance,
  recordHref,
  traceDates,
  traceText,
  walk,
  type DocumentedRelation as Edge,
} from './relation-evidence'
import './relation-evidence.css'

export function EditionLinks({ ids }: { ids: string[] }) {
  const links = editionLinks(ids)
  if (!links.length) return null
  return (
    <nav className="relation-editions" aria-label="可查版本">
      {links.map((l) => (
        <a key={l.href} href={l.href} data-related-edition>
          {l.label}
        </a>
      ))}
    </nav>
  )
}

export function RelationEvidence({ edge, permalink = true }: { edge: Edge; permalink?: boolean }) {
  const source = edge.citation,
    scope = provenance(edge),
    dates = traceDates(edge)
  return (
    <div className="relation-source" data-relation-kind={scope.kind}>
      <p>
        <strong>{scope.kind}</strong> · {edge.status}
      </p>
      {edge.definition && <p>{edge.definition}</p>}
      <p>{edge.evidence}</p>
      <dl>
        <div>
          <dt>关系年代</dt>
          <dd>{dates.event}</dd>
        </div>
        <div>
          <dt>出处年代</dt>
          <dd>{dates.source}</dd>
        </div>
      </dl>
      <p>
        <a href={source.url} rel="noreferrer" target="_blank">
          {source.publisher} · {source.title}
        </a>
      </p>
      <p>
        {[source.editor !== source.publisher ? source.editor : '', source.version]
          .filter(Boolean)
          .join(' · ')}
      </p>
      <p data-relation-locator>{edge.locator || source.locator}</p>
      {source.accessedAt && <p>查阅记录 · {source.accessedAt}</p>}
      {edge.referenceUrl && (
        <p>
          <a href={edge.referenceUrl} rel="noreferrer" target="_blank">
            查看原始记录
          </a>
        </p>
      )}
      {source.licenseUrl && (
        <a href={source.licenseUrl} rel="noreferrer" target="_blank">
          {source.license}
        </a>
      )}
      <p className="relation-scope">{scope.limit}</p>
      {permalink && (
        <a data-relation-record href={recordHref(edge)}>
          定位此条记录并记入项目 →
        </a>
      )}
      <EditionLinks ids={[edge.from, edge.to]} />
    </div>
  )
}

export function PathReview({ start, end, edges }: { start: string; end: string; edges: Edge[] }) {
  const steps = walk(start, edges, end)
  return (
    <div className="relation-trace" data-relation-trace>
      <strong>沿途核对 · {steps.length} 条关系</strong>
      <p>按查阅顺序排列。逆向查阅时保留原始箭头，路径连通不能证明影响。</p>
      <ol>
        {steps.map(({ edge, back }) => (
          <li key={recordHref(edge)}>
            <span data-walk={back ? 'back' : 'forward'}>
              {back ? '逆向查阅' : '顺向查阅'} · {provenance(edge).kind}
            </span>
            <a href={recordHref(edge)}>
              {edge.left.name} — {edge.type} → {edge.right.name}
            </a>
          </li>
        ))}
      </ol>
      <TraceNote
        key={start + '|' + steps.map((s) => recordHref(s.edge)).join('|')}
        records={edges}
        start={start}
        end={end}
      />
    </div>
  )
}

type Project = {
  id: string
  title: string
  status: string
  role: string
  revision: number
  links?: { id: string; folder: string }[]
}
async function projectRead<T>(q = '') {
  const response = await researchRequest('/api/research-projects' + q, { cache: 'no-store' })
  if (!response.ok) throw Error('请登录并核对项目访问权限。')
  return response.json<T>()
}

async function noteId(project: string, content: string) {
  const bytes = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(JSON.stringify([project, content])),
  )
  return 'note_trace_' + Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, '0')).join('')
}

export function TraceNote({
  records,
  start = records[0]?.from,
  end = records[records.length - 1]?.to,
}: {
  records: Edge[]
  start?: string
  end?: string
}) {
  const [options, setOptions] = useState<Project[]>([]),
    [busy, wait] = useState(false)
  const [message, notify] = useState(''),
    [note, identified] = useState(''),
    [linked, linkedTo] = useState('')
  const [preview, show] = useState('')
  async function act(fn: () => Promise<void>) {
    if (busy) return
    wait(true)
    notify('')
    try {
      await fn()
    } catch (e) {
      notify((e as Error).message)
    } finally {
      wait(false)
    }
  }
  async function list() {
    const { projects } = await projectRead<{ projects: Project[] }>()
    const mine = projects.filter((p) => p.role === 'owner' && p.status === 'active')
    setOptions(mine)
    notify(mine.length ? '选好项目后预览笔记。' : '还没有本人拥有的进行中项目。')
  }
  async function save(id: string, content: string) {
    const { project } = await projectRead<{ project: Project }>('?id=' + encodeURIComponent(id))
    if (project.id !== id || project.role !== 'owner' || project.status !== 'active')
      throw Error('该项目已无法编辑。')
    const key = await noteId(id, content)
    const first = records[0],
      last = records[records.length - 1]
    const title = Array.from(
      '关系核对 · ' +
        (first.from === start ? first.left : first.right).name +
        ' 与 ' +
        (last.to === end ? last.right : last.left).name,
    )
      .slice(0, 92)
      .join('')
    const headers = { 'Content-Type': 'application/json' }
    const response = await researchRequest('/api/literature/entries', {
      method: 'PUT',
      headers,
      body: JSON.stringify({ id: key, title, content, revision: 0, status: '在读' }),
    })
    if (!response.ok) {
      const existing =
        response.status === 409
          ? (
              await response.json<{
                current?: { id: string; title: string; content: string; folder: string }
              }>()
            ).current
          : null
      if (
        !existing ||
        existing.id !== key ||
        existing.title !== title ||
        existing.content !== content ||
        existing.folder !== 'active'
      )
        throw Error('笔记未确认。请核对已有笔记或回收站，已保留原件。')
    }
    if (!researchActive()) return
    identified(key)
    if (!project.links?.some((l) => l.id === key && l.folder === 'active')) {
      const result = await researchRequest('/api/research-projects', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          id,
          revision: project.revision,
          action: 'link',
          noteId: key,
          requestId: key.slice(-64),
        }),
      })
      if (!result.ok) throw Error('笔记已保存，关联未确认。核对项目后可按原内容重试。')
    }
    if (researchActive()) {
      linkedTo(id)
      notify('已关联私人笔记。请回项目选择支持、反面或背景材料，再确认判断。')
    }
  }
  return (
    <details className="relation-save" data-trace-note>
      <summary>记录我的判断与反例</summary>
      <p>保存到本人笔记，并关联本人项目。引文和判断仅本人可见，暂不写入报告。</p>
      <button type="button" disabled={busy} onClick={() => void act(list)}>
        读取我的进行中项目
      </button>{' '}
      <WorkspaceLink to="projects">管理项目</WorkspaceLink>
      {options.length > 0 && (
        <form
          onChange={() => {
            show('')
            identified('')
            linkedTo('')
            notify('')
          }}
          onSubmit={(event) => {
            event.preventDefault()
            const d = new FormData(event.currentTarget)
            const field = (name: string) => String(d.get(name) || '').trim()
            if (!field('reason') || !field('limits')) {
              notify('请补充判断和反例或限制。')
              return
            }
            const content = traceText(records, field('role'), field('reason'), field('limits'), start)
            if (content !== preview) {
              show(content)
              return
            }
            void act(() => save(field('project'), content))
          }}
        >
          <fieldset disabled={busy || !!linked}>
            <legend>核对 {records.length} 条关系</legend>
            <label>
              保存到
              <select name="project" required defaultValue="">
                <option value="">选择项目</option>
                {options.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                  </option>
                ))}
              </select>
            </label>
            <label>
              材料用途
              <select name="role">
                <option>背景</option>
                <option>支持</option>
                <option>反驳</option>
              </select>
            </label>
            <label>
              我的判断
              <textarea name="reason" required rows={2} maxLength={1000} />
            </label>
            <label>
              反例、其他解释或材料限制
              <textarea name="limits" required rows={2} maxLength={1000} />
            </label>
            {preview && <pre data-trace-preview>{preview}</pre>}
            <button type="submit">{preview ? '确认保存私人笔记并关联' : '预览笔记与出处'}</button>
          </fieldset>
        </form>
      )}
      <p role="status">{busy ? '处理中…' : message}</p>
      {note && <a href={'/reading-notes#note/' + encodeURIComponent(note)}>打开笔记</a>}
      {linked && (
        <>
          {' '}
          ·{' '}
          <a data-trace-project href={'/?openProject=' + encodeURIComponent(linked) + '#projects'}>
            回到项目
          </a>
        </>
      )}
    </details>
  )
}
