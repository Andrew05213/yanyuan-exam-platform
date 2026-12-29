import { useCallback, useEffect, useLayoutEffect, useRef, useState, type MouseEvent } from 'react'
import { createRoot } from 'react-dom/client'
import { WorkspaceLink, WorkspaceLinks } from './workspace-links'
import { calendar, GoalCard, Opening, StudyPaths } from './study-opening'
import { Plan, Records } from './study-records'
import type { Agenda, Daily, Draft, HomeServices } from './study-home-types'

type Props = {
  services: HomeServices
  signal: AbortSignal
  day?: Agenda | null
  initialDraft: Draft
}
type Snapshot = { date: string; data: Daily | null; draft: Draft }

function jump(event: MouseEvent) {
  if (!(event.target instanceof Element)) return
  const id = event.target.closest<HTMLElement>('[data-learn-jump]')?.dataset.learnJump
  const target = id && document.getElementById(id)
  if (!target) return
  const detail = target.closest('details')
  if (detail) detail.open = true
  target.focus({ preventScroll: true })
  target.scrollIntoView({ block: 'start', behavior: 'instant' })
}

// Only the empty mount points belong to the existing editors. Updating
// summary counts or retrying the archive must preserve an unsaved plan.
function Personal({
  services,
  signal,
  snapshot,
  reload,
}: Pick<Props, 'services' | 'signal'> & { snapshot: Snapshot; reload: () => Promise<boolean> }) {
  const planner = useRef<HTMLElement>(null)
  const chief = useRef<HTMLElement>(null)
  const archive = useRef<HTMLElement>(null)
  const started = useRef(false)
  const [retry, setRetry] = useState<'new' | 'busy' | 'failed'>('new')
  const { date, data } = snapshot
  useLayoutEffect(() => {
    if (planner.current && !signal.aborted && services.current()) services.planner(planner.current, date)
  }, [date, services, signal])
  function openChief() {
    if (started.current || !chief.current?.closest('details')?.open || signal.aborted || !services.current())
      return
    started.current = true
    services.chief(chief.current, signal)
  }
  async function retrySummary() {
    if (retry === 'busy' || signal.aborted || !services.current()) return
    setRetry('busy')
    const result = await reload()
    if (!result && !signal.aborted && services.current()) setRetry('failed')
  }
  useLayoutEffect(() => {
    if (data && retry === 'busy') archive.current?.focus({ preventScroll: true })
  }, [data, retry])
  return (
    <div className="learn-sections">
      <nav aria-label="管理学习">
        <button type="button" data-learn-jump="study-planner-root">
          学习计划 ↓
        </button>
        <button type="button" data-learn-jump="study-chief-root">
          学习统筹 ↓
        </button>
        <button type="button" data-learn-jump="dashboard-archive">
          近期记录 ↓
        </button>
      </nav>
      <section ref={planner} id="study-planner-root" tabIndex={-1} aria-label="个性化学习计划" />
      <details className="learn-panel" onToggle={openChief}>
        <summary>
          学习统筹<span>任务优先级与面试准备</span>
        </summary>
        <section
          ref={chief}
          id="study-chief-root"
          tabIndex={-1}
          className="today-panel"
          aria-label="学习统筹"
        />
      </details>
      <details className="learn-panel" open={!data || retry === 'busy'}>
        <summary>
          近期记录<span>答卷、错题与到期笔记</span>
        </summary>
        <section ref={archive} id="dashboard-archive" tabIndex={-1}>
          {data ? (
            <Records data={data} kinds={services.kinds} recordLink={services.recordLink} />
          ) : (
            <>
              <p role="alert">学习档案暂不可用。</p>
              <button
                type="button"
                className="btn secondary"
                id="today-retry"
                disabled={retry === 'busy'}
                onClick={retrySummary}
              >
                {retry === 'failed' ? '未能连接，再试一次' : '重新读取档案'}
              </button>
            </>
          )}
        </section>
      </details>
    </div>
  )
}

