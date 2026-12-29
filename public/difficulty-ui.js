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
    this.activePresetId = null
    this.config = DifficultyEngine.defaults(subject, schoolId, this.data, StudyFlow.data.profiles)
  },
  render() {
    this.cancelOperation()
    this.epoch++
    this.confirmation = null
    this.explicit = false
    const school = Hub.schoolById(Hub.school)
    if (!this.config || this.config.schoolId !== Hub.school) this.reset('英语', Hub.school)
    if (!school.subjects.includes(this.config.subject)) this.reset(school.subjects[0], Hub.school)
    if (!PublicApp.session.authenticated)
      for (const key of ['excludeAttempted', 'excludeGenerated', 'excludeMaterials']) this.config[key] = false
    const c = this.config,
      e = this.e
    $('#screen').innerHTML =
      `<div class="page-heading page-heading--split"><div><h1>组卷工作台</h1><p>为每个部分指定难度与数量，核对库存后生成训练卷。 <a href="#exam-imports">导入外部试卷</a></p></div><span class="mode-note">笔试 · 100 分</span></div><div class="flow-tabs"><button type="button" class="active">笔试组卷</button><button type="button" data-tier-action="oral">口试组合 / 专项</button></div><form id="tier-form" class="studio-form"><div class="hub-panel hub-form"><div class="form-block-head"><span class="form-step">01</span><h2>范围与时长</h2></div><div class="tier-header-grid"><label>学校<select id="tier-school">${Hub.schoolOptions(c.schoolId)}</select></label><label>科目<select id="tier-subject">${school.subjects.map((s) => `<option ${s === c.subject ? 'selected' : ''}>${e(s)}</option>`).join('')}</select></label><label>个人预设<select id="tier-preset"><option value="default">专项训练默认配置（非整卷标准）</option></select></label><label>限时（分钟）<input id="tier-minutes" type="number" min="5" max="240" value="${c.minutes}" required></label></div><details class="help-note"><summary>难度说明</summary><div class="tier-level-legend">${this.data.tiers[c.subject].map((t) => `<span title="${e(t.description)}"><b>${e(t.label)}</b> ${e(t.description)}</span>`).join('')}</div><p class="hub-form-note">${e(this.data.notice)}“混合已标级”可跨档抽取；指定档位只从该档抽取。</p></details><div class="form-block-head section-gap"><span class="form-step">02</span><h2>部分、难度与数量</h2></div>${c.subject === '英语' ? '<button type="button" class="btn secondary flow-space" data-tier-action="english-practice">英语八题型综合练习</button>' : ''}<div id="tier-rows">${c.rows.map((r, i) => (r.count > 0 ? this.rowHTML(r, i) : '')).join('')}<details class="help-note" ${c.rows.every((r) => !r.count) ? 'open' : ''}><summary>其他题型（当前数量为 0）</summary>${c.rows.map((r, i) => (!r.count ? this.rowHTML(r, i) : '')).join('')}</details></div><div class="toolbar flow-space"><button type="button" class="btn secondary" data-tier-action="add">添加另一档位</button><button type="button" class="text-link" data-tier-action="reset">恢复学校默认</button></div><details class="help-note flow-space"><summary>高级设置：材料、主题与去重</summary>${
        c.subject === '英语'
          ? `<fieldset class="flow-topic-field"><legend>阅读 / 完形主题<span>未选择即全部</span></legend>${Object.entries(
              StudyFlow.data.topics,
            )
              .map(
                ([id, l]) =>
                  `<label><input name="tier-topic" type="checkbox" value="${id}" ${c.topics.includes(id) ? 'checked' : ''}>${e(l)}</label>`,
              )
              .join('')}</fieldset>`
          : ''
      }${c.subject === '英语' ? `<label class="hub-check flow-space"><input id="tier-full-reading" type="checkbox" ${c.fullReadingSets ? 'checked' : ''}>阅读只选每篇5题的完整题组（北大默认）</label>` : ''}<div class="flow-dedup"><label><input id="tier-attempted" type="checkbox" ${c.excludeAttempted ? 'checked' : ''}>排除云端已练题</label><label><input id="tier-generated" type="checkbox" ${c.excludeGenerated ? 'checked' : ''}>排除已生成题</label><label><input id="tier-materials" type="checkbox" ${c.excludeMaterials ? 'checked' : ''}>排除已生成篇章</label></div></details><details class="help-note flow-space"><summary>命名与保存个人预设</summary><div class="tier-header-grid"><label>训练卷名称<input id="tier-title" maxlength="120" value="${e(c.name)}"></label><label>保存为个人预设<input id="tier-preset-name" maxlength="80" placeholder="如：北大 阅读专八 完形六级"></label><button class="btn secondary flow-space" type="button" data-tier-action="save-preset">保存配置为预设</button></div></details><div class="studio-actions"><button class="btn primary" type="submit" id="tier-preview-button">核对难度与库存</button><span id="tier-status" class="hub-form-note" role="status"></span></div></div><section id="tier-preview" class="hub-panel flow-space" hidden></section></form><details class="hub-panel flow-space reference-drawer"><summary>题库库存与分级依据</summary><div class="section-top"><div><h2>可用题库</h2></div><button class="btn secondary" data-tier-action="catalog">展开题库与标注依据</button></div><div class="flow-config-table"><table><thead><tr><th>部分 / 单位</th>${this.data.tiers[c.subject].map((t) => `<th>${e(t.label)}</th>`).join('')}</tr></thead><tbody>${this.data.sections[c.subject].map((s) => `<tr><td>${e(s.label)}<br><small>${e(s.unit)}</small></td>${this.data.tiers[c.subject].map((t) => `<td>${this.data.items.filter((x) => x.subject === c.subject && x.section === s.id && x.tier === t.id && (!x.schoolIds || x.schoolIds.includes(c.schoolId))).length}</td>`).join('')}</tr>`).join('')}</tbody></table></div><p class="hub-form-note">上表为该校适用库存，未扣除主题和练习记录；每行旁显示主题筛选、内容去重后的数量，预览再核对云端去重与行间重复。0 表示暂无已标注材料。</p><div id="tier-catalog" hidden></div><details class="flow-space"><summary>怎样补充题库，才能把档位分得更准？</summary><p>优先按“科目 → 档位 → 题型”整理，每档先给2—3套有代表性的完整样卷；零散题也可。题库只需覆盖你最关心的档位，数量多并不能代替答案与分级依据。</p><ul>${this.data.sampleNeeds.map((t) => `<li>${e(t)}</li>`).join('')}</ul><p>英语先补专八 / 专八加阅读与词汇、较容易的完形；数学先补强基、一试、二试并注明选择题或证明题；语文“校招”暂按保送校考理解，研究生档请注明具体专业及考试科目。</p></details></details>`
    this.reviewed = null
    this.updateStocks()
    this.loadPresets()
    AIStudio.attach()
    PublicApp.guestStudio()
    PacketDelivery.attach()
    const warnings = [PublicApp.loadError, PublicApp.importError].filter(Boolean)
    if (warnings.length) {
      const info = document.createElement('div')
      info.className = 'notice'
      info.setAttribute('role', 'status')
      info.textContent = warnings.join(' ')
      const retry = document.createElement('button')
      retry.className = 'btn secondary'
      retry.type = 'button'
      retry.textContent = '重新读取库存'
      retry.onclick = async () => {
        retry.disabled = true
        await PublicApp.loadCatalog()
        if (info.isConnected && StudySession.current()) {
          this.read()
          this.render()
        }
      }
      info.append(retry)
      $('#tier-form').before(info)
    }
    ExamStandards.decorateStudio()
    SchoolTracks.decorateStudio()
  },
  rowHTML(r, i) {
    const e = this.e,
      c = this.config
    return `<div class="tier-row" data-tier-row="${i}"><span class="tier-index">${String(i + 1).padStart(2, '0')}</span><label>部分<select data-tier-field="section">${this.data.sections[c.subject].map((s) => `<option value="${s.id}" ${r.section === s.id ? 'selected' : ''}>${e(s.label)} · ${e(s.unit)}</option>`).join('')}</select></label><label>难度<select data-tier-field="tier"><option value="any" ${r.tier === 'any' ? 'selected' : ''}>混合已标级</option>${this.data.tiers[c.subject].map((t) => `<option value="${t.id}" ${r.tier === t.id ? 'selected' : ''}>${e(t.label)}</option>`).join('')}</select></label><label>数量<input data-tier-field="count" type="number" min="0" max="100" value="${r.count}" required></label><div class="tier-stock"><b data-tier-stock="${i}">—</b><small>可用</small></div><button type="button" class="icon-button" data-tier-action="remove" data-index="${i}" aria-label="删除第${i + 1}行"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 6h12M8 6V4h4v2M6 6l1 10h6l1-10M9 9v4M11 9v4"/></svg></button></div>`
  },
  read() {
    if (!$('#tier-form')) return this.config
    const c = this.config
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
    const stock = DifficultyEngine.inventory(this.data, this.config)
    for (const [i, r] of this.config.rows.entries()) {
      const n = stock(r).length,
        el = document.querySelector(`[data-tier-stock="${i}"]`)
      if (el) {
        el.textContent = n
        el.classList.toggle('flow-warning', n < r.count)
      }
    }
  },
  async state(c) {
    if (!PublicApp.session.authenticated) return {}
    return c.excludeAttempted || c.excludeGenerated || c.excludeMaterials
      ? await StudyFlow.request('/api/study-state')
      : {}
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
      for (const [i, r] of c.rows.entries()) {
        const el = document.querySelector(`[data-tier-stock="${i}"]`)
        if (el) {
          el.textContent = p.stocks[i] ?? '未核对'
          el.classList.toggle('flow-warning', p.stocks[i] != null && p.stocks[i] < r.count)
          if (p.stocks[i] != null && p.stocks[i] < r.count) el.closest('details')?.setAttribute('open', '')
        }
      }
      this.reviewed = p.error ? null : c
      this.confirmation = p.confirmation || null
      $('#tier-preview').hidden = false
      $('#tier-preview').innerHTML =
        `<div class="section-top"><div><span class="hub-kicker">本次难度配置快照</span><h2>${this.e(Hub.schoolById(c.schoolId).short)} · ${this.e(c.subject)} · ${c.minutes}分钟</h2></div><span class="version-pill">${p.error ? '库存不足' : p.count + '小题 / 100分'}</span></div><div class="flow-config-table"><table><thead><tr><th>部分</th><th>指定档位</th><th>需要</th><th>去重及已分配后可用</th></tr></thead><tbody>${c.rows.map((r, i) => (r.count ? `<tr class="${p.stocks[i] != null && p.stocks[i] < r.count ? 'tier-shortage' : ''}"><td>第 ${i + 1} 行 · ${this.e(this.data.sections[c.subject].find((s) => s.id === r.section).label)}</td><td>${this.e(DifficultyEngine.label(this.data, c.subject, r.tier))}</td><td>${r.count}</td><td>${p.stocks[i] ?? '未核对'}${p.stocks[i] != null && p.stocks[i] < r.count ? '（不足）' : ''}</td></tr>` : '')).join('')}</tbody></table></div>${p.error ? `<div class="notice">${this.e(p.error)}</div>` : '<p class="hub-form-note">已核对完整材料与行间重复。各档位随卷保存，打开解析可查看每题的分级依据。</p><button class="btn primary" type="button" data-tier-action="generate">按以上难度生成试卷 ↗</button>'}`
      $('#tier-status').textContent = p.error ? '请调整库存不足的部分。' : '配置已核对，可以生成。'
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
      $('#tier-preset').innerHTML =
        '<option value="default">专项训练默认配置（非整卷标准）</option>' +
        r.records.map((p) => `<option value="${this.e(p.id)}">${this.e(p.title)}</option>`).join('')
      if (this.activePresetId && r.records.some((p) => p.id === this.activePresetId))
        $('#tier-preset').value = this.activePresetId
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
  catalog() {
    const box = $('#tier-catalog')
    box.hidden = !box.hidden
    if (box.hidden) return
    const c = this.config
    box.innerHTML = this.data.items
      .filter((x) => x.subject === c.subject && (!x.schoolIds || x.schoolIds.includes(c.schoolId)))
      .map(
        (x) =>
          `<details class="tier-catalog-item"><summary>${this.e(this.data.sections[c.subject].find((s) => s.id === x.section).label)} · ${this.e(DifficultyEngine.label(this.data, c.subject, x.tier))} · ${this.e(x.title)} <small>${x.questions.length}题 / ${this.e(x.classificationStatus)}</small></summary><p>${this.e(x.reason)}</p><p class="hub-form-note">编号：${this.e(x.id)} · ${this.e(x.questions[0].stem)}</p></details>`,
      )
      .join('')
  },
  async click(action, b) {
    if (this.busy && action !== 'catalog') return
    if (action === 'oral') {
      Hub.renderBaseStudio()
      const mode = $('#hub-mode')
      if (mode) {
        mode.innerHTML = '<option value="oral">口试组合 / 专项</option>'
        Hub.studioFields()
      }
      const tabs =
        '<div class="flow-tabs"><button type="button" data-tier-action="written">← 分部分笔试组卷</button><button class="active" type="button">口试组合 / 专项</button></div>'
      const heading = $('#screen').querySelector('.page-heading')
      if (heading) heading.insertAdjacentHTML('afterend', tabs)
      else $('#screen').insertAdjacentHTML('afterbegin', tabs)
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
    if (action === 'add') {
      this.read()
      this.config.rows.push({
        section: this.config.rows[0].section,
        tier: this.data.tiers[this.config.subject][0].id,
        count: 0,
      })
      this.render()
    }
    if (action === 'remove') {
      this.read()
      if (this.config.rows.length === 1) {
        toast('至少保留一行配置。')
        return
      }
      this.config.rows.splice(Number(b.dataset.index), 1)
      this.render()
    }
    if (action === 'reset') {
      this.reset(this.config.subject, Hub.school)
      this.render()
    }
    if (action === 'generate') await this.generate()
    if (action === 'save-preset') await this.savePreset()
    if (action === 'catalog') this.catalog()
  },
  change(event) {
    const el = event.target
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
