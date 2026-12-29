import { createElement, type ComponentType } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { flushSync } from 'react-dom'

// A route can have several independent views (a paper, its summary and a
// recording dialog). Keep the actual React container out of legacy DOM writes.
type Panel = { root: Root; node: HTMLElement }
const panels = new Map<HTMLElement, Panel>()
let observer: MutationObserver | undefined

function dispose(host: HTMLElement, panel: Panel) {
  if (!panels.delete(host)) return
  panel.root.unmount()
  if (panel.node !== host) panel.node.remove()
  if (!panels.size) {
    observer?.disconnect()
    observer = undefined
  }
}

export function clear(parent?: HTMLElement) {
  for (const [host, panel] of [...panels].reverse()) {
    if (!parent || parent.contains(host)) dispose(host, panel)
  }
}

function sweep() {
  for (const [host, panel] of [...panels].reverse()) {
    if (!host.isConnected || !host.contains(panel.node)) dispose(host, panel)
  }
}

export function show<P extends object>(host: HTMLElement, View: ComponentType<P>, props: P) {
  if (!host) throw Error('未找到工作区容器。')
  let panel = panels.get(host)
  if (panel && !host.contains(panel.node)) {
    dispose(host, panel)
    panel = undefined
  }
  if (!panel) {
    clear(host)
    const node = host.matches('#screen, [data-study-outlet]') ? document.createElement('div') : host
    if (node !== host) {
      node.style.display = 'contents'
      host.replaceChildren(node)
    }
    panel = { root: createRoot(node), node }
    panels.set(host, panel)
    if (!observer) {
      observer = new MutationObserver(sweep)
      observer.observe(document.body, { childList: true, subtree: true })
    }
  }
  const { root } = panel
  // Existing callers attach a timer, recording or formula editor immediately.
  flushSync(() => root.render(createElement(View, props)))
}
