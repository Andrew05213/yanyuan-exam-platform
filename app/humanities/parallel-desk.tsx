'use client'
import { useEffect, useRef, useState } from 'react'
import { researchActive } from '../../lib/research-session'
import {
  type ReadingText,
  type Protocol,
  parallelReading,
  parallelMethod,
  pin,
} from '../../lib/humanities/parallel'
import { computeReading, readingDigest } from '../../lib/humanities/parallel-bundle'
import { ReadingSetup } from './parallel-setup'
import { ReadingReport, Recheck, type Receipt } from './parallel-report'
import { Segments } from './parallel-groups'
import {
  request,
  tabKey,
  modeText,
  restoreDocs,
  fresh,
  download,
  type Draft,
  type Listed,
} from './parallel-client'
import { enterParallelDesk } from './links'
import './parallel.css'

type Editor = { draft: Draft; docs: ReadingText[] }
type Result = { report: Receipt; docs: ReadingText[] }
async function openReading(id: string) {
  const report = await request<Receipt>('?run=' + encodeURIComponent(id))
  const r = report.result.reading
  if (report.id !== id || r?.algorithm !== parallelMethod) throw Error('这个链接无法定位到一份版本对读记录。')
  const docs = await restoreDocs({ documents: r.documents, protocol: r.protocol, requestId: id.slice(4) })
  const fresh = await computeReading(docs, r.protocol)
  if ((await readingDigest(fresh)) !== report.result.digest || JSON.stringify(r) !== JSON.stringify(fresh))
    throw Error('版本或统计已变化，请先核对原件。')
  return { report, docs }
}

