import type { ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { WorkspaceChrome } from '../../components/workspace-chrome'
import './literature.css'

const path = location.pathname.replace(/\/$/, '')
const notebook = path === '/reading-notes'
const humanities = path === '/humanities'
const section = humanities ? 'humanities' : notebook ? 'notes' : 'literature'
const title = humanities ? '数字人文分析工作台' : notebook ? '研究与读书笔记' : '全球文学研习'
document.title = title + ' · 和知 AI'

const host = document.getElementById('literature-root')!
const root = createRoot(host)

function render(content: ReactNode) {
  // Session revocation replaces the document body, including this host.
  if (host.isConnected) root.render(<WorkspaceChrome section={section}>{content}</WorkspaceChrome>)
}

render(
  <main aria-busy="true">
    <p role="status">正在加载{title}…</p>
  </main>,
)

// The three paths share one static document. Keep Study and its catalog,
// notebook and map controls out of both humanities workbenches.
async function loadPage() {
  if (humanities) {
    const { default: Workbench } = await import('../humanities/workbench')
    return <Workbench />
  }
  const { default: Study } = await import('./study')
  return <Study notebook={notebook} />
}

void loadPage().then(render, () =>
  render(
    <main className="wachi-error">
      <h1>{title}加载失败</h1>
      <p role="alert">请检查网络连接后重试。</p>
      <button type="button" onClick={() => location.reload()}>重新加载</button>
    </main>,
  ),
)
