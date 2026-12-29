'use client'
import { useEffect, useState, type ReactNode } from 'react'
import { researchSession } from '@/lib/research-session'

const modules = [
  ['今日学习', '/#today'],
  ['保送备考', '/#admissions'],
  ['全球文学', '/literature'],
  ['数字人文', '/humanities'],
  ['研究工作台', '/#projects'],
  ['我的资料', '/#library-center'],
] as const

function loadAsset(path: string, kind: 'script' | 'link', name: string) {
  if (document.querySelector("[data-wachi-asset='" + name + "']")) return
  const asset = kind === 'script' ? document.createElement('script') : document.createElement('link')
  asset.dataset.wachiAsset = name
  if (asset instanceof HTMLScriptElement) asset.src = path
  else {
    asset.rel = 'stylesheet'
    asset.href = path
  }
  document.head.appendChild(asset)
}

export function WorkspaceChrome({
  section,
  children,
}: {
  section: 'literature' | 'notes' | 'humanities'
  children: ReactNode
}) {
  const [connection, setConnection] = useState<'checking' | 'ready' | 'failed'>('checking')
  const [retry, tryAgain] = useState(0)
  useEffect(() => {
    let active = true
    setConnection('checking')
    void researchSession()
      .then(() => {
        if (!active) return
        loadAsset('/workspace-activity.js?v=6b3b3b9b6f20', 'script', 'activity')
        loadAsset('/global-search.js?v=ca9ef7b94991', 'script', 'search')
        loadAsset('/global-search.css?v=1c45ee23d42c', 'link', 'search-style')
        setConnection('ready')
      })
      .catch(() => {
        if (active) setConnection('failed')
      })
    return () => {
      active = false
    }
  }, [retry])
  const current =
    section === 'literature' ? '/literature' : section === 'humanities' ? '/humanities' : '/reading-notes'
  return (
    <div className="wachi-section">
      <a className="wachi-skip" href="#wachi-content">
        跳到主要内容
      </a>
      <header className="wachi-header">
        <a className="wachi-brand" href="/#today">
          <img src="/assets/mark.svg" width={32} height={32} alt="" />
          <strong>和知 AI</strong>
        </a>
        <div className="wachi-header-actions">
          <button
            type="button"
            disabled={connection !== 'ready'}
            data-global-search-open
            aria-haspopup="dialog"
          >
            全站搜索
          </button>
          <button
            type="button"
            disabled={connection !== 'ready'}
            data-workspace-open="notifications"
            aria-haspopup="dialog"
          >
            提醒
          </button>
          <button
            type="button"
            disabled={connection !== 'ready'}
            data-workspace-open="history"
            aria-haspopup="dialog"
          >
            最近操作
          </button>
          <button
            type="button"
            disabled={connection !== 'ready'}
            data-workspace-open="account"
            aria-haspopup="dialog"
          >
            个人中心
          </button>
        </div>
      </header>
      <div className="wachi-section-layout">
        <aside>
          <nav className="wachi-module-nav" aria-label="模块导航">
            {modules.map(([label, href]) => (
              <a key={href} href={href} aria-current={href === current ? 'page' : undefined}>
                {label}
              </a>
            ))}
            <a href="/reading-notes" aria-current={current === '/reading-notes' ? 'page' : undefined}>
              研究与读书笔记
            </a>
            <a href="/#references">学术文献</a>
          </nav>
        </aside>
        <div className="wachi-main" id="wachi-content" tabIndex={-1}>
          <div
            className="ukiyo-banner"
            data-art={
              section === 'literature' ? 'hodogaya' : section === 'humanities' ? 'sketchbook' : 'bridge'
            }
          >
            <a
              className="ukiyo-credit"
              href={
                'https://www.metmuseum.org/art/collection/search/' +
                (section === 'literature' ? 57003 : section === 'humanities' ? 57742 : 54349)
              }
              target="_blank"
              rel="noopener noreferrer"
            >
              葛饰北斋
              {section === 'literature'
                ? '《东海道程谷》'
                : section === 'humanities'
                  ? '《北斋漫画》第十四卷'
                  : '《河景与桥》'}{' '}
              · 大都会艺术博物馆藏
            </a>
          </div>
          {connection === 'failed' && (
            <p role="alert">
              无法核实账户，个人资料暂停加载。{' '}
              <button type="button" onClick={() => tryAgain((n) => n + 1)}>
                重新验证
              </button>
            </p>
          )}
          {children}
        </div>
      </div>
      <nav className="wachi-mobile-nav" aria-label="快捷导航">
        <a href="/#today">首页</a>
        <a href="/#studio">备考</a>
        <a href="/literature" aria-current={current === '/literature' ? 'page' : undefined}>
          文学
        </a>
        <a href="/#library-center">我的</a>
        <details>
          <summary>更多</summary>
          <div>
            {modules
              .slice(3)
              .filter(([label]) => label !== '我的资料')
              .map(([label, href]) => (
                <a key={href} href={href}>
                  {label}
                </a>
              ))}
            <a href="/reading-notes" aria-current={current === '/reading-notes' ? 'page' : undefined}>
              研究与读书笔记
            </a>
            <a href="/#references">学术文献</a>
          </div>
        </details>
      </nav>
    </div>
  )
}

export function WorkspaceContext({
  kind,
  id,
  revision = 0,
}: {
  kind: string
  id: string
  revision?: number
}) {
  return (
    <div
      key={kind + ':' + id + ':' + revision}
      data-workspace-kind={kind}
      data-workspace-id={id}
      data-workspace-revision={revision}
    />
  )
}
