'use strict'
const WritingWorkspace = (() => {
  function catalogue() {
    return [...(StudyFlow.data.writings || []), ...(StudyFlow.data.translations || [])]
  }
  function topic(id, member) {
    const row = catalogue().find((item) => item.materialId === id)
    if (!row) return false
    const ui = WritingUI,
      q = row.questions[0],
      kind = q.kind === 'writing' ? 'writing' : 'translation'
    Hub.page('writing', kind === 'writing' ? '英语作文' : '双向翻译')
    if (!member) {
      ui.guestKind = kind
      ui.guestIndex = StudyFlow.data[kind === 'writing' ? 'writings' : 'translations'].indexOf(row)
      ui.renderGuest()
      return true
    }
    ui.init()
    if (!ui.draft || ui.record) EssayDraft.attach(ui)
    if (ui.draft.materialId !== id) {
      const old = ui.draft
      if (
        ui.dirty &&
        (old.originalText ||
          old.images.length ||
          old.selfReview ||
          !old.materialId ||
          EssayDraft.state(ui)?.pending)
      ) {
        history.replaceState(null, '', '#writing')
        ui.renderEditor()
        toast('已恢复另一份未保存原稿。请先保存，再打开新题目。')
        return true
      }
      const school = row.schoolIds?.includes(Hub.school)
        ? Hub.school
        : row.schoolIds?.find((id) => Hub.schoolById(id)) || Hub.school
      const draft = {
        ...ui.blank(),
        materialId: id,
        kind,
        schoolId: school,
        title: label(row).slice(0, 160),
        prompt: [q.stem, q.text].filter(Boolean).join('\n\n'),
        wordLimit: q.wordLimit ? (q.limitMode === 'approx' ? '约 ' : '') + q.wordLimit + ' 词' : '',
      }
      // Reuse the open slot to preserve its original version guard.
      Object.assign(old, draft)
      EssayDraft.changed(ui)
    }
    ui.renderEditor()
    if (!ui.record) ui.search()
    return true
  }
  function label(row) {
    const q = row.questions[0]
    return q.prompt ? (Hub.schoolById(row.schoolIds?.[0])?.short || '写作') + ' · ' + q.prompt : row.title
  }
  function readSelf(d) {
    const note = $('#essay-self-note'),
      next = $('#essay-self-next')
    if (!note || !next) return
    if (note.value || next.value) d.selfReview = { version: 1, notes: note.value, next: next.value }
    else if (d.selfReview?.version === 1) delete d.selfReview
  }
  function count(text) {
    const han = (String(text).match(/[\p{Script=Han}]/gu) || []).length
    const words = WorkflowEngine.countWords(text)
    return (han ? han + ' 个汉字 · ' : '') + words + ' 个英文词'
  }
  function editor(ui) {
    const draft = ui.draft
    const options = (rows = []) => rows.map((row) => ({ id: row.materialId, label: label(row) }))
    // Empty slots in the new editor own separate roots for the photo strip and file list.
    const screen = $('#screen')
    StudyHome.clear(screen)
    StudyHome.show(screen, StudyFeedback.WritingEditor, {
      draft,
      recorded: !!ui.record,
      title: ui.record?.title || draft.title || (draft.kind === 'translation' ? '翻译练习' : '作文与翻译'),
      school: Hub.schoolById(draft.schoolId)?.short,
      schools: Hub.data.schools.map((school) => ({ id: school.id, label: Hub.schoolLabel(school) })),
      topics: [
        { label: '英语作文', options: options(StudyFlow.data.writings) },
        { label: '双向翻译', options: options(StudyFlow.data.translations) },
      ],
      material: catalogue().find((row) => row.materialId === draft.materialId),
      count: count(draft.originalText),
      grade: AIGrading.props(draft.kind, { manuscript: draft }),
      dateText: (stamp) => Hub.dateText(stamp, true),
    })
    EssayPhotos.showImages()
    EssayReview.restore(ui)
    if (ui.record) ui.search()
  }
  let sequence = 0,
    cursor = null,
    rows = []
  async function search(more = false) {
    const box = $('#essay-records')
    if (!box) return
    const query = $('#essay-query').value.trim()
    const owner = PublicApp.session.userId,
      token = Hub.routeToken,
      seq = ++sequence
    const current = () =>
      box === $('#essay-records') &&
      StudySession.current() &&
      PublicApp.session.userId === owner &&
      seq === sequence &&
      token === Hub.routeToken
    const button = $('[data-flow="more-essays"]')
    const params = new URLSearchParams({ kind: 'essay' })
    if (query) params.set('q', query)
    if (more && cursor?.query === query) {
      params.set('beforeTime', cursor.time)
      params.set('beforeId', cursor.id)
    } else {
      cursor = null
      rows = []
      StudyHome.show(box, StudyFeedback.WritingFiles, { message: '正在查找原稿…' })
    }
    button.disabled = true
    try {
      const response = await Hub.api('?' + params)
      if (!current()) return
      const ids = new Set(rows.map((row) => row.id)),
        size = rows.length
      for (const row of response.records)
        if (!ids.has(row.id) && row.kind === 'essay') {
          rows.push(row)
          ids.add(row.id)
        }
      cursor = response.next ? { ...response.next, query } : null
      button.hidden = !cursor
      StudyHome.show(box, StudyFeedback.WritingFiles, {
        rows: rows.map((row) => ({
          id: row.id,
          title: row.title,
          school: Hub.schoolById(row.schoolId)?.short || '',
          subtype: row.subtype,
          date: Hub.dateText(row.updatedAt, true),
          revision: row.revision,
        })),
        message: rows.length ? '' : query ? '没有匹配的原稿。' : '已保存的原稿会显示在这里。',
      })
      if (size) box.querySelectorAll('h3 a')[size]?.focus()
    } catch (error) {
      if (!current()) return
      if (rows.length) toast(error.message)
      else StudyHome.show(box, StudyFeedback.WritingFiles, { message: error.message })
    } finally {
      if (current()) button.disabled = false
    }
  }
  return Object.freeze({ topic, editor, search, readSelf, count })
})()
