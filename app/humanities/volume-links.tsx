'use client'
import { useState } from 'react'
import { researchActive } from '../../lib/research-session'
import { textDigest } from '../../lib/humanities/parallel-bundle'
import { request } from './parallel-client'
import { sourceLink } from './links'
export type Volume = {
  stem: string
  ordinal: number
  count: number
  start: number
  end: number
  digest: string
  continued: boolean
  title: string
}
export function VolumeLinks({ id, volume, rights }: { id: string; volume: Volume; rights?: string }) {
  const [message, say] = useState(''),
    [busy, lock] = useState(false)
  async function submit() {
    if (
      busy ||
      !confirm('核验并导出本组全部 v1 原文字段？下载文件将包含每一卷的完整文字，请按使用权限妥善保管。')
    )
      return
    say('核对中…')
    lock(true)
    try {
      const data = await request<{ body: string; items: unknown[]; digest: string }>('', {
        id,
        action: 'exportVolumes',
        confirm: true,
      })
      if (
        !researchActive() ||
        typeof data.body !== 'string' ||
        !Array.isArray(data.items) ||
        (await textDigest(data.body)) !== volume.digest ||
        data.digest !== volume.digest ||
        data.items.length !== volume.count
      )
        throw Error('完整性校验失败。')
      if (!researchActive()) return
      const a = document.createElement('a')
      const url = URL.createObjectURL(new Blob([data.body], { type: 'text/plain;charset=utf-8' }))
      a.href = url
      a.download = '分卷合订-' + volume.stem + '.txt'
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 30000)
      say('已核对全部分卷，原文摘要一致。浏览器将下载 UTF-8 文本。')
    } catch (e) {
      say((e as Error).message + ' 未导出不完整的合订文本。')
    } finally {
      lock(false)
    }
  }
  return (
    <section data-volume-index>
      <h3>{volume.title} · v1 原始分卷</h3>
      <p>
        第 {volume.ordinal} / {volume.count} 卷 · [{volume.start}, {volume.end}){' '}
        {volume.continued ? '接续前卷末段' : ''}
      </p>
      <p>{rights}</p>
      <nav aria-label="原始分卷目录" className="dh-section-links">
        {Array.from({ length: volume.count }, (_, i) => (
          <a
            key={i}
            href={sourceLink(volume.stem + '-' + String(i + 1).padStart(3, '0'), 1)}
            aria-current={i + 1 === volume.ordinal ? 'page' : undefined}
          >
            第 {i + 1} 卷
          </a>
        ))}
      </nav>
      <button type="button" data-export-volumes disabled={busy} onClick={submit}>
        核对并导出合订原文
      </button>
      <p role="status">{message}</p>
    </section>
  )
}
