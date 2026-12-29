'use strict'
// The oral clock advances through preparation and speaking once, including
// when the browser resumes a throttled timer after the entire task.
const OralClock = (() => {
  function open(d) {
    const prep = d.item.prepSeconds,
      answer = d.item.answerSeconds,
      old = d.clock
    const saved = old && ['prepare', 'answer', 'idle', 'finished'].includes(old.phase)
    const phase = saved ? old.phase : 'idle'
    const cap = phase === 'finished' ? 0 : phase === 'answer' ? answer : prep
    return {
      key: d.key,
      phase,
      running: false,
      until: 0,
      lastStart: null,
      elapsed: Number.isFinite(d.elapsedSeconds) ? Math.max(0, d.elapsedSeconds) : 0,
      remaining: saved && Number.isFinite(old.remaining) ? Math.max(0, Math.min(old.remaining, cap)) : cap,
      hideSource: old?.hideSource !== false,
    }
  }
  function set(t, now) {
    t.lastStart = now
    t.until = now + t.remaining * 1000
  }
  function advance(t, item, now = Date.now()) {
    if (!t?.running || now < t.lastStart) return
    const delta = Math.max(0, (now - t.lastStart) / 1000)
    const used = Math.min(delta, t.remaining)
    t.elapsed += used
    t.remaining = Math.max(0, t.remaining - used)
    if (t.remaining === 0 && t.phase === 'prepare') {
      t.phase = 'answer'
      const spent = Math.min(item.answerSeconds, Math.max(0, delta - used))
      t.elapsed += spent
      t.remaining = item.answerSeconds - spent
    }
    if (t.remaining <= 0) {
      t.phase = 'finished'
      t.running = false
      t.lastStart = null
      t.until = 0
    } else set(t, now)
  }
  function pause(t, item, now = Date.now()) {
    advance(t, item, now)
    t.running = false
    t.lastStart = null
    t.until = 0
  }
  function start(t, item, skip = false, now = Date.now()) {
    if (t.running) advance(t, item, now)
    if (t.phase === 'finished') return false
    if (skip && t.phase !== 'answer') {
      t.phase = 'answer'
      t.remaining = item.answerSeconds
    } else if (t.phase === 'idle') t.phase = 'prepare'
    t.running = true
    set(t, now)
    return true
  }
  function capture(t, d, now = Date.now()) {
    if (!t || t.key !== d.key) return
    const state = { ...t }
    pause(state, d.item, now)
    d.clock = { phase: state.phase, remaining: state.remaining, hideSource: state.hideSource }
    d.elapsedSeconds = state.elapsed
  }
  return Object.freeze({ open, start, advance, pause, capture })
})()
