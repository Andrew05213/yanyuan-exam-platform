'use client'
import { useEffect, useRef, useState } from 'react'
import { researchRequest, researchActive, researchSession } from '../../lib/research-session'
import { planBook, chapterVersion, maxBook, partSize } from '../../lib/humanities/chapters'
import { textDigest } from '../../lib/humanities/parallel-bundle'
import { verifyReceipt } from './save-receipt'
import type { DocumentResponse } from './text-state'
import { sourceLink } from './links'
import { request, download, type Listed } from './parallel-client'
type Meta = {
  title: string
  fileId: string
  filename: string
  format: string
  author: string
  source: string
  translator: string
  tags: string
  domainEntity: string
  language: string
  noteIds?: string[]
}
type Snapshot = {
  id: string
  revision: number
  requestId: string
  body: string
  metadata: Meta & { rights?: string }
  action: 'save' | 'volumes'
  version: number
  digest: string
  parts: string[]
  confirm: true
}
type Plan = Awaited<ReturnType<typeof planBook>>
type Preview = {
  body: string
  id: string
  revision: number
  index: Plan
  rights: string
}
type Props = {
  id: string
  revision: number
  meta: Meta
  body: string
  file: File | null
  act: (label: string, fn: () => Promise<string | void>) => void
  complete: (key: string, revision: number) => Promise<void>
}
const restore = (raw: string): Snapshot | null => {
  try {
    const op = JSON.parse(raw)
    if (
      !op ||
      !['save', 'volumes'].includes(op.action) ||
      !op.metadata ||
      typeof op.metadata.title !== 'string' ||
      typeof op.body !== 'string' ||
      typeof op.digest !== 'string' ||
      !Array.isArray(op.parts) ||
      !op.parts.every((digest: unknown) => typeof digest === 'string') ||
      !Number.isSafeInteger(op.revision) ||
      typeof op.id !== 'string' ||
      typeof op.requestId !== 'string'
    )
      return null
    return op
  } catch {
    return null
  }
}
export function SaveMaterial({ id, revision, meta, body, file, act, complete }: Props) {
  const [preview, show] = useState<Preview>()
  // A plan is valid only for the exact source reviewed, including after an async preview.
  const current = preview?.body === body && preview.id === id && preview.revision === revision
    ? preview
    : undefined
  if (preview && !current) show(undefined)
  const index = current?.index
  const rights = current?.rights ?? ''
  const [pending, preserve] = useState(''),
    [name, bind] = useState('')
  const [problem, fail] = useState(''),
    [warning, warn] = useState('')
  const [next, showRemote] = useState<{ title: string; revision: number; body: string; id: string }>()
  const sending = useRef(false)
  const multi = body.length > partSize
  const local = pending ? restore(pending) : null
  useEffect(() => {
    let alive = true
    void researchSession()
      .then((session) => {
        if (!alive || !session.authenticated || !session.userId) return
        const k = 'hezhi-intake:' + encodeURIComponent(session.userId) + ':pending'
        bind(k)
        try {
          preserve(sessionStorage.getItem(k) || '')
        } catch {
          warn('此设备无法保存恢复副本。保存完成前请保留页面。')
        }
      })
      .catch(() => {
        if (alive) fail('请重新核实登录状态。')
      })
    return () => {
      alive = false
    }
  }, [])
  const release = () => {
    if (!researchActive()) return
    try {
      sessionStorage.removeItem(name)
    } catch {}
    preserve('')
    fail('')
    showRemote(undefined)
  }
  function lock(label: string, fn: () => Promise<string | void>) {
    if (sending.current || !researchActive()) return
    sending.current = true
    fail('')
    act(label, async () => {
      try {
        return await fn()
      } catch (e) {
        fail((e as Error).message)
        throw e
      } finally {
        sending.current = false
      }
    })
  }
  async function deliver(op: Snapshot) {
    if (!name || !researchActive()) throw Error('账户状态已变化。')
    if ((await textDigest(op.body)) !== op.digest) throw Error('本机原文与待确认摘要不同，请先导出核对。')
    if (!researchActive()) return
    const raw = JSON.stringify(op)
    try {
      sessionStorage.setItem(name, raw)
    } catch {
      warn('此设备无法保存恢复副本，回执确认前请保留页面。')
    }
    preserve(raw)
    const book = op.action === 'volumes'
    let saved: unknown
    try {
      saved = await request(book ? '?mode=volumes' : '', op)
    } catch (e) {
      if (!book && researchActive())
        try {
          const latest = (await request<Listed[]>()).find(
            (x) => x.text_id === op.id,
          )
          if (latest) {
            const record = await request<DocumentResponse>(
              '?' + new URLSearchParams({ id: op.id, revision: String(latest.revision) }),
            )
            showRemote({
              id: op.id,
              title: record.doc.metadata.title,
              body: record.doc.body,
              revision: latest.revision,
            })
          }
        } catch {}
      throw e
    }
    if (!researchActive()) return
    const ref = verifyReceipt(saved, op)
    await complete(ref.id, ref.revision)
    release()
    return book
      ? '整组已核对并保存，共 ' + op.parts.length + ' 卷。'
      : ref.latest && ref.latest > ref.revision
        ? '已确认保存为 v' + ref.revision + '，另有 v' + ref.latest + '，请核对后再编辑。'
        : '已确认保存 v' + ref.revision + '。'
  }
  async function save() {
    if (!body.trim() || body.length > maxBook)
      throw Error('请输入有效原文。一次最多 256,000 个 UTF-16 码元。')
    if (!meta.title.trim() || !meta.source.trim()) throw Error('请填写资料标题与来源。')
    if (multi && (!index || !rights.trim() || meta.language === 'und' || meta.title.length > 150))
      throw Error('请检查分卷预览、语种、使用权限和标题长度。')
    if (multi && !window.confirm('将所示分卷另存为本人私有资料？已有资料和原件保持不变。')) return
    let metadata = meta
    if (file) {
      const r = await researchRequest('/api/humanities?mode=original', {
        method: 'POST',
        headers: { 'X-File-Name': encodeURIComponent(file.name) },
        body: file,
      })
      const saved = await r.json<{ id?: unknown; error?: unknown; filename?: unknown }>()
      if (!r.ok || typeof saved?.id !== 'string' || !saved.id)
        throw Error(typeof saved?.error === 'string' ? saved.error : '原文件回执未能核对，保留页面后可重试。')
      const filename = typeof saved.filename === 'string' && saved.filename ? saved.filename : file.name
      metadata = { ...metadata, fileId: saved.id, filename }
    }
    return deliver({
      id: id || crypto.randomUUID(),
      revision,
      body,
      metadata: multi ? { ...metadata, rights } : metadata,
      action: multi ? 'volumes' : 'save',
      confirm: true,
      version: chapterVersion,
      digest: await textDigest(body),
      parts: index?.parts.map((p) => p.digest) ?? [],
      requestId: crypto.randomUUID(),
    })
  }
  if (pending)
    return (
      <div className="dh-recovery" data-dh-pending>
        <h3>原文保存待确认</h3>
        <p>重试只会核对上次提交。放弃副本前建议导出，已保存的原件不受影响。</p>
        {local ? (
          <details>
            <summary>
              本机 · {local.metadata.title} · {local.body.length} 码元
            </summary>
            <p className="dh-verbatim">{local.body}</p>
          </details>
        ) : (
          <p role="alert">本机记录无法读取，请先备份。</p>
        )}
        {next && (
          <details>
            <summary>
              资料库 · {next.title} · v{next.revision}
            </summary>
            <p className="dh-verbatim">{next.body}</p>
            <a href={sourceLink(next.id, next.revision)} target="_blank" rel="noopener noreferrer">
              另开页面核对已保存版本
            </a>
          </details>
        )}
        {local && (
          <button
            type="button"
            data-retry-original
            onClick={() => lock('核对保存结果', () => deliver(local))}
          >
            重试原请求
          </button>
        )}
        <button type="button" onClick={() => download('待确认原文', pending)}>
          导出本机副本
        </button>
        {local?.action === 'save' && next && (
          <button
            type="button"
            data-fork-original
            onClick={() => {
              if (confirm('把上次提交的内容保存为独立文本？两个版本都会保留。'))
                lock('另存副本', () =>
                  deliver({ ...local, id: crypto.randomUUID(), revision: 0, requestId: crypto.randomUUID() }),
                )
            }}
          >
            将本机版本另存为新文本
          </button>
        )}
        <button
          type="button"
          onClick={() => {
            if (confirm('仅清除此标签页待确认的副本？已保存的资料不受影响。')) release()
          }}
        >
          放弃待确认副本
        </button>
        {(problem || warning) && (
          <p role="alert">
            {problem} {warning}
          </p>
        )}
      </div>
    )
  return (
    <>
      <small>
        {body.length} / {multi ? maxBook : partSize} UTF-16 码元 · {meta.format}
      </small>
      {multi ? (
        <div data-volumes>
          <h3>分卷保存</h3>
          <p>
            各卷将作为独立的 v1
            保存。优先按章或换行切分，超长段落会注明接续。分卷资料共用来源、作者和语种。请确认标题不超过 150
            字。
          </p>
          {meta.noteIds?.length || meta.domainEntity ? (
            <p>已有笔记与实体关联保留在原资料，不自动复制到新卷。</p>
          ) : null}
          <button
            type="button"
            data-preview-volumes
            onClick={() =>
              lock('分卷预览', async () => {
                show({ body, id, revision, index: await planBook(body), rights: '' })
              })
            }
          >
            核对分卷
          </button>
          {current && index && (
            <>
              <p>
                可完整拼回 · {index.parts.length} 卷 · 正文摘要 {index.digest}
              </p>
              {index.parts.map((p) => (
                <details key={p.ordinal}>
                  <summary>
                    第 {p.ordinal} 卷 · [{p.start}, {p.end}) {p.continued ? ' · 接续上段' : ''}
                  </summary>
                  <p className="dh-verbatim">{p.body}</p>
                </details>
              ))}
              <label>
                来源授权与使用范围
                <input
                  data-volume-rights
                  value={rights}
                  maxLength={500}
                  onChange={(e) => show({ ...current, rights: e.target.value })}
                />
              </label>
              <button
                type="button"
                data-save-volumes
                disabled={!name || !rights.trim()}
                onClick={() => lock('保存各卷', save)}
              >
                确认分卷另存
              </button>
            </>
          )}
        </div>
      ) : (
        <button type="button" data-save-original disabled={!name} onClick={() => lock('保存资料', save)}>
          保存到我的阅读资料
        </button>
      )}
      {(problem || warning) && (
        <p role="alert">
          {problem} {warning}
        </p>
      )}
    </>
  )
}
