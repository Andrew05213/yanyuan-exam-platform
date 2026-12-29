import { WorkspaceLink, WorkspaceLinks } from './workspace-links'
import type { Destination, ModuleItem } from '../lib/workspace-navigation'
import type { Daily, Draft, Goal, HomeServices } from './study-home-types'

export function calendar(day?: string) {
  const date = day ? new Date(day + 'T00:00:00+08:00') : new Date()
  return new Intl.DateTimeFormat('zh-CN', {
    timeZone: 'Asia/Shanghai',
    month: 'long',
    day: 'numeric',
    weekday: 'long',
  }).format(date)
}

type OpeningProps = Pick<HomeServices, 'member' | 'fmt'> & { data: Daily | null; local: Draft }
export function Opening({ data, local, member, fmt }: OpeningProps) {
  const active = local || data?.resume
  const latest = data?.latestPacket
  const common = (
    <WorkspaceLink from="study" className="learn-more" to="studio">
      组卷工作台 <span aria-hidden="true">↗</span>
    </WorkspaceLink>
  )
  if (active) {
    const [type, explanation, action] = local?.pending
      ? [
          '等待交卷回执',
          '上次交卷尚未收到确认。请打开原卷核对并重试，已保存的记录不会重复计算。',
          '核对交卷回执',
        ]
      : local?.selfReview
        ? ['自评待保存', '上次的自评修改还没有确认。请打开原答卷继续保存。', '继续自评']
        : local?.conflict
          ? [
              '本标签页的冲突副本',
              '本标签页与另一份本机草稿不同。请先打开核对，保留两份作答。',
              '继续本机草稿',
            ]
          : local
            ? ['本机草稿', '继续时将核对云端版本，保留未同步的作答。', '继续本机草稿']
            : ['云端草稿', '按建卷时间选择的未交卷。打开后可检查本机与云端的版本。', '继续云端草稿']
    const total = active.count && Number.isSafeInteger(active.count) && active.count > 0 ? active.count : null
    const n = Number.isSafeInteger(active.answered) ? active.answered : 0
    const marked = Number.isSafeInteger(active.flagged) ? active.flagged : 0
    const seconds = Number.isSafeInteger(active.elapsedSeconds) ? active.elapsedSeconds : 0
    return (
      <>
        <span className="learn-kicker">笔试　/　{type}</span>
        <h1>{active.title || '未完成的训练卷'}</h1>
        <div className="learn-counts" data-resume-progress="">
          <strong>
            已答 {n}
            {total ? '/' + total : ''} 题
          </strong>
          {active.position ? <span>停在第 {active.position} 题</span> : null}
          <span>标记 {marked} 题</span>
          <span>用时 {fmt(seconds)}</span>
        </div>
        {total && <progress value={Math.min(n, total)} max={total} aria-label="答题进度" />}
        <p>{explanation}</p>
        <div className="learn-buttons">
          <a className="learn-primary" href={'#packet/' + active.id} id="today-continue">
            {action} <span aria-hidden="true">→</span>
          </a>
          <WorkspaceLink from="study" className="learn-more" to="saved">
            学习档案
          </WorkspaceLink>
        </div>
      </>
    )
  }
  if (latest?.id)
    return (
      <>
        <span className="learn-kicker">最近的训练卷</span>
        <h1>{latest.title}</h1>
        <p>
          可以打开原卷练习，已提交的成绩和解析保存在
          <WorkspaceLink from="study" to="saved">
            学习档案
          </WorkspaceLink>
          。
        </p>
        <div className="learn-buttons">
          <a className="learn-primary" href={'#packet/' + latest.id} id="today-continue">
            打开训练卷 <span aria-hidden="true">→</span>
          </a>
          {common}
        </div>
      </>
    )
  const goal = data?.goal?.selection
  const schoolPath = goal?.training
    ? '#school/' + goal.id + (goal.languageId ? '/' + goal.languageId : '')
    : '#schools'
  return (
    <>
      <span className="learn-kicker">{goal ? goal.name + '　/　备考' : '笔试　/　口试　/　写作'}</span>
      <h1>{goal ? '选择今天的训练' : '从一份试卷开始'}</h1>
      <p>
        {goal?.unavailable
          ? '这所学校尚无所选语种的训练。可查看其他语种或选择笔试科目。'
          : goal && !goal.training
            ? '这所学校暂未开设训练专区。可选择其他学校的通用训练。'
            : goal
              ? '按学校和目标语种查看训练项目，或自行选择题型、难度与题量。'
              : '语文、数学、英语三科模拟卷随时可练。也可以按学校、题型和难度自己组卷。'}
      </p>
      <div className="learn-buttons">
        {member ? (
          <>
            <a className="learn-primary" href={goal ? schoolPath : '#studio'}>
              {goal?.training
                ? goal.unavailable
                  ? '查看其他方向'
                  : '进入学校专区'
                : goal
                  ? '查看训练学校'
                  : '开始组卷'}{' '}
              <span aria-hidden="true">→</span>
            </a>
            <WorkspaceLink from="study" className="learn-more" id="today-continue" to="saved">
              学习档案
            </WorkspaceLink>
          </>
        ) : (
          <>
            <WorkspaceLink from="study" className="learn-primary" id="today-continue" to="library">
              打开三科模拟卷 <span aria-hidden="true">→</span>
            </WorkspaceLink>
            {common}
          </>
        )}
      </div>
    </>
  )
}

