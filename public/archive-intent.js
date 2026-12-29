'use strict'
// A receipt is usable only for the same owner and exact, canonical input.
// Browser-session state holds a digest, a random request ID and a timestamp,
// not another copy of the submitted work. The server still verifies ownership,
// revision and payload. Storage may be blocked in private browsing.
const ArchiveIntent = (() => {
  const pending = new Map()
  const prefix = 'hz-archive-request-v1:'
  const canonical = (value) =>
    JSON.parse(
      JSON.stringify(value, (_key, item) =>
        item && typeof item === 'object' && !Array.isArray(item)
          ? Object.fromEntries(
              Object.keys(item)
                .sort()
                .map((key) => [key, item[key]]),
            )
          : item,
      ),
    )
  async function keyFor(owner, kind, identity) {
    if (!crypto.subtle) return null
    const bytes = new TextEncoder().encode(JSON.stringify([owner, kind, identity]))
    const digest = await crypto.subtle.digest('SHA-256', bytes)
    return prefix + Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('')
  }
  function read(key, kind) {
    if (pending.has(key)) return pending.get(key)
    if (typeof key !== 'string' || !key.startsWith(prefix)) return null
    try {
      const item = JSON.parse(sessionStorage.getItem(key))
      if (
        item &&
        typeof item.id === 'string' &&
        item.id.startsWith(kind + '-') &&
        /^[\w-]{1,90}$/.test(item.id) &&
        typeof item.createdAt === 'string' &&
        new Date(item.createdAt).toISOString() === item.createdAt
      )
        return item
    } catch {}
    return null
  }
  async function open(kind, input) {
    const owner = PublicApp.session.userId
    const current = () =>
      !!owner &&
      owner === PublicApp.session.userId &&
      PublicApp.session.authenticated &&
      StudySession.current()
    if (!current()) throw Error('请登录后再保存档案。')
    const value = canonical(input)
    const key = await keyFor(owner, kind, value)
    if (!current()) throw Error('账户已变化，请重新登录。')
    const slot = key || JSON.stringify([owner, kind, value])
    const receipt = read(slot, kind) || { id: Hub.id(kind), createdAt: new Date().toISOString() }
    pending.set(slot, receipt)
    if (key)
      try {
        sessionStorage.setItem(key, JSON.stringify(receipt))
      } catch {}
    return {
      value,
      meta: { id: receipt.id, revision: 0 },
      createdAt: receipt.createdAt,
      current,
      finish() {
        if (pending.get(slot)?.id === receipt.id) pending.delete(slot)
        if (key)
          try {
            if (JSON.parse(sessionStorage.getItem(key))?.id === receipt.id) sessionStorage.removeItem(key)
          } catch {}
      },
    }
  }
  return Object.freeze({ open })
})()
