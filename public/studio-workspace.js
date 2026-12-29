'use strict'
// Preserve the engine, eligibility and inventory snapshots outside React.
// The form keeps its native input state during stock, preview and preset updates.
const StudioView = (() => {
  function scope(studio) {
    const { config, data } = studio
    return { config, sections: data.sections[config.subject], tiers: data.tiers[config.subject] }
  }
  function inventory(studio) {
    const { config, sections, tiers } = scope(studio)
    const items = studio.data.items.filter((item) =>
      item.subject === config.subject && (!item.schoolIds || item.schoolIds.includes(config.schoolId)))
    return { sections, tiers, items }
  }
  function presets(select, records, active) {
    if (!select) return
    StudyHome.show(select, StudyExams.PresetOptions, { records })
    select.value = active && records.some((record) => record.id === active) ? active : 'default'
  }
  function page(studio, school, undoIndex) {
    const screen = $('#screen')
    StudyHome.clear(screen)
    screen.replaceChildren?.()
    StudyHome.show(screen, StudyExams.Studio, {
      ...scope(studio), school, schools: Hub.data.schools,
      standard: SchoolDirectory.standard(school, ExamStandards.data.schools),
      languages: Hub.data.languages, language: SchoolTracks.language(school.id),
      presetName: studio.presetName, topics: StudyFlow.data.topics,
      notice: studio.data.notice, sampleNeeds: studio.data.sampleNeeds,
      authenticated: PublicApp.session.authenticated, undoIndex,
      warning: [PublicApp.loadError, PublicApp.importError].filter(Boolean).join(' '),
      async reload(button) {
        button.disabled = true
        await PublicApp.loadCatalog()
        if (button.isConnected && StudySession.current()) {
          studio.read()
          studio.render()
        }
      },
    })
    presets($('#tier-preset'), [])
    const matrix = document.getElementById('build-matrix')
    if (matrix) StudyHome.show(matrix, StudyExams.InventoryMatrix, inventory(studio))
  }
  function outline(studio, stocks, confirmed) {
    const box = document.getElementById('build-outline')
    if (box) StudyHome.show(box, StudyExams.StudioOutline, { ...scope(studio), stocks, confirmed })
  }
  function stock(studio, checked) {
    const c = studio.config
    const index = checked ? null : DifficultyEngine.inventory(studio.data, c)
    const count = c.rows.map((row, i) => (checked ? checked.stocks[i] : index(row).length))
    const matrixHost = document.getElementById('build-matrix')
    if (checked && matrixHost) {
      StudyHome.show(matrixHost, StudyExams.InventoryMatrix, inventory(studio))
      const catalog = document.getElementById('tier-catalog')
      if (catalog && !catalog.hidden)
        toggleCatalog(studio, document.querySelector('[data-tier-action=catalog]'))
    }
    c.rows.forEach((row, i) => {
      const label = document.querySelector(`[data-tier-stock="${i}"]`)
      if (!label) return
      const unit = studio.data.sections[c.subject].find((section) => section.id === row.section)?.unit || ''
      const short = count[i] != null && count[i] < row.count
      label.textContent = count[i] == null ? '—' : String(count[i])
      label.classList.toggle('flow-warning', short)
      const control = label.closest('[data-tier-row]')
      control?.classList.toggle('build-short', short)
      const caption = label.nextElementSibling
      if (caption)
        caption.textContent =
          count[i] == null
            ? '未核对'
            : short
              ? '缺 ' + (row.count - count[i]) + unit
              : (checked ? '可用' : '初筛') + '（' + unit + '）'
      if (short && checked) control?.closest('details')?.setAttribute('open', '')
    })
    outline(studio, count, checked)
  }
  function focusRow(index, field = 'count') {
    if (!Number.isInteger(index) || index < 0) return
    const row = document.querySelector(`[data-tier-row="${index}"]`)
    if (!row) return
    const details = row.closest('details')
    if (details) details.open = true
    const input = row.querySelector(`[data-tier-field="${field}"]`)
    input?.focus({ preventScroll: true })
    row.scrollIntoView({ block: 'center', behavior: 'instant' })
  }
  function preview(studio, result) {
    StudyHome.show($('#tier-preview'), StudyExams.StudioPreview, {
      ...scope(studio), result, school: Hub.schoolById(studio.config.schoolId),
    })
  }
  function toggleCatalog(studio, button) {
    const box = document.getElementById('tier-catalog')
    box.hidden = !box.hidden
    button.setAttribute('aria-expanded', String(!box.hidden))
    button.textContent = (box.hidden ? '展开' : '收起') + '题库与标注依据'
    if (box.hidden) StudyHome.clear(box)
    else StudyHome.show(box, StudyExams.Catalog, inventory(studio))
  }
  return { page, stock, focusRow, preview, toggleCatalog, presets }
})()
