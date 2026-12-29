'use client'
import { WorkspaceLink } from "../../components/workspace-links";
import { useRef, useState } from 'react'
import { researchRequest, researchActive } from '../../lib/research-session'
import type { Receipt } from './parallel-report'
import { roles } from './parallel-client'

type Project = {
  id: string
  title: string
  role: string
  status: string
  question?: string
  revision: number
}
type Choice = { id: string; claim: string }
async function api<T>(query: string, body?: object) {
  const resp = await researchRequest(
    '/api/research-projects' + query,
    body
      ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
      : { cache: 'no-store' },
  )
  const data = await resp.json<T & { error?: string }>()
  if (!resp.ok || !researchActive()) throw Error(data.error || '项目已变化，请重新选择。')
  return data
}
export function ProjectEvidence({ record }: { record: Receipt }) {
  const { reading, digest } = record.result
  const [projects, list] = useState<Project[]>(),
    [selected, choose] = useState<Project>()
  const [hypotheses, show] = useState<Choice[]>([]),
    [hypothesis, pick] = useState(''),
    [claim, edit] = useState(reading.protocol.hypothesis)
  const [indexes, mark] = useState<number[]>([])
  const [error, fail] = useState(''),
    [busy, wait] = useState(false),
    [done, success] = useState('')
  const token = useRef({ key: '', op: '' })
  const run = async (fn: () => Promise<void>) => {
    wait(true)
    fail('')
    try {
      await fn()
    } catch (e) {
      fail((e as Error).message)
    } finally {
      wait(false)
    }
  }
  async function reload() {
    const values: Project[] = []
    let offset: number | null = 0
    do {
      const page: { projects: Project[]; next: number | null } = await api('?offset=' + offset)
      values.push(...page.projects.filter((p) => p.status === 'active' && p.role === 'owner'))
      offset = page.next
    } while (offset !== null && values.length < 50)
    list(values)
    choose(undefined)
    pick('')
  }
  async function select(id: string) {
    choose(undefined)
    pick('')
    if (!id) return
    const value = await api<{ project: Project; workbench: { bench: { hypotheses: Choice[] } } }>(
      '?id=' + encodeURIComponent(id),
    )
    if (value.project.role !== 'owner' || value.project.status !== 'active')
      throw Error('只能选择本人正在进行的研究项目。')
    show(value.workbench.bench.hypotheses)
    choose(value.project)
  }
  const allowed = !!selected && !!(hypothesis || claim.trim()) && indexes.length > 0 && indexes.length <= 12
  async function attach() {
    if (!allowed || !selected) return
    const body = {
      action: 'bench-from-reading',
      run: record.id,
      digest,
      confirm: true,
      indexes,
      id: selected.id,
      revision: selected.revision,
      ...(hypothesis ? { hypothesis } : { claim }),
    }
    const key = JSON.stringify(body)
    if (token.current.key !== key) token.current = { key, op: crypto.randomUUID() }
    await api('', { ...body, requestId: token.current.op })
    success(selected.id)
  }
  if (!reading.evidence.length) return null
  return (
    <details data-to-project>
      <summary>把选中的引文加入项目判断</summary>
      <p>仅本人可见。每条引文会带上你选定的位置、用途、评语和对读记录链接。需在项目内重新确认判断。</p>
      {done ? (
        <p role="status">
          已登记。
          <a data-proof-link href={'/#projects/' + done}>
            核对项目证据
          </a>
        </p>
      ) : (
        <fieldset disabled={busy}>
          <legend>选择证据和研究问题</legend>
          {reading.evidence.map((item, i) => (
            <label key={i}>
              <input
                type="checkbox"
                data-keep-quote={i}
                checked={indexes.includes(i)}
                onChange={(e) => mark(e.target.checked ? [...indexes, i] : indexes.filter((j) => j !== i))}
              />
              {roles[item.role]} · {reading.documents[item.side].title} · v{item.revision} · {item.passage} ·{' '}
              {item.start}–{item.end} 「{item.quote}」
            </label>
          ))}
          <button type="button" data-project-load onClick={() => void run(reload)}>
            {projects ? '刷新项目列表' : '选择研究项目'}
          </button>
          {projects &&
            (projects.length ? (
              <label>
                我的项目
                <select
                  data-proof-project
                  value={selected?.id || ''}
                  onChange={(e) => void run(() => select(e.target.value))}
                >
                  <option value="">请选择</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title} · {p.question || '待补充问题'}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <p>
                请先<WorkspaceLink to="projects">创建项目</WorkspaceLink>，或使用下方的关联入口。
              </p>
            ))}
          {selected && (
            <>
              <label>
                登记到哪项判断
                <select value={hypothesis} onChange={(e) => pick(e.target.value)}>
                  <option value="">新增初步判断</option>
                  {hypotheses.map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.claim}
                    </option>
                  ))}
                </select>
              </label>
              {!hypothesis && (
                <label>
                  初步判断
                  <textarea
                    data-proof-claim
                    rows={3}
                    value={claim}
                    maxLength={1000}
                    onChange={(e) => edit(e.target.value)}
                  />
                </label>
              )}
              {indexes.length > 12 && <p>每个判断最多可登记 12 条证据。</p>}
              <button
                data-proof-submit
                className="main-action"
                disabled={!allowed}
                type="button"
                onClick={() => void run(attach)}
              >
                确认向本人项目登记 {indexes.length} 条
              </button>
            </>
          )}
        </fieldset>
      )}
      {error && <p role="alert">{error}</p>}
    </details>
  )
}