export default function ParallelDesk() {
  const [error, fail] = useState(''),
    [busy, wait] = useState(true),
    [list, fill] = useState<Listed[]>([])
  const [storageWarning, warn] = useState(''),
    [ready, enable] = useState(false)
  const [pending, ask] = useState('')
  const [editor, edit] = useState<Editor>()
  const [result, show] = useState<Result>()
  const key = useRef(''),
    saving = useRef(false)
  const [retry, again] = useState(0)
  const [terms, inputTerms] = useState('')
  const jump = () =>
    requestAnimationFrame(() => document.querySelector<HTMLElement>('[data-parallel] h1')?.focus())
  useEffect(() => {
    let live = true
    const run = new URLSearchParams(location.search).get('run')
    async function init() {
      const name = await tabKey()
      if (!live) return
      key.current = name
      if (run) {
        const opened = await openReading(run)
        if (live) show(opened)
      } else {
        const data = await request<Listed[]>()
        if (!live) return
        fill(data)
        try {
          ask(sessionStorage.getItem(name) || '')
        } catch {
          warn('当前标签页无法保留恢复副本。请在关闭前保存或导出。')
        }
      }
      if (live) enable(true)
    }
    void init()
      .catch((e) => {
        if (live) fail((e as Error).message)
      })
      .finally(() => {
        if (live) wait(false)
      })
    return () => {
      live = false
    }
  }, [retry])
  useEffect(() => {
    if (!editor || !storageWarning) return
    const prompt = (event: BeforeUnloadEvent) => {
      if (researchActive()) {
        event.preventDefault()
        event.returnValue = ''
      }
    }
    window.addEventListener('beforeunload', prompt)
    return () => window.removeEventListener('beforeunload', prompt)
  }, [editor, storageWarning])
  function store(draft: Draft) {
    if (!researchActive()) return
    try {
      sessionStorage.setItem(key.current, JSON.stringify(draft))
      warn('')
    } catch {
      warn('本次修改尚未保留到标签页。请在关闭前保存或导出。')
    }
  }
  function clear() {
    try {
      sessionStorage.removeItem(key.current)
    } catch {}
    ask('')
  }
  function start(docs: ReadingText[], draft: Draft) {
    if (!researchActive()) return
    show(undefined)
    ask('')
    inputTerms(draft.protocol.terms.join('\n'))
    edit({ docs, draft })
    store(draft)
    fail('')
    jump()
  }
  function change(fields: Partial<Protocol>) {
    if (!editor || saving.current || !researchActive()) return
    const draft = fresh(editor.draft, fields)
    edit({ ...editor, draft })
    store(draft)
    fail('')
  }
  async function resume() {
    wait(true)
    fail('')
    try {
      const draft: Draft = JSON.parse(pending)
      const docs = await restoreDocs(draft)
      // Drafts can be incomplete, but references must already be safe for rendering.
      if (
        !Array.isArray(draft.protocol.terms) ||
        draft.protocol.terms.some((t) => typeof t !== 'string') ||
        draft.protocol.groups.some((g) => !g || typeof g.note !== 'string') ||
        typeof draft.protocol.workTitle !== 'string' ||
        typeof draft.protocol.question !== 'string' ||
        typeof draft.protocol.selection !== 'string'
      )
        throw Error('草稿缺少词表。')
      parallelReading(docs, {
        ...draft.protocol,
        question: '草稿',
        workTitle: '草稿',
        selection: '草稿',
        terms: [],
        groups: draft.protocol.groups.map((g) => ({ ...g, note: '草稿核对' })),
      })
      start(docs, draft)
    } catch {
      fail('无法读取此草稿或其中的版本。请导出副本核对，原件仍保留。')
    } finally {
      wait(false)
    }
  }
  async function submit() {
    if (!editor || saving.current || !researchActive()) return
    const { docs, draft } = editor
    saving.current = true
    wait(true)
    fail('')
    try {
      const proposal = await computeReading(docs, draft.protocol)
      const digest = await readingDigest(proposal)
      const data = await request<{ run: string; digest: string }>('', {
        action: 'comparisonSave',
        ...pin(docs[0]),
        ...draft,
      })
      if (data.run !== 'cmp-' + draft.requestId || data.digest !== digest)
        throw Error('回执与当前记录不符，请核对。')
      const verified = await openReading(data.run)
      if (!researchActive()) return
      if (verified.report.result.digest !== digest) throw Error('报告摘要与本次提交不符。')
      clear()
      edit(undefined)
      show(verified)
      history.replaceState(null, '', '/humanities?run=' + encodeURIComponent(data.run))
      jump()
    } catch (e) {
      fail((e as Error).message + ' 请保留本页，核对后不改内容重试。若已提交成功，改动后会另存一份。')
    } finally {
      saving.current = false
      wait(false)
    }
  }
  const p = editor?.draft.protocol
  return (
    <main className="parallel" data-parallel>
      <nav className="pr-bar" aria-label="版本研读">
        <a href="/literature">文学研究</a>
        <a href="/literature#editions">版本选段</a>
        <a href="/humanities#dh-archive">分析档案</a>
        {result && <a href="/humanities?parallel=1">建立新对读</a>}
      </nav>
      {!ready && busy && <p role="status">正在核验账户与版本…</p>}
      {error && !editor && <p role="alert">{error}</p>}
      {!ready && !busy && (
        <button
          type="button"
          onClick={() => {
            wait(true)
            fail('')
            again((n) => n + 1)
          }}
        >
          重新读取
        </button>
      )}
      {!ready && !busy && <Recheck />}
      {storageWarning && <p role="alert">{storageWarning}</p>}
      {ready && !editor && !result && (
        <>
          <Recheck />
          {pending ? (
            <section data-rescue className="pr-card">
              <h1>继续上次对读</h1>
              <p>本标签页中还有一份未确认的草稿。继续时会重新核对原件及每份修订。</p>
              <div className="pr-bar">
                <button type="button" data-resume className="main-action" disabled={busy} onClick={resume}>
                  核对版本并继续
                </button>
                <button type="button" onClick={() => download('对读草稿', pending)}>
                  导出本机草稿
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    if (confirm('仅清除此标签页的对读草稿？已保存记录不受影响。')) {
                      clear()
                      fail('')
                    }
                  }}
                >
                  放弃草稿
                </button>
              </div>
            </section>
          ) : (
            <ReadingSetup list={list} start={start} />
          )}
        </>
      )}
      {result && (
        <ReadingReport
          docs={result.docs}
          record={result.report}
          restart={() => {
            if (!researchActive()) return
            try {
              if (sessionStorage.getItem(key.current)) {
                fail('当前标签页另有未确认的对读，请先通过“建立新对读”核对。')
                return
              }
            } catch {
              fail('无法核对本机待确认记录。')
              return
            }
            history.replaceState(null, '', '/humanities?parallel=1')
            start(result.docs, {
              documents: result.docs.map(pin),
              protocol: result.report.result.reading.protocol,
              requestId: crypto.randomUUID(),
            })
          }}
        />
      )}
      {editor && p && (
        <div data-parallel-editor>
          <h1 tabIndex={-1}>{modeText[p.mode]}</h1>
          <p className="pr-notice" role="status">
            {storageWarning ? '仅页面内保留' : '草稿仅在此标签页恢复，关闭或换号前请保存。'}
          </p>
          <fieldset disabled={busy}>
            <legend>研究问题</legend>
            <label>
              作品或课题
              <input
                maxLength={180}
                value={p.workTitle}
                onChange={(e) => change({ workTitle: e.target.value })}
              />
            </label>
            <label>
              我想追问什么
              <textarea
                required
                maxLength={600}
                rows={2}
                data-question
                value={p.question}
                onChange={(e) => change({ question: e.target.value })}
              />
            </label>
            <div className="pr-grid">
              <label>
                初步假设（可选）
                <textarea
                  rows={2}
                  maxLength={1000}
                  value={p.hypothesis}
                  onChange={(e) => change({ hypothesis: e.target.value })}
                />
              </label>
              <label>
                为何选择这几份材料
                <textarea
                  rows={2}
                  required
                  maxLength={1000}
                  data-selection
                  value={p.selection}
                  onChange={(e) => change({ selection: e.target.value })}
                />
              </label>
            </div>
            <Segments docs={editor.docs} p={p} update={change} />
            <h2>方法与记录</h2>
            <label>
              逐字检索 · 每行一项，最多 12 项
              <textarea
                rows={3}
                data-terms
                value={terms}
                onChange={(e) => {
                  inputTerms(e.target.value)
                  change({ terms: e.target.value.split('\n').filter((x) => x.trim()) })
                }}
              />
            </label>
            <label>
              统计范围
              <select
                data-scope
                value={p.scope}
                onChange={(e) => change({ scope: e.target.value as Protocol['scope'] })}
              >
                <option value="selected">分组内全部段落（含建议）</option>
                <option value="whole">当前各份资料全文</option>
              </select>
            </label>
            <small>逐段从左向右，不跨段，不重叠，不转换字形。不同语言的次数不直接表示同义或影响。</small>
            <label>
              材料和方法的限制
              <textarea
                data-limits
                rows={2}
                maxLength={1200}
                value={p.limits}
                onChange={(e) => change({ limits: e.target.value })}
              />
            </label>
            <label>
              阶段记录
              <textarea
                data-note
                rows={4}
                maxLength={4000}
                value={p.note}
                onChange={(e) => change({ note: e.target.value })}
              />
            </label>
            <p>保存到本人资料库。只记录选定的版本、方法、判断和结果，不会自动发布或请求模型。</p>
            {error && <p role="alert">{error}</p>}
            <div className="pr-bar">
              <button type="button" className="main-action" data-save-reading onClick={submit}>
                {busy ? '正在复核…' : '保存并核验对读'}
              </button>
              <button type="button" onClick={() => download('对读草稿', JSON.stringify(editor.draft))}>
                导出草稿
              </button>
              <button
                type="button"
                onClick={() => {
                  if (confirm('确认清除此草稿并重新选材？已保存的报告将保留。')) {
                    clear()
                    enterParallelDesk()
                  }
                }}
              >
                重新选材
              </button>
            </div>
          </fieldset>
        </div>
      )}
    </main>
  )
}
