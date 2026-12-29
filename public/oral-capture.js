'use strict'
// Files are held in this page until an explicit upload. A failed delivery
// keeps the same immutable file and ID. Nothing is sent to an analysis
// service by staging, playback, upload or conversion.
const OralCapture = (() => {
  const clips = new Map()
  const limit = 20 * 1024 * 1024
  let active = null,
    permission = null,
    bound = false
  function valid(d) {
    return PublicApp.session.authenticated && !!PublicApp.session.userId && StudySession.current() && !!d
  }
  function current(d) {
    return valid(d) && Hub.draft === d && !!$('#hub-oral-audio')
  }
  function pending(d) {
    return valid(d) && clips.get(d)?.owner === PublicApp.session.userId ? clips.get(d) : null
  }
  function beforeUnload(event) {
    if (!StudySession.current()) return
    if (clips.size || active) {
      event.preventDefault()
      if ('returnValue' in event && typeof event.returnValue === 'string') event.returnValue = ''
    }
  }
  function attach() {
    if (bound) return
    bound = true
    window.addEventListener('beforeunload', beforeUnload)
    window.addEventListener('pagehide', leave)
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) leave()
    })
  }
  function status(d, message) {
    if (!current(d)) return
    const p = $('#hub-audio-status')
    if (p) p.textContent = message
  }
  function refresh(d, message = '') {
    if (!current(d)) return
    const clip = pending(d)
    const busy = !!(permission || active || Hub.oralUploading || Hub.oralDeleting)
    const record = $('#hub-record-button'),
      stop = $('#hub-record-stop'),
      input = $('#hub-oral-audio')
    if (record) record.disabled = !!clip || busy
    if (input) input.disabled = !!clip || busy
    if (stop) stop.disabled = active?.draft !== d || active.recorder.state !== 'recording'
    const panel = $('#oral-local-clip')
    if (panel) {
      panel.hidden = !clip
      const player = panel.querySelector('audio')
      if (clip) {
        if (player.getAttribute('src') !== clip.url) player.src = clip.url
        panel.querySelector('[data-hub="send-oral"]').disabled = busy || clip.file.size > limit
        panel.querySelector('[data-hub="discard-oral"]').disabled = busy
        panel.querySelector('[data-hub="send-oral"]').textContent = clip.sent ? '重试上传' : '确认上传'
        panel.querySelector('p').textContent =
          (clip.file.size / 1024 / 1024).toFixed(2) + ' MB · 临时保留在本页，刷新前请下载或上传。'
      } else player.removeAttribute('src')
    }
    const remove = $('[data-hub="delete-oral-audio"]')
    if (remove) {
      remove.hidden = !d.audioId
      remove.disabled = busy || !!clip
    }
    if (message) status(d, message)
    else if (clip && !busy) status(d, clip.error || '待上传的录音仅保留在本页。')
  }
  function stage(file, d) {
    if (!valid(d) || !file) return
    if (pending(d)) throw Error('请先处理本页待上传的录音。')
    if (!file.size) throw Error('录音为空，请重新录制。')
    const id = Hub.id('oral-audio')
    clips.set(d, { owner: PublicApp.session.userId, file, id, url: URL.createObjectURL(file), sent: false })
    refresh(
      d,
      file.size > limit ? '录音超过 20 MB，请先下载，本次无法上传。' : '请先试听。确认上传后会存入当前账户。',
    )
  }
  function clear(d) {
    const clip = clips.get(d)
    if (clip) URL.revokeObjectURL(clip.url)
    clips.delete(d)
  }
  function choose(input) {
    const d = Hub.draft,
      file = input.files?.[0]
    input.value = ''
    if (!file || !current(d)) return
    if (file.size > limit) return status(d, '录音最多 20 MB，原文件仍在设备上。')
    if (active || permission || Hub.oralUploading) return status(d, '请先结束当前录制或上传。')
    try {
      stage(file, d)
    } catch (error) {
      status(d, error.message)
    }
  }
  async function start() {
    const d = Hub.draft,
      token = Hub.routeToken
    if (
      !current(d) ||
      active ||
      permission ||
      pending(d) ||
      Hub.oralUploading ||
      Hub.oralDeleting ||
      Hub.busy
    )
      return
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      status(d, '当前浏览器不支持录音，可改为选择文件。')
      return
    }
    const ask = { draft: d, token }
    permission = ask
    Hub.oralPermissionPending = true
    refresh(d, '等待麦克风权限…')
    let stream = null
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      if (permission !== ask || !current(d) || Hub.routeToken !== token || document.hidden || pending(d)) {
        stream.getTracks().forEach((track) => track.stop())
        return
      }
      const recorder = new MediaRecorder(stream)
      const take = {
        draft: d,
        recorder,
        stream,
        owner: PublicApp.session.userId,
        parts: [],
        size: 0,
        failed: false,
      }
      active = take
      Hub.oralRecordingDraft = d
      Hub.oralRecorder = recorder
      recorder.addEventListener('dataavailable', (event) => {
        if (!event.data?.size) return
        take.parts.push(event.data)
        take.size += event.data.size
        if (take.size >= limit && take === active) stop()
      })
      recorder.addEventListener('error', () => {
        take.failed = true
        if (take === active) stop()
      })
      recorder.addEventListener(
        'stop',
        () => {
          stream.getTracks().forEach((track) => track.stop())
          if (take !== active) return
          active = null
          Hub.oralRecordingDraft = null
          Hub.oralRecorder = null
          if (valid(d) && take.owner === PublicApp.session.userId) {
            try {
              const blob = new Blob(take.parts, {
                type: recorder.mimeType || take.parts[0]?.type || 'audio/webm',
              })
              stage(blob, d)
              if (take.failed) status(d, '录音中断，请先试听并核对保留的片段。')
            } catch (error) {
              status(d, error.message)
            }
          }
          refresh(Hub.draft)
        },
        { once: true },
      )
      recorder.start(1000)
      status(d, '录音中。结束后可在本页试听。')
    } catch {
      stream?.getTracks().forEach((track) => track.stop())
      if (active?.stream === stream) {
        active = null
        Hub.oralRecorder = null
        Hub.oralRecordingDraft = null
      }
      if (permission === ask) status(d, '无法使用麦克风，请检查权限或选择录音文件。')
    } finally {
      if (permission === ask) {
        permission = null
        Hub.oralPermissionPending = false
        refresh(Hub.draft)
      }
    }
  }
  function stop() {
    const take = active
    if (!take) return
    try {
      if (take.recorder.state !== 'inactive') take.recorder.stop()
    } catch {
      if (active === take) {
        active = null
        Hub.oralRecordingDraft = null
        Hub.oralRecorder = null
      }
      status(take.draft, '结束录音失败。请检查浏览器权限。')
    } finally {
      take.stream.getTracks().forEach((track) => track.stop())
      refresh(Hub.draft)
    }
  }
  function leave() {
    if (permission) {
      permission = null
      Hub.oralPermissionPending = false
    }
    stop()
  }
  function end() {
    leave()
    for (const d of clips.keys()) clear(d)
  }
  async function action(name) {
    const d = Hub.draft
    const clip = pending(d)
    if (!clip || !current(d) || Hub.oralDeleting || (Hub.oralUploading && name !== 'download-oral')) return
    if (name === 'download-oral') {
      const link = document.createElement('a')
      link.href = clip.url
      const type = clip.file.type.split(';')[0]
      link.download =
        '口试录音.' +
        ({
          'audio/mpeg': 'mp3',
          'audio/mp4': 'm4a',
          'audio/ogg': 'ogg',
          'audio/wav': 'wav',
          'audio/webm': 'webm',
        }[type] || 'audio')
      link.click()
    } else if (name === 'discard-oral') {
      if (!confirm('放弃本页待上传的录音？此操作不会删除云端文件。')) return
      clear(d)
      refresh(d, '已移除本地待上传片段。')
    } else if (name === 'send-oral') {
      if (Hub.busy || active || permission || clip.file.size > limit) return
      clip.sent = true
      try {
        const task = Hub.uploadOralBlob(clip.file, d, clip.id)
        refresh(d, '正在上传录音…')
        await task
        clear(d)
      } catch (error) {
        clip.error = (error.message || '上传失败') + ' 录音仍在本页，可重试或者下载。'
        refresh(d, clip.error)
      } finally {
        refresh(Hub.draft)
      }
    }
  }
  return Object.freeze({ end, attach, start, stop, leave, choose, action, refresh, pending })
})()
