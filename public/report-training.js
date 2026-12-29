'use strict'
// The preview belongs to one report, form configuration and owner session.
const ReportTraining = {
  serial: 0,
  async open(t) {
    const box = document.getElementById('report-practice-panel')
    if (!box) return
    const request = ++this.serial,
      token = Hub.routeToken
    const active = (id) =>
      token === Hub.routeToken && id === this.serial && box.isConnected && StudySession.current()
    box.tabIndex = -1
    box.textContent = '正在读取专项题库…'
    box.focus({ preventScroll: true })
    box.scrollIntoView({ block: 'start', behavior: 'instant' })
    try {
      await StudyResources.ready(['schools', 'workflows', 'difficulty', 'catalog'])
    } catch (error) {
      if (active(request)) box.textContent = error.message
      return
    }
    if (!active(request)) return
    const e = (v) => escapeHTML(String(v ?? ''))
    const schools = Hub.data.schools.filter((s) => !s.outlineOnly && s.subjects.includes(t.subject))
    if (
      !schools.length ||
      !Object.hasOwn(TierStudio.data.tiers, t.subject) ||
      !Object.hasOwn(TierStudio.data.sections, t.subject)
    ) {
      box.textContent = '该科目暂无可用分级题库，请通过原记录复习。'
      return
    }
    box.innerHTML =
      '<section class="hub-panel hub-form flow-space"><h2>专项训练 · ' +
      e(t.subject + ' / ' + t.tag) +
      '</h2><p>只选包含该知识点的完整题组，其他知识点可能同时出现。默认排除已练和已生成题，不降档、不自动生成；可修改后重新预览。</p><label>学校<select data-rp-school>' +
      schools
        .map(
          (s) =>
            '<option value="' +
            e(s.id) +
            '" ' +
            (s.id === Hub.school ? 'selected' : '') +
            '>' +
            e(s.short) +
            '</option>',
        )
        .join('') +
      '</select></label><label>题型<select data-rp-section></select></label><label>难度<select data-rp-tier><option value="any">混合已标级</option>' +
      TierStudio.data.tiers[t.subject]
        .map((v) => '<option value="' + e(v.id) + '">' + e(v.label) + '</option>')
        .join('') +
      '</select></label><label>完整题组数量<select data-rp-count><option>1</option><option>2</option><option>3</option></select></label><label>预计时长<select data-rp-minutes><option>10</option><option selected>15</option><option>20</option><option>25</option></select> 分钟</label><label><input type="checkbox" data-rp-repeat> 明确允许已练 / 已生成题重复</label><button class="btn secondary" data-rp-preview>核对真实库存与配置</button><div data-rp-result role="status"></div></section>'
    const section = box.querySelector('[data-rp-section]'),
      result = box.querySelector('[data-rp-result]'),
      school = box.querySelector('[data-rp-school]')
    const invalidate = () => {
      this.serial++
      result.replaceChildren()
    }
    const sections = () => {
      section.replaceChildren()
      for (const s of TierStudio.data.sections[t.subject])
        if (
          TierStudio.data.items.some(
            (x) =>
              x.subject === t.subject &&
              x.section === s.id &&
              (!x.schoolIds || x.schoolIds.includes(school.value)) &&
              x.questions.some((q) => q.tag === t.tag),
          )
        ) {
          const option = document.createElement('option')
          option.value = s.id
          option.textContent = s.label + ' · ' + s.unit
          section.append(option)
        }
      if (!section.options.length)
        result.textContent = '该学校题库没有精确匹配的知识点。请从原错题记录复习，或明确选择其他学校。'
    }
    box.querySelectorAll('select,input').forEach(
      (el) =>
        (el.onchange = () => {
          invalidate()
          if (el === school) sections()
        }),
    )
    sections()
    const read = () => ({
      schema: 'tiers-v1',
      schoolId: school.value,
      subject: t.subject,
      name: ('知识点专项 · ' + t.tag).slice(0, 120),
      minutes: Number(box.querySelector('[data-rp-minutes]').value),
      topics: [],
      fullReadingSets: false,
      excludeAttempted: !box.querySelector('[data-rp-repeat]').checked,
      excludeGenerated: !box.querySelector('[data-rp-repeat]').checked,
      excludeMaterials: !box.querySelector('[data-rp-repeat]').checked,
      rows: [
        {
          section: section.value,
          tier: box.querySelector('[data-rp-tier]').value,
          count: Number(box.querySelector('[data-rp-count]').value),
        },
      ],
    })
    const preview = box.querySelector('[data-rp-preview]')
    const inventory = async (c, id) => {
      const state = await TierStudio.state(c)
      if (!active(id)) return
      await PublicApp.refreshPrivateImports()
      if (!active(id)) return
      if (JSON.stringify(c) !== JSON.stringify(read())) throw Error('配置已变化，请重新核对。')
      // Resolve aliases and material deduplication across the full library
      // before narrowing to this topic, not just within the selected tag.
      const items = DifficultyEngine.available(TierStudio.data, c, c.rows[0], state).filter((x) =>
        x.questions.some((q) => q.tag === t.tag),
      )
      return { data: { ...TierStudio.data, items }, state }
    }
    preview.onclick = async () => {
      if (!section.value) {
        result.textContent = '没有匹配题型。'
        return
      }
      const serial = ++this.serial,
        config = read()
      preview.disabled = true
      result.textContent = '正在核对库存…'
      try {
        const pool = await inventory(config, serial)
        if (!active(serial) || !pool) return
        const p = DifficultyEngine.preview(pool.data, config, pool.state, Math.random)
        if (p.error) throw Error(p.error)
        const skipped = pool.state.skipped || 0
        result.innerHTML =
          '<p>精确匹配 ' +
          p.stocks[0] +
          ' 组，拟生成 ' +
          p.count +
          ' 小题 / ' +
          config.minutes +
          ' 分钟。' +
          (config.excludeAttempted ? '已启用去重。' : '已允许重复。') +
          (skipped ? '有 ' + skipped + ' 份格式异常档案未参与去重。' : '') +
          '</p><button type="button" class="btn primary">确认生成专项训练卷</button>'
        const confirm = result.querySelector('button')
        confirm.onclick = async () => {
          if (Hub.busy || confirm.disabled || !active(serial)) return
          confirm.disabled = true
          try {
            const fresh = await inventory(config, serial)
            if (!active(serial) || !fresh) return
            if (skipped !== (fresh.state.skipped || 0)) throw Error('可核对的历史档案已变化，请重新预览。')
            const packet = DifficultyEngine.confirmPacket(
              fresh.data,
              config,
              Hub.data,
              fresh.state,
              p.confirmation,
            )
            packet.note += ' 学习报告专项，按知识点匹配完整题组。练习卷仅供自测。'
            await Hub.createPacket(packet, () => active(serial))
          } catch (error) {
            if (active(serial)) result.textContent = error.message
          } finally {
            confirm.disabled = false
          }
        }
      } catch (error) {
        if (active(serial)) result.textContent = error.message
      } finally {
        preview.disabled = false
      }
    }
  },
}
