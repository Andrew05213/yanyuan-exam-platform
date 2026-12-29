import { useEffect, useRef, useState, type RefObject } from 'react'
import type { Node as GraphNode } from '../../../lib/knowledge-graph/core.mjs'
import { isRecord, isList } from '../../../lib/value-guards'

type Preview = {
  destination: { host: string; model: string }
  input: { material: { title: string; source: string; excerpt: string }[] }
  nonce: string
  fingerprint: string
}
type Finding = { statement?: string; citations: string[]; limitations: string[] }
type Props = {
  node: GraphNode
  targets: GraphNode[]
  send(body: Record<string, unknown>, signal: AbortSignal): Promise<unknown>
  form: RefObject<HTMLFormElement | null>
}

function preview(value: unknown): value is Preview {
  return isRecord(value) && isRecord(value.destination) && typeof value.destination.host === 'string' &&
    typeof value.destination.model === 'string' && isRecord(value.input) && isList(value.input.material) &&
    value.input.material.every(row => isRecord(row) && typeof row.title === 'string' &&
      typeof row.source === 'string' && typeof row.excerpt === 'string') &&
    typeof value.nonce === 'string' && typeof value.fingerprint === 'string'
}
function result(value: unknown): Finding {
  if (!isRecord(value) || !isRecord(value.result) || !isList(value.result.findings) ||
      !isList(value.result.limitations) || !value.result.limitations.every(row => typeof row === 'string') ||
      !isList(value.sources)) throw Error('建议内容不完整。')
  const finding = value.result.findings[0]
  const limitations = value.result.limitations
  if (!finding) return { limitations, citations: [] }
  if (!isRecord(finding) || typeof finding.statement !== 'string' || !isList(finding.evidence))
    throw Error('建议缺少证据。')
  const rows = value.sources
  const citations = finding.evidence.map(item => {
    if (!isRecord(item) || typeof item.quote !== 'string') throw Error('引文内容不完整。')
    const source = rows.find(row => isRecord(row) && row.key === item.source)
    if (!isRecord(source) || typeof source.locator !== 'string') throw Error('引文定位不完整。')
    return [item.quote, source.locator].filter(Boolean).join(' · ')
  })
  return { statement: finding.statement, limitations, citations }
}
function entity(node: GraphNode): string {
  const parts: unknown = JSON.parse(node.id.slice(node.id.indexOf(':') + 1))
  if (!isList(parts) || typeof parts[0] !== 'string') throw Error('实体编号无效。')
  return parts[0]
}

export function Association({ node, targets, send, form }: Props) {
  const [right, choose] = useState(targets[0]?.id)
  const [ready, setReady] = useState<Preview>()
  const [report, setReport] = useState<Finding>()
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)
  const pending = useRef<AbortController | null>(null)
  useEffect(() => () => pending.current?.abort(), [])
  if (!targets.length) return null
  function reset() {
    setReady(undefined)
    setReport(undefined)
    setStatus('')
  }
  async function operate(approval?: Preview) {
    const other = targets.find(item => item.id === right)
    if (!other || pending.current) return
    const task = new AbortController()
    pending.current = task
    reset()
    setBusy(true)
    setStatus(approval ? '正在请求建议…' : '正在准备可发送资料…')
    try {
      const pair = { left: entity(node), right: entity(other) }
      const response = await send(approval ?
        { ...pair, action: 'association-suggest', nonce: approval.nonce, fingerprint: approval.fingerprint, confirm: true } :
        { ...pair, action: 'association-preview' }, task.signal)
      if (task.signal.aborted) return
      if (approval) setReport(result(response))
      else if (preview(response)) setReady(response)
      else throw Error('预览资料不完整，请重新预览。')
      setStatus('')
    } catch (error) {
      if (!task.signal.aborted) setStatus(error instanceof Error ? error.message : '建议暂时不可用。')
    } finally {
      pending.current = null
      setBusy(false)
    }
  }
  function copy() {
    const fields = form.current?.elements
    const target = fields?.namedItem('to')
    const relation = fields?.namedItem('relation')
    const note = fields?.namedItem('note')
    if (!report?.statement || !(target instanceof HTMLSelectElement) ||
        !(relation instanceof HTMLSelectElement) || !(note instanceof HTMLTextAreaElement)) return
    target.value = right
    relation.value = 'related_to'
    note.value = ['AI 草稿待审核 · ' + report.statement, ...report.citations].join('\n').slice(0, 1000)
    note.focus()
  }
  return <details><summary>请 AI 建议可核对的关系</summary>
    <label>从当前索引中选择对象<select disabled={busy} value={right}
      onChange={event => { reset(); choose(event.currentTarget.value) }}>
      {targets.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}
    </select></label>
    <button type="button" className="btn secondary" data-assoc-preview="" disabled={busy}
      onClick={() => void operate()}>预览公开目录资料</button>
    <div data-assoc-result="" role="status">
      {status}
      {ready && <>
        <p>将发送以下公开目录资料至 {ready.destination.host} · {ready.destination.model}。</p>
        <ul>{ready.input.material.map((row, index) => <li key={index}>
          {row.title} · {row.source}<br />{row.excerpt}
        </li>)}</ul>
        <button type="button" className="btn primary" onClick={() => void operate(ready)}>确认并请求建议</button>
      </>}
      {report && <>
        <p>{report.statement || '资料不足，暂无可审阅建议。'}</p>
        {report.citations.map((line, index) => <p key={index}>{line}</p>)}
        {report.statement && <button className="btn secondary" type="button" onClick={copy}>填入私人关系表单</button>}
        {report.limitations.map((line, index) => <p key={index}>{line}</p>)}
      </>}
    </div>
  </details>
}
