'use client'
import { useState } from 'react'
import { sourceLink, graphLink } from './links'
import { roles, modeText, decisions, download, resourceLink, request } from './parallel-client'
import { passages, languages } from '../../lib/humanities/statistics'
import { methodNotes, checkReadingBundle, type ReadingBundle } from '../../lib/humanities/parallel-bundle'
import { type ReadingText, type ParallelReading } from '../../lib/humanities/parallel'
import { ProjectEvidence } from './project-evidence'
import { ProjectLink } from '../literature/atlas/project-link'

export type Receipt = { id: string; created_at: string; result: { reading: ParallelReading; digest: string } }
export function Recheck() {
  const [error, fail] = useState(''),
    [file, read] = useState<ReadingBundle>()
  const [busy, wait] = useState(false)
  async function verify(input: File) {
    wait(true)
    fail('')
    read(undefined)
    try {
      if (!input.size || input.size > 5000000) throw Error()
      read(await checkReadingBundle(JSON.parse(await input.text())))
    } catch {
      fail('无法核验。请检查方法版本、文件是否完整及是否被改写。')
    } finally {
      wait(false)
    }
  }
  return (
    <details data-recheck>
      <summary>在此设备复算 JSON 文件</summary>
      <p>
        核对输入、引文与统计。文件仅在当前浏览器内读取，无需上传。校验值用于核对文件内容，不能证明作者身份或解释正确。
      </p>
      <label>
        选择本人保管的复现包
        <input
          aria-label="选取复现包"
          type="file"
          accept=".json"
          disabled={busy}
          onChange={(e) => {
            const input = e.target.files?.[0]
            e.target.value = ''
            if (input) void verify(input)
          }}
        />
      </label>
      {error && <p role="alert">{error}</p>}
      {file && (
        <div data-local-result role="status">
          <p>
            复算一致 · {file.reading.protocol.workTitle} · {file.reading.protocol.groups.length} 组 ·{' '}
            {file.reading.evidence.length} 条引文
          </p>
          {file.reading.documents.map((d, i) => (
            <p key={i}>
              v{d.revision} {d.title} · {d.measured} 段 ·{' '}
              {d.metrics.map((m) => m.term + ' ' + m.count + ' 次').join('，')}
            </p>
          ))}
          <p className="pr-locator">校验值 {file.checksum}</p>
          <button type="button" onClick={() => read(undefined)}>
            关闭复算结果
          </button>
        </div>
      )}
    </details>
  )
}

