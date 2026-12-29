// Stable module IDs are shared by the study hash router, the literature
// static build and the server-rendered research pages. A study-to-study link
// stays in this document so guarded editors and running timers see the change.
export const studyLabels = {
  today: '今日学习',
  admissions: '保送择校',
  schools: '学校中心',
  studio: '组卷工作台',
  'exam-imports': '试卷导入',
  community: '共享题库',
  library: '三科模拟卷',
  standards: '考试标准',
  sources: '原始样卷',
  blueprint: '题型蓝图',
  oral: '口试训练',
  writing: '作文与翻译',
  mistakes: '错题库',
  reviews: '复习队列',
  projects: '研究项目',
  references: '学术文献',
  'deep-research': 'AI 深度研究',
  'research-results': '研究成果',
  'library-center': '统一资料库',
  saved: '学习档案',
  'knowledge-graph': '知识图谱',
  'task-center': '任务中心',
  report: '学习报告',
  feedback: '我的反馈',
  records: '旧版本机记录',
} as const
export const researchPaths = {
  literature: '/literature',
  humanities: '/humanities',
  notes: '/reading-notes',
  japanese: '/literature?language=ja#library',
  review: '/literature#review',
} as const
export type Destination = keyof typeof studyLabels | keyof typeof researchPaths
export type ModuleItem = readonly [Destination, string]
export type Surface = 'study' | 'research'
export function workspaceHref(id: Destination, from: Surface = 'research') {
  if (Object.hasOwn(researchPaths, id)) return researchPaths[id as keyof typeof researchPaths]
  if (!Object.hasOwn(studyLabels, id)) throw Error('没有登记该入口。')
  return (from === 'study' ? '#' : '/#') + id
}

export const modules = [
  ['today', '今日学习'],
  ['admissions', '保送备考'],
  ['literature', '全球文学'],
  ['humanities', '数字人文'],
  ['projects', '研究工作台'],
  ['library-center', '我的资料'],
  ['notes', '研究与读书笔记'],
  ['references', '学术文献'],
] as const satisfies readonly ModuleItem[]

type Section = readonly [string, string, string, number, readonly ModuleItem[]]
const sections: Section[] = [
  [
    '招生与择校',
    'ejiri',
    '骏州江尻',
    56988,
    [
      ['admissions', '保送信息与择校'],
      ['schools', '学校中心'],
    ],
  ],
  [
    '笔试工作区',
    'ejiri',
    '骏州江尻',
    56988,
    [
      ['studio', '组卷与题库'],
      ['exam-imports', '试卷导入'],
      ['community', '共享题库'],
      ['library', '模拟卷'],
      ['standards', '考试标准'],
      ['sources', '原始样卷'],
      ['blueprint', '题型蓝图'],
    ],
  ],
  [
    '专项训练',
    'ejiri',
    '骏州江尻',
    56988,
    [
      ['oral', '口试训练'],
      ['writing', '作文与翻译'],
      ['mistakes', '错题复习'],
    ],
  ],
  [
    '研究工作台',
    'bridge',
    '河景与桥',
    54349,
    [
      ['projects', '研究项目'],
      ['references', '学术文献'],
      ['deep-research', 'AI 深度研究'],
      ['research-results', '研究成果'],
      ['notes', '研究笔记'],
    ],
  ],
  [
    '我的资料',
    'bridge',
    '河景与桥',
    54349,
    [
      ['library-center', '统一资料库'],
      ['saved', '学习档案'],
      ['knowledge-graph', '知识图谱'],
      ['task-center', '任务中心'],
      ['report', '学习报告'],
      ['feedback', '质量反馈'],
      ['records', '旧版练习'],
    ],
  ],
]
export function sectionFor(view: string) {
  return sections.find(([, , , , items]) => items.some(([id]) => id === view))
}

// The compact sidebar shows only group entry points and the two review exact
// actions. Deep and secondary routes keep their own page label and breadcrumb.
export function activeModule(view: string) {
  if (view === 'mistakes' || view === 'reviews') return 'mistakes'
  return sectionFor(view)?.[4][0]?.[0] ?? view
}
