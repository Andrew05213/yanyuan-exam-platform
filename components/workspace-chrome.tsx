'use client'
import { lazy, Suspense, useEffect, useState, type ReactNode } from 'react'
import { researchActive, researchRequest, researchSession } from '@/lib/research-session'

import { modules } from '@/lib/workspace-navigation'
import { WorkspaceLink, WorkspaceLinks } from './workspace-links'

import type { SearchOpen } from './study/search'

const SearchDialog = lazy(() => import('./study/search').then(module => ({ default: module.SearchDialog })))
const searchServices = { request: researchRequest, current: researchActive }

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
  const [opening, setOpening] = useState<SearchOpen>()
  const [retry, tryAgain] = useState(0)
  useEffect(() => {
    let active = true
    function search(event: Event) {
      if (researchActive() && event instanceof CustomEvent)
        setOpening({ trigger: event.detail instanceof HTMLElement ? event.detail : null })
    }
    window.addEventListener('hezhi:open-search', search)
    void researchSession()
      .then(() => {
        if (!active) return
        loadAsset('/workspace-activity.js?v=6b3b3b9b6f20', 'script', 'activity')
        loadAsset('/global-search.js?v=5723aed95f59', 'script', 'search')
        loadAsset('/global-search.css?v=1c45ee23d42c', 'link', 'search-style')
        setConnection('ready')
      })
      .catch(() => {
        if (active) setConnection('failed')
      })
    return () => {
      active = false
      window.removeEventListener('hezhi:open-search', search)
    }
  }, [retry])
  return (
    <div className="wachi-section">
      <a className="wachi-skip" href="#wachi-content">
        跳到主要内容
      </a>
      {opening && connection === 'ready' && (
        <Suspense fallback={<p role="status">正在加载搜索…</p>}>
          <SearchDialog opening={opening} services={searchServices} />
        </Suspense>
      )}
      <header className="wachi-header">
        <WorkspaceLink className="wachi-brand" to="today">
          <span
            aria-hidden="true"
            style={{ flex: 'none', width: 32, height: 32, background: 'url(/assets/mark.svg) center / contain no-repeat' }}
          />
          <strong>和知 AI</strong>
        </WorkspaceLink>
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
            <WorkspaceLinks items={modules} current={section} />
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
              <button
                type="button"
                onClick={() => {
                  setConnection('checking')
                  tryAgain((n) => n + 1)
                }}
              >
                重新验证
              </button>
            </p>
          )}
          {children}
        </div>
      </div>
      <nav className="wachi-mobile-nav" aria-label="快捷导航">
        <WorkspaceLinks
          items={[
            ['today', '首页'],
            ['studio', '备考'],
            ['literature', '文学'],
            ['library-center', '我的'],
          ]}
          current={section}
        />
        <details>
          <summary>更多</summary>
          <div>
            <WorkspaceLinks
              items={modules.filter(([id]) => !['today', 'literature', 'library-center'].includes(id))}
              current={section}
            />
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
