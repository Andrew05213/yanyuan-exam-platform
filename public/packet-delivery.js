'use strict'
// An unacknowledged paper is recoverable in this tab. Saving or replaying
// is always user initiated. No automatic writes on navigation or reconnect.
const PacketDelivery = (() => {
  const pending = new Map()
  const owner = () =>
    PublicApp.session.authenticated && StudySession.current() ? PublicApp.session.userId : null
  const prefix = (value) => 'yanyuan-packet-pending-v1:' + encodeURIComponent(value) + ':'
  const safe = (id) => typeof id === 'string' && /^packet-[a-zA-Z0-9_-]{1,80}$/.test(id)
  function remember(user, packet) {
    if (!user || user !== owner()) return
    const key = prefix(user) + packet.id
    const raw = JSON.stringify(packet)
    pending.set(key, raw)
    try {
      sessionStorage.setItem(key, raw)
    } catch {
      toast('浏览器无法保留这份临时试卷。请在关闭页面前确认保存或导出。')
    }
  }
  function forget(id) {
    const user = owner()
    if (!user || !safe(id)) return
    const key = prefix(user) + id
    pending.delete(key)
    try {
      sessionStorage.removeItem(key)
    } catch {}
  }
  function recovery(id) {
    const user = owner()
    if (!user || !safe(id)) return null
    try {
      const key = prefix(user) + id
      const raw = pending.get(key) || sessionStorage.getItem(key)
      if (!raw) return null
      const packet = JSON.parse(raw)
      if (packet?.id !== id) return null
      Hub.validatePacket(packet)
      return packet
    } catch {
      return null
    }
  }
  function install(packet, meta, error) {
    Hub.packet = packet
    Hub.packetMeta = meta || { id: packet.id, revision: 0 }
    Hub.writtenMeta = null
    Hub.writtenReferenceSeen = false
    Hub.answers = {}
    Hub.review = false
    Hub.saveError = error
  }
  function restore(id) {
    const saved = recovery(id)
    if (!saved) return false
    install(saved, null, '无法核实云端保存状态，已恢复此标签页的临时试卷。可重试原请求或导出后再离开。')
    return true
  }
  function attach() {
    const user = owner()
    const form = document.getElementById('tier-form')
    if (!user || !form) return
    document.getElementById('pending-papers')?.remove()
    const start = prefix(user)
    const keys = new Set(pending.keys())
    try {
      for (let i = 0; i < sessionStorage.length; i++) keys.add(sessionStorage.key(i))
    } catch {}
    const rows = []
    for (const key of keys) {
      if (!key?.startsWith(start)) continue
      const id = key.slice(start.length)
      const packet = recovery(id)
      if (packet)
        rows.push(
          `<li><a class="text-link" href="#packet/${id}">核对并打开 · ${Hub.e(packet.title)}</a></li>`,
        )
    }
    if (!rows.length) return
    const area = document.createElement('aside')
    area.className = 'notice'
    area.id = 'pending-papers'
    area.innerHTML = `<strong>训练卷保存待确认</strong><p>此标签页保留了临时副本。关闭前请确认云端回执或导出备份。</p><ul>${rows.join('')}</ul>`
    form.before(area)
  }
  async function create(source, stillHere = () => true) {
    if (!StudySession.current()) return
    if (Hub.busy) {
      toast('上一项保存仍在进行，请稍候。')
      return
    }
    const user = owner(),
      route = Hub.routeToken
    const packet = { ...structuredClone(source), id: Hub.id('packet') }
    const current = () =>
      route === Hub.routeToken && user === owner() && StudySession.current() && stillHere()
    const button = $('#hub-generate')
    const original = button?.textContent
    if (button) {
      button.disabled = true
      button.textContent = '正在组卷并保存…'
    }
    let meta = null,
      error = ''
    Hub.busy = true
    try {
      if (user) {
        remember(user, packet)
        meta = await Hub.store('packet', packet.schoolId, packet.title, packet, {
          id: packet.id,
          revision: 0,
        })
        if (user === owner()) forget(packet.id)
      }
    } catch (cause) {
      error = cause.message || '训练卷保存尚未确认。'
    } finally {
      Hub.busy = false
      if (button?.isConnected) {
        button.disabled = false
        button.textContent = original
      }
    }
    if (!current()) {
      if (user && user === owner()) attach()
      return
    }
    install(packet, meta, error)
    location.hash = 'packet/' + packet.id
  }
  async function retry(button) {
    if (!owner() || button.disabled || Hub.packetMeta?.revision) return
    const packet = Hub.packet
    const meta = Hub.packetMeta
    if (!packet || !meta || meta.id !== packet.id) return
    const user = owner(),
      route = Hub.routeToken
    const active = () => user === owner() && Hub.packet === packet && route === Hub.routeToken
    button.disabled = true
    try {
      const result = await Hub.store('packet', packet.schoolId, packet.title, packet, meta)
      if (user !== owner()) return
      forget(packet.id)
      if (Hub.packet === packet && Hub.packetMeta === meta) {
        Hub.packetMeta = result
        Hub.saveError = ''
      }
      if (active()) Hub.renderPacket()
      else attach()
    } catch (error) {
      if (active()) toast(error.message)
    } finally {
      if (button.isConnected) button.disabled = false
    }
  }
  return { create, retry, attach, forget, restore }
})()
