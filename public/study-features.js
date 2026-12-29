'use strict'
// Only allowlisted, same-origin scripts can enter this registry. The URL is
// never derived from the current hash, the API response or user data.
const StudyFeatures = (() => {
  const definitions = {
    practiceLayout: { label: '练习页面样式', scripts: [] },
    packetView: { label: '试卷作答', scripts: [] },
    searchView: { label: '全站搜索', scripts: [] },
    homeView: {
      label: '今日学习',
      scripts: [['study-home.js?v=aada76e065ba', () => typeof StudyHome !== 'undefined' && typeof StudyHome.mount === 'function']],
    },
    mistakeLibrary: {
      label: '错题库',
      scripts: [['mistake-library.js?v=4c3cf0a1db17', () => typeof MistakeLibrary !== 'undefined']],
    },
    reviewQueue: {
      label: '复习队列',
      scripts: [['review-schedule.js?v=1d6e65bba51f', () => typeof ReviewSchedule !== 'undefined']],
    },
    archiveView: {
      label: '学习档案',
      scripts: [['study-archive.js?v=756793371292', () => typeof StudyArchive !== 'undefined']],
    },
    reportView: {
      label: '学习报告',
      scripts: [
        ['report-workspace.js?v=48afc6f8c4bf', () => typeof ReportWorkspace !== 'undefined'],
        ['report-training.js?v=ef8aa5c782ee', () => typeof ReportTraining !== 'undefined'],
      ],
    },
    reviewView: {
      label: '错题复习',
      scripts: [['mistake-review.js?v=57282f3215b7', () => typeof MistakeReview !== 'undefined']],
    },
    writingView: {
      label: '作文与翻译',
      scripts: [
        ['essay-photos.js?v=0fd1b4c19530', () => typeof EssayPhotos !== 'undefined'],
        ['essay-draft.js?v=154b81cc91ec', () => typeof EssayDraft !== 'undefined'],
        ['essay-review.js?v=0b29c9539bb8', () => typeof EssayReview !== 'undefined'],
        ['writing-workspace.js?v=464a7351a22b', () => typeof WritingWorkspace !== 'undefined'],
        ['writing.js?v=d7e2a56857eb', () => typeof WritingUI !== 'undefined'],
      ],
    },
    oralView: {
      label: '口试训练',
      scripts: [
        ['oral-capture.js?v=8118b56eaff8', () => typeof OralCapture !== 'undefined'],
        ['oral-clock.js?v=4f8856c4fbff', () => typeof OralClock !== 'undefined'],
        ['oral-attempt.js?v=8ccf3c2d22f0', () => typeof OralAttempt !== 'undefined'],
        ['oral-workspace.js?v=65d17170c195', () => typeof OralWorkspace !== 'undefined'],
      ],
    },
    fixedView: {
      label: '模拟卷作答与复盘',
      scripts: [['fixed-workspace.js?v=ad04892da780', () => typeof FixedWorkspace !== 'undefined']],
    },
    studioView: {
      label: '组卷工作台',
      scripts: [
        ['school-directory.js?v=2fc60f106a43', () => typeof SchoolDirectory !== 'undefined'],
        ['studio-workspace.js?v=4b66c2e9ee69', () => typeof StudioView !== 'undefined'],
      ],
    },
    directory: {
      label: '学校训练方向',
      scripts: [
        ['school-directory.js?v=2fc60f106a43', () => typeof SchoolDirectory !== 'undefined'],
        ['school-workspace.js?v=ab9266624dac', () => typeof SchoolWorkspace !== 'undefined'],
      ],
    },
    admissions: {
      label: '招生与择校',
      scripts: [['admissions.js?v=0bfe50314d80', () => typeof Admissions !== 'undefined']],
    },
    centers: {
      label: '资料与任务',
      scripts: [['library-center.js?v=0359aa725e88', () => typeof LibraryCenter !== 'undefined']],
    },
    projects: {
      label: '研究项目',
      scripts: [
        ['project-workbench.js?v=9d9394beb225', () => typeof ProjectWorkbench !== 'undefined'],
        ['research-projects.js?v=4877af634d51', () => typeof ResearchProjects !== 'undefined'],
      ],
    },
    network: {
      label: '知识图谱',
      scripts: [['knowledge-graph.js?v=e42fd929d2d7', () => typeof KnowledgeGraph !== 'undefined']],
    },
    references: {
      label: '文献库',
      scripts: [['references.js?v=9e7327534f3b', () => typeof References !== 'undefined']],
    },
    research: {
      label: '深度研究',
      scripts: [['deep-research.js?v=4d0176dd56da', () => typeof DeepResearch !== 'undefined']],
    },
    results: {
      label: '研究成果',
      scripts: [['research-results.js?v=346be2d4b048', () => typeof ResearchResults !== 'undefined']],
    },
    imports: {
      label: '试卷导入',
      scripts: [
        ['exam-import-parser.js?v=214db41d7761', () => typeof ExamImportParser !== 'undefined'],
        ['exam-pdf.js?v=3c274dd2dba7', () => typeof readExamPdf !== 'undefined'],
        ['exam-imports.js?v=4e7ab985b3de', () => typeof ExamImports !== 'undefined'],
      ],
    },
  }
  // A route can require several independent React panels. Load the shared
  // renderer once, even when the visitor opens a deep link before Today.
  const views = {
    exams: ['study-view-exams.js?v=7da97d3fa7d1', () => typeof StudyExams !== 'undefined'],
    feedback: ['study-view-feedback.js?v=13918df1f3ed', () => typeof StudyFeedback !== 'undefined'],
    progress: ['study-view-progress.js?v=eaa9fd8938b9', () => typeof StudyProgress !== 'undefined'],
    research: ['study-view-research.js?v=0add29516db9', () => typeof StudyResearch !== 'undefined'],
    search: ['study-view-search.js?v=d1797236ff13', () => typeof StudySearch !== 'undefined'],
  }
  const needs = {
    searchView: ['search'],
    packetView: ['exams', 'feedback'],
    fixedView: ['exams'],
    studioView: ['exams'],
    writingView: ['feedback'],
    oralView: ['feedback'],
    reviewQueue: ['progress'],
    mistakeLibrary: ['progress'],
    reviewView: ['progress'],
    reportView: ['progress'],
    archiveView: ['progress'],
    projects: ['research'],
    network: ['research'],
  }
  const scripts = new Map()
  function load([file, registered]) {
    if (registered()) return Promise.resolve()
    if (scripts.has(file)) return scripts.get(file)
    const pending = new Promise((resolve, reject) => {
      const script = document.createElement('script')
      script.async = true
      script.src = file
      const failed = () => {
        script.remove()
        scripts.delete(file)
        reject(Error('页面资源暂不可用。'))
      }
      script.onerror = failed
      script.onload = () => {
        if (registered()) resolve()
        else failed()
      }
      document.head.append(script)
    })
    scripts.set(file, pending)
    return pending
  }
  // Template contents are inert. Insert a real link at its original position
  // so cascade order is independent of navigation and network completion order.
  const styles = new Map()
  function loadStyle(slot) {
    if (styles.has(slot)) return styles.get(slot)
    const link = slot.content.firstElementChild?.cloneNode()
    if (link?.rel !== 'stylesheet' ||
        !/^(?:study-entry\/)?[a-z-]+\.css\?v=[a-f0-9]{12}$/.test(link.getAttribute('href'))) {
      return Promise.reject(Error('未登记的页面样式。'))
    }
    const pending = new Promise((resolve, reject) => {
      link.onload = () => resolve()
      link.onerror = () => {
        link.remove()
        styles.delete(slot)
        reject(Error('页面样式暂不可用。'))
      }
      slot.before(link)
    })
    styles.set(slot, pending)
    return pending
  }
  function has(key) {
    return Object.hasOwn(definitions, key)
  }
  function label(key) {
    if (has(key)) return definitions[key].label
  }
  function ready(key) {
    if (!has(key)) return Promise.reject(Error('页面没有登记。'))
    const pending = definitions[key].scripts.map(load)
    for (const slot of document.querySelectorAll('head > template[data-study-style~="' + key + '"]'))
      pending.push(loadStyle(slot))
    if (Object.hasOwn(needs, key)) {
      pending.push(load(definitions.homeView.scripts[0]).then(() =>
        Promise.all(needs[key].map(name => load(views[name]))),
      ))
    }
    return Promise.all(pending)
  }
  return { has, label, ready }
})()
