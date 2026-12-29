'use strict'
// Keep each preview tied to this report, owner and form generation. The
// confirmation re-reads the inventory and checks the earlier receipt.
const ReportTraining = {
  serial: 0,
  async open(topic) {
    const box = document.getElementById('report-practice-panel')
    if (!box || !StudySession.current()) return
    const request = ++this.serial, token = Hub.routeToken, owner = PublicApp.session.userId
    const active = () => token === Hub.routeToken && request === this.serial && box.isConnected &&
      owner === PublicApp.session.userId && StudySession.current()
    const message = text => StudyHome.show(box, StudyProgress.ProgressMessage, { text })
    message('正在读取专项题库…')
    box.focus({ preventScroll: true })
    box.scrollIntoView({ block: 'start', behavior: 'instant' })
    try {
      await StudyResources.ready(['schools', 'workflows', 'difficulty', 'catalog'])
    } catch (error) {
      if (active()) message(error.message)
      return
    }
    if (!active()) return
    const { subject, tag } = topic
    const available = Hub.data.schools.filter(s => !s.outlineOnly && s.subjects.includes(subject))
    if (!available.length || !Object.hasOwn(TierStudio.data.tiers, subject) ||
        !Object.hasOwn(TierStudio.data.sections, subject)) {
      message('该科目暂无可用分级题库，请通过原记录复习。')
      return
    }
    const tagged = item => item.questions.some(q => q.tag === tag)
    const matching = TierStudio.data.items.filter(item => item.subject === subject && tagged(item))
    const schools = available.map(school => ({
      id: school.id,
      label: school.short,
      sections: TierStudio.data.sections[subject]
        .filter(section => matching.some(item => item.section === section.id &&
          (!item.schoolIds || item.schoolIds.includes(school.id))))
        .map(section => ({ id: section.id, label: section.label + ' · ' + section.unit })),
    }))
    async function preview(config, current) {
      const live = () => active() && current()
      async function inventory() {
        if (!live()) return
        const state = await TierStudio.state(config)
        if (!live()) return
        await PublicApp.refreshPrivateImports()
        if (!live()) return
        // Resolve material aliases and deduplication across the full library
        // before narrowing to this tag.
        const items = DifficultyEngine.available(TierStudio.data, config, config.rows[0], state).filter(tagged)
        return { data: { ...TierStudio.data, items }, state }
      }
      const pool = await inventory()
      if (!live() || !pool) return
      const p = DifficultyEngine.preview(pool.data, config, pool.state, Math.random)
      if (p.error) throw Error(p.error)
      const skipped = pool.state.skipped || 0
      let confirming = false
      return {
        stock: p.stocks[0], count: p.count, skipped,
        async confirm() {
          if (Hub.busy || confirming || !live()) return
          confirming = true
          try {
            const fresh = await inventory()
            if (!live() || !fresh) return
            if (skipped !== (fresh.state.skipped || 0)) throw Error('可核对的历史档案已变化，请重新预览。')
            const packet = DifficultyEngine.confirmPacket(fresh.data, config, Hub.data, fresh.state, p.confirmation)
            packet.note += ' 学习报告专项，按知识点匹配完整题组。练习卷仅供自测。'
            await Hub.createPacket(packet, live)
          } finally {
            confirming = false
          }
        },
      }
    }
    StudyHome.show(box, StudyProgress.ReportTraining, {
      key: request, subject, tag, schools, preview, tiers: TierStudio.data.tiers[subject],
      initialSchool: schools.some(s => s.id === Hub.school) ? Hub.school : schools[0].id,
    })
  },
}