function TodayPage({ services, signal, day, initialDraft }: Props) {
  const { member } = services
  const [snapshot, setSnapshot] = useState<Snapshot>()
  const resume = useRef<HTMLDivElement>(null)
  const focusContinue = useRef(false)
  const data = snapshot?.data
  useLayoutEffect(() => {
    if (focusContinue.current)
      resume.current?.querySelector<HTMLElement>('#today-continue')?.focus({ preventScroll: true })
    focusContinue.current = false
  }, [data])
  const apply = useCallback(
    (result: Daily | null) => {
      if (signal.aborted || !services.current()) return false
      const draft = result ? services.latest(result.latestPacket) : initialDraft
      if (result) focusContinue.current = !!resume.current?.contains(document.activeElement)
      const date = result?.today || new Date(Date.now() + 28800000).toISOString().slice(0, 10)
      setSnapshot((previous) => (!result && previous ? previous : { date, data: result, draft }))
      return !!result
    },
    [initialDraft, services, signal],
  )
  const reload = useCallback(
    () =>
      services
        .load(signal)
        .catch(() => null)
        .then(apply),
    [apply, services, signal],
  )
  useEffect(() => {
    if (member && !signal.aborted && services.current()) void reload()
  }, [member, reload, services, signal])
  return (
    <div className="learn-home" onClick={jump}>
      <header className="learn-head">
        <div>
          <span>今日学习</span>
          <time id="learn-date">{calendar(snapshot?.date)}</time>
        </div>
        {member ? (
          <button className="learn-jump" type="button" data-learn-jump="learn-day">
            今日安排 ↓
          </button>
        ) : (
          <WorkspaceLink from="study" className="learn-more" to="schools">
            选择学校 ↗
          </WorkspaceLink>
        )}
      </header>
      <section className="learn-hero">
        <div id="learn-resume" ref={resume}>
          <Opening
            data={data || null}
            local={snapshot ? snapshot.draft : initialDraft}
            member={member}
            fmt={services.fmt}
          />
        </div>
        <a
          className="learn-credit"
          href="https://www.metmuseum.org/art/collection/search/56988"
          target="_blank"
          rel="noopener noreferrer"
        >
          葛饰北斋《骏州江尻》 ↗
        </a>
      </section>
      <div className="learn-grid">
        <StudyPaths />
        <aside className="learn-side" aria-label="今日安排与择校">
          <section id="learn-day" tabIndex={-1} className="learn-card" aria-live="polite">
            {member ? (
              <Plan day={day} />
            ) : (
              <>
                <h2>访客练习</h2>
                <p>可组卷、核分、练口试和写作。登录后可保存私人档案、安排任务和跨设备续答。</p>
                <a className="btn primary" target="_top" href={services.signin}>
                  登录并保存 ↗
                </a>
              </>
            )}
          </section>
          <section id="learn-goal" className="learn-card">
            {!member ? (
              <>
                <h2>学校与语种</h2>
                <p>按学校查看训练项目和已录入的考试要求。</p>
                <WorkspaceLink from="study" className="learn-more" to="schools">
                  查看学校 ↗
                </WorkspaceLink>
              </>
            ) : data ? (
              <GoalCard goal={data.goal} />
            ) : snapshot ? (
              <>
                <h2>日程暂时无法读取</h2>
                <WorkspaceLink from="study" className="learn-more" to="admissions">
                  打开择校方案
                </WorkspaceLink>
              </>
            ) : (
              <>
                <h2>择校与考期</h2>
                <p>正在读取个人日程…</p>
              </>
            )}
          </section>
        </aside>
      </div>
      <nav className="learn-research" aria-label="文学与研究">
        <strong>文学与研究</strong>
        <WorkspaceLinks
          from="study"
          items={[
            ['literature', '文学研习'],
            ['japanese', '日本文学'],
            ['notes', '读书笔记'],
            ['projects', '研究项目'],
            ['knowledge-graph', '知识图谱'],
            ['references', '学术文献'],
            ['humanities', '数字人文'],
          ]}
        />
      </nav>
      <section id="today-personal" className="today-personal">
        {member &&
          (snapshot ? (
            <Personal services={services} signal={signal} snapshot={snapshot} reload={reload} />
          ) : (
            <p className="today-loading" role="status">
              正在读取学习记录…
            </p>
          ))}
      </section>
    </div>
  )
}

export function mount(host: HTMLElement, services: HomeServices) {
  const controller = new AbortController()
  const { signal } = controller
  const initialDraft = services.member ? services.latest(null) : null
  const root = createRoot(host)
  const render = (day?: Agenda | null) => {
    if (!signal.aborted && services.current())
      root.render(<TodayPage services={services} signal={signal} day={day} initialDraft={initialDraft} />)
  }
  render()
  return {
    plan: render,
    leave() {
      controller.abort()
      root.unmount()
    },
  }
}
