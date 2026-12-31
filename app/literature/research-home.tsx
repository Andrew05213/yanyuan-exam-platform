'use client'
import { WorkspaceLink } from "../../components/workspace-links";
import { useEffect, useState } from 'react'
import { ArrowRight, Bookmark, BookOpen, Network, Search } from 'lucide-react'
import { researchSession, researchActive, researchRequest } from '@/lib/research-session'
import type { ResearchOverview } from '@/lib/research-home'
import { editions, editionLocation } from '@/lib/humanities/editions'
import './research-home.css'

type State = { kind: 'checking' | 'guest' | 'failed' } | { kind: 'member'; data: ResearchOverview }
const projectLink = (id: string) => '/#projects/' + encodeURIComponent(id)
const date = (stamp?: string | null) =>
  stamp && Number.isFinite(Date.parse(stamp))
    ? new Intl.DateTimeFormat('zh-CN', { month: 'short', day: 'numeric' }).format(new Date(stamp))
    : ''
const sample = editions.find((row) => row.id === 'hana')!
const firstVariant = (pair: typeof sample) => editionLocation(pair.id, pair.versions[1].id)
const routes = [
  { href: '/literature#library', label: '查找作品', note: '按书名、原作语种或主题检索', icon: Search },
  {
    href: '/humanities?parallel=1',
    label: '对读我的文本',
    note: '选定修订、标引原句，保存对读记录',
    icon: BookOpen,
  },
  { href: '/literature#stars', label: '查看文学星图', note: '从关系回到出处，考察传播线索', icon: Network },
]

function ReadingSample() {
  return (
    <div className="rh-sample">
      <h3>
        《{sample.work}》<span>开篇首句</span>
      </h3>
      {sample.versions.map((v) => (
        <blockquote key={v.id} lang={v.language}>
          <p>{v.fragments?.map(([, phrase]) => phrase).join('')}</p>
          <cite>
            {v.credit} · {v.edition}
          </cite>
        </blockquote>
      ))}
      <a data-home-example href={firstVariant(sample)}>
        核对原文与译本 <ArrowRight aria-hidden size={17} />
      </a>
    </div>
  )
}

function Positions({ data }: { data: ResearchOverview }) {
  return (
    <section className="rh-positions">
      <h2>
        <Bookmark aria-hidden size={19} />
        继续阅读
      </h2>
      {data.positions.length === 0 ? (
        <p>在专业研习中保存位置后，可以从这里回到选段。</p>
      ) : (
        data.positions.map((r) => (
          <a
            key={r.workId}
            data-home-position
            href={
              '/literature?' +
              new URLSearchParams({
                work: r.workId,
                readerRevision: String(r.revision),
                readerPassage: r.passage,
              }) +
              '#reader'
            }
          >
            <span>
              <strong>{r.title}</strong>
              <small>
                第 {r.ordinal} 段，共 {r.total} 段 · v{r.revision}
              </small>
            </span>
            <small>{date(r.seenAt) ? date(r.seenAt) + ' 打开' : '已存位置'}</small>
          </a>
        ))
      )}
      {data.comparisons.length > 0 && (
        <>
          <h3>已保存的对读</h3>
          {data.comparisons.map((r) => (
            <a key={r.id} data-home-comparison href={'/humanities?' + new URLSearchParams({ run: r.id })}>
              <strong>{r.title}</strong>
              <small>{date(r.createdAt)}</small>
            </a>
          ))}
        </>
      )}
      <a className="rh-more" href="/literature#reader">
        进入专业研习 <ArrowRight aria-hidden size={17} />
      </a>
    </section>
  )
}