export function ReadingReport({
  record,
  docs,
  restart,
}: {
  record: Receipt
  docs: ReadingText[]
  restart: () => void
}) {
  const { reading, digest } = record.result
  const p = reading.protocol
  const [consent, approve] = useState(false),
    [busy, wait] = useState(false),
    [status, say] = useState('')
  async function submit() {
    if (busy || !consent) return
    wait(true)
    say('正在重新核验当前权限和全部版本…')
    try {
      const bundle = await checkReadingBundle(
        await request('', { action: 'comparisonExport', run: record.id, confirm: true }),
      )
      if (
        bundle.run !== record.id ||
        bundle.createdAt !== record.created_at ||
        JSON.stringify(bundle.reading) !== JSON.stringify(reading)
      )
        throw Error('当前原件与报告不一致，已停止导出。')
      download('和知-对读-' + record.id, JSON.stringify(bundle))
      say('复算一致。已向浏览器发出文件下载请求。')
      approve(false)
    } catch (error) {
      say((error as Error).message)
    } finally {
      wait(false)
    }
  }
  const sections = docs.map((d) => passages(d.body))
  return (
    <div data-parallel-report>
      <header className="pr-lead">
        <small>
          {modeText[p.mode]} · {record.created_at}
        </small>
        <h1 tabIndex={-1}>{p.workTitle}</h1>
        <h2>{p.question}</h2>
        {p.hypothesis && <p>初步假设 · {p.hypothesis}</p>}
        <p>选材理由 · {p.selection}</p>
        <p>研究限制 · {p.limits || '记录者未补充'}</p>
      </header>
      <div className="pr-bar">
        <a href="#pr-evidence">引文与判断</a>
        <a href="#pr-measures">统计</a>
        <a href="#pr-share">复算与归档</a>
        <a href={graphLink('dh_analysis', record.id)}>私人图谱</a>
        <button data-reuse type="button" onClick={restart}>
          以此为基础另存一份
        </button>
      </div>
      <h2>版本与对读 · {p.groups.length} 组</h2>
      {reading.documents.map((d, i) => (
        <details key={i}>
          <summary>
            {i ? '对照 ' + i : '原文'} · {d.title} · {languages[d.language]} · v{d.revision}
          </summary>
          <p>{[d.author, d.translator, d.source].filter(Boolean).join(' · ')}</p>
          <p>{d.edition?.rights || '个人资料，仅在允许的范围内使用。'}</p>
          <p className="pr-locator">版本摘要 {d.digest}</p>
          <a href={sourceLink(d.id, d.revision)}>打开这一修订</a>
        </details>
      ))}
      {reading.status.map((side, i) => (
        <p key={i}>
          对照 {i + 1} ·{' '}
          {Object.keys(decisions)
            .map((k) => {
              const key = k as keyof typeof decisions
              return decisions[key] + ' ' + side[key]
            })
            .join(' · ')}
        </p>
      ))}
      {p.groups.map((group, i) => (
        <section key={i} data-saved-group={i}>
          <h3>第 {i + 1} 组</h3>
          <div
            className="pr-grid"
            style={
              docs.length === 3
                ? { gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,16rem),1fr))' }
                : undefined
            }
          >
            {docs.map((d, j) => {
              const other = j === 1 ? group.first : j === 2 ? group.second : undefined
              const ids = other ? other.ids : group.source
              return (
                <article key={j} className="pr-card">
                  <b>
                    {d.metadata.title} · v{d.revision}
                  </b>{' '}
                  {other && <span className="pr-tag">{decisions[other.state]}</span>}
                  {!ids.length && <p>本组未选此侧的段落。</p>}
                  {ids.map((id) => (
                    <div key={id}>
                      <a href={sourceLink(d.id, d.revision, id)}>{id} · 原段</a>
                      <p className="pr-body" lang={d.metadata.language}>
                        {sections[j][Number(id.slice(1)) - 1]?.text}
                      </p>
                    </div>
                  ))}
                </article>
              )
            })}
          </div>
          {group.note && <p>说明 · {group.note}</p>}
        </section>
      ))}
      <section id="pr-evidence">
        <h2>引文与判断</h2>
        {!reading.evidence.length && <p>此记录没有选定引文。</p>}
        {reading.evidence.map((item, i) => (
          <article key={i} className="pr-card" data-record-quote>
            <small>
              {roles[item.role]} · {docs[item.side].metadata.title} · v{item.revision}
            </small>
            <blockquote>
              {item.prefix}
              <mark>{item.quote}</mark>
              {item.suffix}
            </blockquote>
            <p>{item.comment}</p>
            <a data-quote-href href={resourceLink(item, item)}>
              返回 {item.passage} · [{item.start}, {item.end})
            </a>
          </article>
        ))}
        {p.note && <p>阶段记录 · {p.note}</p>}
      </section>
      <section id="pr-measures">
        <h2>逐字统计 · {p.scope === 'whole' ? '保存文本全文' : '本次所选段落'}</h2>
        {reading.documents.map((d, i) => (
          <article key={i}>
            <h3>
              {d.title} · v{d.revision}
            </h3>
            <p>
              原件 {d.paragraphCount} 段，分组 {d.selected} 段，实际统计 {d.measured} 段 · {d.characters}{' '}
              个码点
            </p>
            {d.metrics.map((m) => (
              <details key={m.term}>
                <summary>
                  {m.term} · {m.count} 次
                </summary>
                {m.truncated && <p>列出前 20 处，次数含全部命中。</p>}
                <div className="pr-bar">
                  {m.hits.map((hit) => (
                    <a
                      key={hit.start}
                      href={resourceLink(
                        { ...hit, side: i, quote: m.term, role: 'background', comment: '' },
                        d,
                      )}
                    >
                      {hit.passage} · {hit.start}
                    </a>
                  ))}
                </div>
              </details>
            ))}
          </article>
        ))}
        <h3>方法和边界 · {reading.algorithm}</h3>
        <ul>
          {methodNotes.map((x) => (
            <li key={x}>{x}</li>
          ))}
        </ul>
        <p className="pr-locator">
          运行编号 {record.id}
          <br />
          结果摘要 {digest}
        </p>
      </section>
      <section id="pr-share">
        <h2>复算与归档</h2>
        <p>
          此记录仅本人可见。复现包含每份选定资料的完整正文、书目和你的批注，复制文件会同时复制这些私人内容。
        </p>
        <label>
          <input
            data-export-consent
            type="checkbox"
            checked={consent}
            disabled={busy}
            onChange={(e) => approve(e.target.checked)}
          />{' '}
          我已核对用途与权限，确认导出完整材料并自行保管
        </label>
        <button
          type="button"
          className="main-action"
          data-download
          disabled={!consent || busy}
          onClick={submit}
        >
          复核来源并下载 JSON
        </button>
        <p role="status">{status}</p>
        <Recheck />
        <ProjectEvidence record={record}/>
        <details>
          <summary>关联到我的研究项目</summary>
          <ProjectLink
            source={{ kind: 'analysis', id: record.id }}
            records={[]}
            entity={{ id: record.id, name: p.workTitle }}
          />
        </details>
      </section>
    </div>
  )
}