export function GoalCard({ goal }: { goal: Goal }) {
  if (!goal)
    return (
      <>
        <h2>择校与考期</h2>
        <p>选定候选院校，录入考试时间后，临近场次会显示在这里。</p>
        <WorkspaceLink from="study" className="learn-more" to="admissions">
          设置择校方案 <span aria-hidden="true">↗</span>
        </WorkspaceLink>
      </>
    )
  const exam = goal.exam
  return (
    <>
      <h2>{exam ? (exam.ongoing ? '正在考试' : '下一场考试') : '我的择校方案'}</h2>
      {exam ? (
        <>
          <strong className="learn-deadline">
            {calendar(exam.start.slice(0, 10)).replace('星期', ' · 周')}　{exam.start.slice(11)}
          </strong>
          <p>
            {exam.name}
            <br />
            <small>个人录入 · 北京时间</small>
          </p>
        </>
      ) : (
        <>
          <strong className="learn-school">{goal.selection.name}</strong>
          <p>
            {goal.language ? goal.language + ' · ' : ''}已选 {goal.count} 所学校
            <br />
            暂无后续考试日程
          </p>
        </>
      )}
      <WorkspaceLink from="study" className="learn-more" to="admissions">
        查看方案与考期 <span aria-hidden="true">↗</span>
      </WorkspaceLink>
    </>
  )
}

const paths: [string, Destination, string, ModuleItem[]][] = [
  [
    '笔试训练',
    'studio',
    '按校组卷',
    [
      ['library', '三科模拟'],
      ['exam-imports', '试卷导入'],
      ['standards', '考试标准'],
      ['community', '共享题库'],
    ],
  ],
  [
    '专项训练',
    'oral',
    '口试题库',
    [
      ['writing', '作文与翻译'],
      ['schools', '学校与语种'],
      ['mistakes', '错题复习'],
    ],
  ],
  [
    '复盘与资料',
    'saved',
    '学习档案',
    [
      ['report', '学习报告'],
      ['records', '本机练习'],
      ['library-center', '资料库'],
      ['task-center', '任务中心'],
    ],
  ],
]
export function StudyPaths() {
  return (
    <section className="learn-routes shell-home-actions" aria-label="训练与复盘">
      {paths.map(([title, to, label, items], i) => (
        <article key={to} className="learn-route">
          <div className="learn-index">{'0' + (i + 1)}</div>
          <div>
            <h2>{title}</h2>
            <div className="learn-link-row">
              <WorkspaceLink to={to} from="study" className="learn-key-link">
                {label}
              </WorkspaceLink>
              <WorkspaceLinks from="study" items={items} />
            </div>
          </div>
          <WorkspaceLink to={to} from="study" className="learn-arrow" aria-label={'进入' + label}>
            ↗
          </WorkspaceLink>
        </article>
      ))}
    </section>
  )
}
