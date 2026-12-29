'use strict'
// Only allowlisted, same-origin scripts can enter this registry. The URL is
// never derived from the current hash, the API response or user data.
const StudyFeatures = (() => {
  const definitions = {
    homeView: {
      label: '今日学习',
      scripts: [['study-home.js?v=36446f0e44ac', () => typeof StudyHome !== 'undefined' && typeof StudyHome.mount === 'function']],
    },
    mistakeLibrary: {
      label: '错题库',
      scripts: [['mistake-library.js?v=69651cfe783a', () => typeof MistakeLibrary !== 'undefined']],
    },
    reviewQueue: {
      label: '复习队列',
      scripts: [['review-schedule.js?v=71a2c6620370', () => typeof ReviewSchedule !== 'undefined']],
    },
    archiveView: {
      label: '学习档案',
      scripts: [['study-archive.js?v=b3649b2c03cd', () => typeof StudyArchive !== 'undefined']],
    },
    reportView: {
      label: '学习报告',
      scripts: [
        ['report-workspace.js?v=a28e0823af6a', () => typeof ReportWorkspace !== 'undefined'],
        ['report-training.js?v=0eb5991fc1fc', () => typeof ReportTraining !== 'undefined'],
      ],
    },
    reviewView: {
      label: '错题复习',
      scripts: [['mistake-review.js?v=4d6245325e74', () => typeof MistakeReview !== 'undefined']],
    },
    writingView: {
      label: '作文与翻译',
      scripts: [
        ['essay-photos.js?v=fc1881f932fe', () => typeof EssayPhotos !== 'undefined'],
        ['essay-draft.js?v=c88e08bd0510', () => typeof EssayDraft !== 'undefined'],
        ['essay-review.js?v=47a7e78f91a7', () => typeof EssayReview !== 'undefined'],
        ['writing-workspace.js?v=1fc1c92c0a61', () => typeof WritingWorkspace !== 'undefined'],
        ['writing.js?v=119a42dfaa8f', () => typeof WritingUI !== 'undefined'],
      ],
    },
    oralView: {
      label: '口试训练',
      scripts: [
        ['oral-capture.js?v=8118b56eaff8', () => typeof OralCapture !== 'undefined'],
        ['oral-clock.js?v=4f8856c4fbff', () => typeof OralClock !== 'undefined'],
        ['oral-attempt.js?v=8ccf3c2d22f0', () => typeof OralAttempt !== 'undefined'],
        ['oral-workspace.js?v=8cf82b459d23', () => typeof OralWorkspace !== 'undefined'],
      ],
    },
    fixedView: {
      label: '模拟卷作答与复盘',
      scripts: [['fixed-workspace.js?v=7a50f90a5488', () => typeof FixedWorkspace !== 'undefined']],
    },
    studioView: {
      label: '组卷工作台',
      scripts: [
        ['school-directory.js?v=2fc60f106a43', () => typeof SchoolDirectory !== 'undefined'],
        ['studio-workspace.js?v=39d197b0a0ca', () => typeof StudioView !== 'undefined'],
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
        ['project-workbench.js?v=255dc39db912', () => typeof ProjectWorkbench !== 'undefined'],
        ['research-projects.js?v=981f8f1418a5', () => typeof ResearchProjects !== 'undefined'],
      ],
    },
    network: {
      label: '知识图谱',
      scripts: [['knowledge-graph.js?v=5476e3823837', () => typeof KnowledgeGraph !== 'undefined']],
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
  function has(key) {
    return Object.hasOwn(definitions, key)
  }
  function label(key) {
    if (has(key)) return definitions[key].label
  }
  function ready(key) {
    if (!has(key)) return Promise.reject(Error('页面没有登记。'))
    return Promise.all(definitions[key].scripts.map(load))
  }
  return { has, label, ready }
})()
