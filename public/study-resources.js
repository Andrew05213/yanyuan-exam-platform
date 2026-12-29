'use strict'

// Static data may be prefetched. Only the verified page owner can install
// modules, load a personal catalogue, or open owner-scoped practice storage.
const StudyResources = (() => {
  const labels = {
    bank: '三科模拟卷',
    schools: '学校与口试资料',
    workflows: '题型与写作资料',
    difficulty: '分档题库',
    standards: '考试标准',
    catalog: '个人与共享题库',
  }
  const tasks = new Map()
  let handlers,
    paths,
    sequence = 0,
    progress
  async function read(path, signal) {
    const response = await fetch(path, {
      signal,
      ...(path === '/api/session' ? { credentials: 'same-origin', cache: 'no-store' } : {}),
    })
    if (!response.ok) throw Error('资料暂时不可用')
    return response.json()
  }
  function publicFile(key) {
    const previous = tasks.get(key)
    if (previous) return previous
    if (!Object.hasOwn(paths, key)) throw Error('没有登记该资料')
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 30000)
    const record = { key, controller, ready: false, failed: false }
    tasks.set(key, record)
    record.done = read(paths[key], controller.signal)
      .then((value) => {
        record.data = value
      })
      .catch(() => {
        record.failed = true
      })
      .finally(() => {
        clearTimeout(timer)
        progress?.()
      })
    return record
  }
  async function prepare(files, publicKeys) {
    paths = files
    const initial = Array.from(new Set(publicKeys.filter((key) => Object.hasOwn(files, key))))
    let count = 0
    progress = () => {
      const status = document.querySelector('.loading-state')
      count++
      if (status && count <= initial.length + 1)
        status.textContent = '正在准备工作区 ' + count + '/' + (initial.length + 1)
    }
    initial.forEach(publicFile)
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 30000)
    try {
      const session = await read('/api/session', controller.signal)
      progress()
      return session
    } catch (error) {
      for (const record of tasks.values()) record.controller.abort()
      throw error
    } finally {
      clearTimeout(timer)
    }
  }
  function install(map) {
    handlers = map
  }
  function feature(key) {
    const previous = tasks.get(key)
    if (previous) return previous.done
    const record = { key, ready: false, failed: false }
    tasks.set(key, record)
    record.done = StudyFeatures.ready(key)
      .then(() => {
        record.ready = true
      })
      .catch(() => {
        record.failed = true
      })
      .then(() => record)
    return record.done
  }
  function ensure(key) {
    if (StudyFeatures.has(key)) return feature(key)
    if (key === 'catalog') {
      // A private request can only follow a successful public inventory load.
      return ensure('difficulty').then(async (base) => {
        if (!base.ready || !StudySession.current()) return base
        const previous = tasks.get(key)
        if (previous) return previous.done
        const record = { key, ready: false, failed: false }
        tasks.set(key, record)
        record.done = Promise.resolve()
          .then(() => handlers.catalog())
          .then(() => {
            record.ready = true
          })
          .catch(() => {
            record.failed = true
          })
          .then(() => record)
        return record.done
      })
    }
    const record = publicFile(key)
    return record.done.then(() => {
      if (!record.ready && !record.failed && StudySession.current()) {
        try {
          handlers[key](record.data)
          record.ready = true
        } catch {
          record.failed = true
        }
        delete record.data
      }
      return record
    })
  }
  function show(destination, render) {
    const serial = ++sequence
    const current = () => serial === sequence && StudySession.current()
    if (!current()) return
    const needed = destination.data.filter((key) => !tasks.get(key)?.ready)
    if (!needed.length) {
      render(destination)
      return
    }
    const screen = document.querySelector('#screen')
    const loading = document.createElement('p')
    loading.className = 'loading'
    loading.setAttribute('role', 'status')
    loading.textContent =
      '正在读取' + needed.map((key) => labels[key] || StudyFeatures.label(key)).join('、') + '…'
    screen.replaceChildren(loading)
    return Promise.all(needed.map(ensure)).then((records) => {
      if (!current()) return
      const failed = Array.from(new Set(records.filter((r) => r.failed).map((r) => r.key)))
      if (!failed.length) {
        render(destination)
        return
      }
      const panel = document.createElement('section')
      panel.className = 'empty-state study-resource-error'
      panel.setAttribute('role', 'alert')
      const title = document.createElement('h2')
      title.textContent =
        failed.map((key) => labels[key] || StudyFeatures.label(key)).join('、') + '暂时无法读取'
      const help = document.createElement('p')
      help.textContent = '已载入的资料仍可使用。可以重试这一页，或回到今日学习。'
      const retry = document.createElement('button')
      retry.type = 'button'
      retry.className = 'btn primary'
      retry.textContent = '重试读取'
      retry.onclick = () => {
        if (!current()) return
        failed.forEach((key) => tasks.delete(key))
        return show(destination, render)
      }
      const home = document.createElement('a')
      home.href = '#today'
      home.className = 'btn secondary'
      home.textContent = '今日学习'
      panel.append(title, help, retry, home)
      screen.replaceChildren(panel)
      retry.focus()
    })
  }
  async function ready(keys) {
    const result = await Promise.all(keys.map(ensure))
    if (result.some((record) => !record.ready)) {
      for (const record of result) if (record.failed) tasks.delete(record.key)
      throw Error('所需资料暂时无法读取，请稍后重试。')
    }
  }
  return { prepare, install, show, ready }
})()
