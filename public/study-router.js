'use strict'
function openStudyDestination(hash, push) {
  if (!StudySession.current()) return
  const destination = StudyRoutes.resolve(hash, PublicApp.session, Hub.packet?.id)
  const next = '#' + destination.target
  if (!ExamWorkspace.allowNavigation(next, !push)) return
  if (currentView === 'writing' && typeof EssayPhotos !== 'undefined' && !EssayPhotos.route(push)) return
  WorkTabs.before(next)
  if (currentView === 'studio' && typeof TierStudio !== 'undefined') TierStudio.leave?.()
  Today.leave()
  if (typeof ResearchProjects !== 'undefined') ResearchProjects.leave?.()
  if (typeof KnowledgeGraph !== 'undefined') KnowledgeGraph.leave()
  if (typeof References !== 'undefined') References.leave()
  if (typeof DeepResearch !== 'undefined') DeepResearch.leave()
  if (typeof ResearchResults !== 'undefined') ResearchResults.leave()
  if (typeof ExamImports !== 'undefined') ExamImports.leave()
  Hub.leave()
  if (currentPaper) {
    pauseAll()
    FixedWorkspace.leave()
  }
  if (typeof StudyHome !== 'undefined') StudyHome.clear?.(document.getElementById('screen'))
  currentPaper = null
  if (push && location.hash !== next) history.pushState(null, '', next)
  return StudyResources.show(destination, presentStudyDestination)
}

function presentStudyDestination(destination) {
  const { key: view, deep, gate } = destination
  if (deep) {
    if (gate) {
      Hub.page('saved', '学习档案')
      PublicApp.gate()
    } else if (!openStudyDetail(destination)) {
      Hub.page('today', '学习资料')
      Hub.errorPage('请检查链接，或从对应栏目重新打开。', '没有找到这份学习资料')
    }
  } else {
    currentView = view
    showAnswers = false
    wrongOnly = false
    const parent = ['report', 'feedback'].includes(view) ? 'saved' : view
    const active = StudyRoutes.activeModule(view)
    document.querySelectorAll('[data-view]').forEach((el) => {
      el.classList.toggle('active', el.dataset.view === active)
      el.setAttribute(
        'aria-current',
        el.dataset.view === view ? 'page' : el.dataset.view === active ? 'location' : 'false',
      )
    })
    setBreadcrumb(parent, names[view])
    if (gate) PublicApp.gate(names[view])
    else renderStudyView(view)
    window.scrollTo({ top: 0, behavior: 'instant' })
  }
  WorkTabs.after()
}

function openStudyDetail({ key, parts, target }) {
  const id = parts[1]
  switch (key) {
    case 'oral':
      if (!Hub.schoolById(id)?.languageIds.includes(parts[2])) return false
      Hub.school = id
      SchoolTracks.setLinkedLanguage(id, parts[2])
      Hub.page('oral', '口试训练')
      Hub.renderOralBank()
      return true
    case 'paper':
      return FixedWorkspace.open(id, parts[3])
    case 'fixed-review':
      return FixedWorkspace.showReceipt(id, parts[3])
    case 'material':
      Hub.page('community', id === 'new' ? '发布资料' : '共享资料')
      if (id === 'new') PublicApp.form()
      else PublicApp.detail(id)
      break
    case 'exam-standard':
      if (!Object.hasOwn(ExamStandards.data.schools, id)) return false
      Hub.page('schools', '考试标准')
      ExamStandards.render(id)
      break
    case 'projects':
      Hub.page('projects', '研究项目')
      ResearchProjects.render(id)
      return true
    case 'reviews':
      ReviewSchedule.open(id)
      break
    case 'saved':
      Hub.page('saved', '学习档案')
      StudyFlow.renderArchive(id, parts[2])
      break
    case 'mistake':
      Hub.page('mistakes', '错题分析与复习')
      MistakeUI.load(id, parts[2] === 'redo')
      break
    case 'writing':
      return WritingWorkspace.topic(id, PublicApp.session.authenticated)
    case 'essay':
      Hub.page('writing', '作文与翻译')
      WritingUI.load(id)
      break
    case 'preset':
      Hub.page('studio', '个人预设')
      TierStudio.loadPreset(id, true)
      break
    case 'attempt':
      Hub.page('saved', '练习复盘')
      Hub.loadAttempt(id)
      break
    case 'school':
    case 'task':
    case 'packet':
    case 'run':
      return Hub.route(target)
    default:
      return false
  }
  return true
}

function renderStudyView(view) {
  // One router guards the React home and all legacy mount points.
  if (view === 'today') return Today.render()
  const member = PublicApp.session.authenticated
  switch (view) {
    case 'admissions':
      return Admissions.render()
    case 'library-center':
    case 'task-center':
      return LibraryCenter.render(view)
    case 'projects':
      return ResearchProjects.render()
    case 'knowledge-graph':
      return KnowledgeGraph.render()
    case 'references':
      return References.render()
    case 'deep-research':
      return DeepResearch.render()
    case 'research-results':
      return ResearchResults.render()
    case 'exam-imports':
      return ExamImports.render()
    case 'community':
      return PublicApp.render()
    case 'schools':
      return Hub.renderSchools()
    case 'oral':
      return Hub.renderOralBank()
    case 'studio':
      return TierStudio.render()
    case 'writing':
      return member ? WritingUI.renderHome() : WritingUI.renderGuest()
    case 'reviews':
      return ReviewSchedule.open()
    case 'mistakes':
      return member ? MistakeUI.renderHome() : StudyFlow.renderGuestCorrections()
    case 'saved':
      return StudyFlow.renderArchive()
    case 'standards':
      return QualityUI.standards()
    case 'report':
      return QualityUI.report()
    case 'feedback':
      return QualityUI.feedback()
    case 'library':
      return renderLibrary()
    case 'sources':
      return renderSources()
    case 'blueprint':
      return renderBlueprint()
    case 'records':
      return renderRecords()
    default:
      throw Error('没有注册此学习页面。')
  }
}
