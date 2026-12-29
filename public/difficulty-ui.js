'use strict'
const TierStudio = {
  data: null,
  config: null,
  reviewed: null,
  records: [],
  busy: false,
  epoch: 0,
  activePresetId: null,
  e: (s) => Hub.e(s),
  init(data) {
    this.data = data
    AIStudio.init(data)
    $('#screen').addEventListener('click', (event) => {
      const b = event.target.closest('[data-tier-action]')
      if (b) this.click(b.dataset.tierAction, b)
    })
    $('#screen').addEventListener('change', (event) => this.change(event))
    $('#screen').addEventListener('input', (event) => {
      if (
        event.target.closest('#tier-form') &&
        event.target.id !== 'tier-preset-name' &&
        !event.target.closest('#tier-catalog') &&
        event.target.tagName !== 'SELECT' &&
        event.target.type !== 'checkbox'
      ) {
        this.invalidate()
        this.updateStocks()
      }
    })
    $('#screen').addEventListener('submit', (event) => {
      if (event.target.id === 'tier-form') {
        event.preventDefault()
        this.preview()
      }
    })
  },
  reset(subject, schoolId) {
    this.presetName = ''
    this.activePresetId = null
    this.config = DifficultyEngine.defaults(subject, schoolId, this.data, StudyFlow.data.profiles)
  },
  render(undoIndex) {
    this.cancelOperation()
    this.epoch++
    this.confirmation = null
    this.explicit = false
    const school = Hub.schoolById(Hub.school)
    if (!this.config || this.config.schoolId !== Hub.school) this.reset('英语', Hub.school)
    if (!school.subjects.includes(this.config.subject)) this.reset(school.subjects[0], Hub.school)
    if (!PublicApp.session.authenticated)
      for (const key of ['excludeAttempted', 'excludeGenerated', 'excludeMaterials']) this.config[key] = false
    StudioView.page(this, school, undoIndex)
    this.reviewed = null
    this.updateStocks()
    this.loadPresets()
    AIStudio.attach()
    PublicApp.guestStudio()
    PacketDelivery.attach()
  },
  read() {
    if (!$('#tier-form')) return this.config
    const c = this.config
    this.presetName = $('#tier-preset-name').value
    c.schoolId = $('#tier-school').value
    c.subject = $('#tier-subject').value
    c.minutes = Number($('#tier-minutes').value)
    c.name = $('#tier-title').value.trim()
    c.rows = [...document.querySelectorAll('[data-tier-row]')]
      .sort((a, b) => Number(a.dataset.tierRow) - Number(b.dataset.tierRow))
      .map((el) => ({
        section: el.querySelector('[data-tier-field="section"]').value,
        tier: el.querySelector('[data-tier-field="tier"]').value,
        count: Number(el.querySelector('[data-tier-field="count"]').value),
      }))
    c.topics = [...document.querySelectorAll('[name="tier-topic"]:checked')].map((x) => x.value)
    c.fullReadingSets = !!$('#tier-full-reading')?.checked
    c.excludeAttempted = $('#tier-attempted').checked
    c.excludeGenerated = $('#tier-generated').checked
    c.excludeMaterials = $('#tier-materials').checked
    return c
  },
  invalidate() {
    this.cancelOperation()
    this.epoch++
    this.reviewed = null
    this.confirmation = null
    if ($('#tier-preview')) $('#tier-preview').hidden = true
    if ($('#tier-status')) $('#tier-status').textContent = '配置已修改，请重新核对。'
  },
  updateStocks() {
    if (!$('#tier-form')) return
    this.read()
    StudioView.stock(this)
  },
  async state(c) {
    if (!PublicApp.session.authenticated) return {}
    if (!c.excludeAttempted && !c.excludeGenerated && !c.excludeMaterials) return {}
    const state = await StudyFlow.request('/api/study-state')
    const scope = state.truncated
    if (
      (c.excludeAttempted && scope?.attempted) ||
      (c.excludeGenerated && scope?.generated) ||
      (c.excludeMaterials && scope?.materials)
    )
      throw Error('当前选择的去重范围超出索引容量，请核对历史档案，或手动调整去重选项。')
    return state
  },
  leave() {
    this.cancelOperation()
    this.epoch++
    this.confirmation = null
    this.reviewed = null
  },
  cancelOperation() {
    if (!this.operation) return
    this.operation.finish()
  },
  begin() {
    if (this.busy || !StudySession.current()) return null
    const form = $('#tier-form')
    if (!form) return null
    const controls = Array.from(
      form.querySelectorAll('button[type=submit],[data-tier-action=generate],[data-tier-action=save-preset]'),
    ).filter((control) => !control.disabled)
    const epoch = this.epoch,
      token = Hub.routeToken
    const operation = {
      active: () =>
        this.operation === operation &&
        epoch === this.epoch &&
        token === Hub.routeToken &&
        StudySession.current() &&
        form === $('#tier-form'),
      finish: () => {
        if (this.operation !== operation) return
        this.operation = null
        this.busy = false
        form.removeAttribute('aria-busy')
        controls.forEach((button) => {
          button.disabled = false
        })
      },
    }
    this.operation = operation
    this.busy = true
    form.setAttribute('aria-busy', 'true')
    controls.forEach((button) => {
      button.disabled = true
    })
    return operation
  },
  async inventory(c, operation) {
    const state = await this.state(c)
    if (!operation.active()) return
    await PublicApp.refreshPrivateImports()
    if (!operation.active()) return
    if (JSON.stringify(c) !== JSON.stringify(this.read())) throw Error('组卷配置已经变化，请重新核对。')
    return state
  },
  showError(error) {
    const message = error.message || '操作未能完成，请稍后重试。'
    $('#tier-status').textContent = message
    toast(message)
  },
  async preview() {
    const operation = this.begin()
    if (!operation) return
    this.reviewed = null
    this.confirmation = null
    $('#tier-preview').hidden = true
    $('#tier-status').textContent = '正在核对题库、去重和各部分库存…'
    try {
      const c = DifficultyEngine.clone(this.read())
      DifficultyEngine.validate(c, this.data)
      const state = await this.inventory(c, operation)
      if (!operation.active()) return
      const p = DifficultyEngine.preview(this.data, c, state, Math.random)
      StudioView.stock(this, p)
      this.reviewed = p.error ? null : c
      this.confirmation = p.confirmation || null
      $('#tier-preview').hidden = false
      StudioView.preview(this, p)
      $('#tier-status').textContent =
        (p.error ? '请按核对结果调整。' : '配置已核对，可以生成。') +
        (state.skipped
          ? ' 有 ' + state.skipped + ' 份格式异常的历史档案未参与排重，可在学习档案中导出核对。'
          : '')
      this.skipped = state.skipped || 0
      const panel = $('#tier-preview')
      panel.tabIndex = -1
      panel.focus({ preventScroll: true })
      panel.scrollIntoView({ behavior: 'instant', block: 'start' })
    } catch (error) {
      if (operation.active()) this.showError(error)
    } finally {
      operation.finish()
    }
  },
  async generate() {
    if (!this.reviewed || !this.confirmation) return
    const operation = this.begin()
    if (!operation) return
    $('#tier-status').textContent = '正在检查库存变化…'
    try {
      const config = DifficultyEngine.clone(this.reviewed)
      const state = await this.inventory(config, operation)
      if (!operation.active()) return
      if ((state.skipped || 0) !== (this.skipped || 0))
        throw Error('可用于排重的历史档案已变化，请重新核对。')
      const packet = DifficultyEngine.confirmPacket(this.data, config, Hub.data, state, this.confirmation)
      await Hub.createPacket(packet, operation.active)
    } catch (error) {
      if (operation.active()) {
        this.reviewed = null
        this.confirmation = null
        $('#tier-preview').hidden = true
        this.showError(error)
        $('#tier-status').focus?.()
      }
    } finally {
      operation.finish()
    }
  },
  async savePreset() {
    if (!PublicApp.session.authenticated) {
      toast('请先登录，再保存个人预设。')
      return
    }
    const name = $('#tier-preset-name').value.trim()
    if (!name) {
      toast('请先填写个人预设名称。')
      return
    }
    const operation = this.begin()
    if (!operation) return
    try {
      const config = DifficultyEngine.clone(this.read())
      DifficultyEngine.validate(config, this.data)
      const signature = JSON.stringify([PublicApp.session.userId, name, config])
      if (this.pendingPreset?.signature !== signature) {
        this.pendingPreset = {
          signature,
          payload: { schema: 2, name, config, savedAt: new Date().toISOString() },
          meta: { id: Hub.id('preset'), revision: 0 },
        }
      }
      const pending = this.pendingPreset
      const meta = await Hub.store('preset', config.schoolId, name, pending.payload, pending.meta)
      if (this.pendingPreset === pending) this.pendingPreset = null
      if (!operation.active() || $('#tier-preset-name').value.trim() !== name) return
      this.activePresetId = meta.id
      await this.loadPresets()
      if (operation.active()) toast('各部分难度与数量已保存为预设。')
    } catch (error) {
      if (operation.active()) this.showError(error)
    } finally {
      operation.finish()
    }
  },
  async loadPresets() {
    if (!PublicApp.session.authenticated) return
    const schoolId = this.config.schoolId,
      select = $('#tier-preset'),
      token = Hub.routeToken,
      seq = (this.listSeq = (this.listSeq || 0) + 1)
    const current = () =>
      select &&
      $('#tier-preset') === select &&
      token === Hub.routeToken &&
      seq === this.listSeq &&
      this.config.schoolId === schoolId
    try {
      const r = await Hub.api('?kind=preset&schoolId=' + schoolId)
      if (!current()) return
      this.records = r.records
      StudioView.presets(select, this.records, this.activePresetId)
    } catch (e) {
      if (current() && $('#tier-status')) $('#tier-status').textContent = '个人预设暂未读入：' + e.message
    }
  },
  async loadPreset(id, route = false) {
    if (!PublicApp.session.authenticated) return
    const token = Hub.routeToken,
      epoch = ++this.epoch
    const current = () => token === Hub.routeToken && epoch === this.epoch
    try {
      const r = await Hub.api('?id=' + encodeURIComponent(id))
      if (!current()) return
      if (r.kind !== 'preset') throw Error('这不是个人预设。')
      this.config = DifficultyEngine.migrate(r.payload.config, this.data, StudyFlow.data.profiles)
      this.presetName = r.title || r.payload.name || ''
      this.activePresetId = id
      Hub.school = r.schoolId
      if (route) {
        this.explicit = true
        history.replaceState(null, '', '#studio')
        navigate('studio', false)
      } else this.render()
      toast(
        r.payload.config.schema === 'tiers-v1'
          ? '已载入各部分难度配置。'
          : '旧预设题量已载入；旧整体层级未自动换算，请重新选择各部分档位。',
      )
    } catch (e) {
      if (!current()) return
      if (route) Hub.errorPage(e.message, '暂时无法打开个人预设')
      else toast(e.message)
    }
  },
  async click(action, b) {
    if (this.busy && action !== 'catalog') return
    if (action === 'oral') {
      this.read()
      this.leave()
      Hub.renderBaseStudio(true)
      return
    }
    if (action === 'written') {
      this.render()
      return
    }
    if (action === 'english-practice') {
      this.activePresetId = null
      this.config = DifficultyEngine.englishPractice(Hub.school, this.data, StudyFlow.data.profiles)
      this.render()
      return
    }
    if (action === 'focus') return StudioView.focusRow(Number(b.dataset.index))
    if (action === 'add') {
      this.read()
      if (this.config.rows.length >= 30) {
        toast('每卷最多配置 30 行。')
        return
      }
      this.config.rows.push({
        section: this.config.rows[0].section,
        tier: this.data.tiers[this.config.subject][0].id,
        count: 0,
      })
      this.render()
      StudioView.focusRow(this.config.rows.length - 1, 'section')
    }
    if (action === 'remove') {
      this.read()
      if (this.config.rows.length === 1) {
        toast('至少保留一行配置。')
        return
      }
      const index = Number(b.dataset.index)
      this.undoRow = { row: this.config.rows.splice(index, 1)[0], index }
      this.render(index)
      $('[data-tier-action="undo-row"]')?.focus()
    }
    if (action === 'undo-row' && this.undoRow) {
      const { row, index } = this.undoRow
      this.undoRow = null
      this.read()
      this.config.rows.splice(index, 0, row)
      this.render()
      StudioView.focusRow(index)
    }
    if (action === 'reset') {
      this.reset(this.config.subject, Hub.school)
      this.render()
    }
    if (action === 'generate') await this.generate()
    if (action === 'save-preset') await this.savePreset()
    if (action === 'catalog') StudioView.toggleCatalog(this, b)
  },
  change(event) {
    const el = event.target
    if (el.closest('#tier-catalog')) return
    if (el.id === 'tier-school') {
      Hub.school = el.value
      const subject = Hub.schoolById(el.value).subjects.includes(this.config.subject)
        ? this.config.subject
        : '英语'
      this.reset(subject, el.value)
      this.render()
      return
    }
    if (el.id === 'tier-subject') {
      this.reset(el.value, Hub.school)
      this.render()
      return
    }
    if (el.id === 'tier-preset') {
      if (el.value === 'default') {
        this.reset(this.config.subject, Hub.school)
        this.render()
      } else this.loadPreset(el.value)
      return
    }
    if (el.closest('#tier-form') && el.id !== 'tier-preset-name') {
      this.invalidate()
      this.updateStocks()
    }
  },
}