export function ResearchHome({ onMember }: { onMember: (v: boolean) => void }) {
  const [state, set] = useState<State>({ kind: 'checking' })
  const [attempt, retry] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    const current = () => !controller.signal.aborted && researchActive()
    async function read() {
      set({ kind: 'checking' })
      const session = await researchSession()
      if (!current()) return
      onMember(session.authenticated)
      if (!session.authenticated) {
        set({ kind: 'guest' })
        return
      }
      const response = await researchRequest('/api/integration?mode=research-home', {
        cache: 'no-store',
        signal: controller.signal,
      })
      if (!response.ok) throw Error()
      const data = (await response.json()) as ResearchOverview
      if (!data || ![data.projects, data.positions, data.comparisons].every(Array.isArray)) throw Error()
      if (current()) set({ kind: 'member', data })
    }
    void read().catch(() => {
      if (!controller.signal.aborted) set({ kind: 'failed' })
    })
    return () => controller.abort()
  }, [attempt, onMember])
  const data = state.kind === 'member' ? state.data : null
  const focus = data?.projects.find((p) => p.question) || data?.projects[0]
  const other = data?.projects.filter((p) => p !== focus) ?? []
  return (
    <div className="research-home" data-research-home={state.kind}>
      <header>
        <h1>文学研究</h1>
        {data && (
          <nav aria-label="私人研究">
            <a href="/reading-notes">读书笔记</a>
            <WorkspaceLink to="projects">全部项目</WorkspaceLink>
          </nav>
        )}
        {state.kind === 'guest' && (
          <a href="/signin-with-chatgpt?return_to=%2Fliterature" target="_top">
            登录查看我的研究
          </a>
        )}
        {state.kind === 'checking' && <span role="status">正在读取研究进度…</span>}
      </header>
      {state.kind === 'failed' && (
        <p role="alert">
          暂时无法核对个人记录，仍可查阅公开选段。
          <button type="button" onClick={() => retry((n) => n + 1)}>
            重试
          </button>
        </p>
      )}
      <div className="rh-spread">
        <section className="rh-lead">
          <p className="rh-caption">
            {focus ? '我的研究项目 · ' + focus.title : '从原典提问 · 芥川龙之介《鼻》'}
          </p>
          <h2 data-home-question>{focus ? focus.question || '你想从这部作品追问什么？' : sample.question}</h2>
          <div className="rh-links">
            {focus ? (
              <a className="rh-open" data-home-project href={projectLink(focus.id)}>
                {focus.question ? '继续研究' : '补充研究问题'} <ArrowRight aria-hidden size={17} />
              </a>
            ) : (
              <a className="rh-open" href={firstVariant(sample)}>
                从首句开始对读 <ArrowRight aria-hidden size={17} />
              </a>
            )}
            {data && <WorkspaceLink to="projects">新建项目</WorkspaceLink>}
          </div>
          {other.length > 0 && (
            <div className="rh-projects">
              <h3>其他进行中的项目</h3>
              {other.map((p) => (
                <a href={projectLink(p.id)} data-home-project key={p.id}>
                  <span>
                    <strong>{p.title}</strong>
                    {p.question && <small>{p.question}</small>}
                  </span>
                  <small>{date(p.updatedAt)}</small>
                </a>
              ))}
            </div>
          )}
        </section>
        {data && (focus || data.positions.length > 0 || data.comparisons.length > 0) ? (
          <Positions data={data} />
        ) : (
          <ReadingSample />
        )}
      </div>
      <nav className="rh-routes" aria-label="研究工具">
        {routes.map(({ label, href, icon: Icon, note }) => (
          <a key={href} href={href}>
            <Icon aria-hidden size={20} />
            <span>
              <strong>{label}</strong>
              <small>{note}</small>
            </span>
          </a>
        ))}
      </nav>
      <section className="rh-editions">
        <h2>中日原典与译本</h2>
        <a data-economy-lab href="/economy-lab.html">
          <strong>经济，何以成学？</strong>
          <span>从《红楼梦》到《原富》，检索中日用例，核对译名并修订判断</span>
          <small>概念史工作台 · 本地记录</small>
        </a>
        {editions.map((pair) => (
          <a key={pair.id} href={firstVariant(pair)}>
            <strong>《{pair.work}》</strong>
            <span>{pair.question}</span>
            <small>
              {pair.versions[1].fragments
                ? pair.versions[0].role + '与' + pair.versions[1].role
                : '原文与译本书目'}
            </small>
          </a>
        ))}
      </section>
    </div>
  )
}
