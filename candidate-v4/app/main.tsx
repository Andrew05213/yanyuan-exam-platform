import React, { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  ArrowRight,
  ArrowUpRight,
  ArrowLeft,
  Library,
  Bookmark,
  Clock3,
  ChevronRight,
  Check,
  FileDown,
  Flag,
  Play,
  Pause,
  Columns2,
  Info,
  X,
  Plus,
  Minus,
  GraduationCap,
  NotebookPen,
  CircleCheck,
  RotateCcw,
} from 'lucide-react'
import {
  drafts,
  finished,
  grade,
  lock,
  newState,
  restart,
  route,
  toggle,
  type State,
  type Block,
  type Page,
} from '../core/session.ts'
declare const __BLOCKS__: Block[]
declare const __ART__: { art: string; stream: string; logo: string }
declare const __SIG__: string
const blocks = __BLOCKS__,
  questions = blocks.flatMap((b) => b.questions),
  art = __ART__
const edition = __SIG__ + '-guxiang-1',
  choices = 'ABCD'
const titles = ['在酒楼上', '鼻子'],
  authors = ['鲁迅', '芥川龙之介 · 鲁迅译']
const texts = [
  {
    name: '鲁迅',
    title: '故乡',
    source: '维基文库 · 简体显示',
    lang: 'zh-Hans',
    url: 'https://zh.wikisource.org/zh-hans/故鄉',
    lines: ['『阿！闰土哥，——你来了？……』', '『老爷！……』'],
    terms: ['闰土哥', '老爷'],
  },
  {
    name: '井上红梅',
    title: '故郷',
    source: '魯迅全集 · 42939',
    lang: 'ja',
    url: 'https://www.aozora.gr.jp/cards/001124/files/42939_15330.html',
    lines: ['「あ、閏土さん、よく来てくれた」', '「旦那様」'],
    terms: ['閏土さん', '旦那様'],
  },
  {
    name: '佐藤春夫',
    title: '故郷',
    source: '故郷・孤独者 · 59433',
    lang: 'ja',
    url: 'https://www.aozora.gr.jp/cards/001124/files/59433_73194.html',
    lines: ['「や、閏さんか。――よく来たな……」', '「旦那さま」'],
    terms: ['閏さん', '旦那さま'],
  },
]
const prompts = [
  '“哥”在两种日译里分别怎样处理？省去名字中的一个字会改变语气吗？',
  '两译的敬称读音相近。只凭汉字与假名的差异，能判断人物距离吗？',
]
const labels = ['我向闰土问候', '闰土回应'],
  two = (n: number) => String(n).padStart(2, '0')
const time = (s: number) => two(Math.floor(s / 60)) + ':' + two(s % 60)
const createId = () => Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-')
const routeTitles = { study: '备考首页', paper: '笔试工作台', research: '研究首页', reader: '版本对读' }
const starting = newState(edition, createId())
let cache: ReturnType<typeof drafts> | undefined,
  initial = starting
try {
  cache = drafts(sessionStorage, 'hezhi-v4:sample:' + edition, edition, questions)
  initial = cache.load() ?? starting
} catch {
  cache = undefined
}
function App() {
  const [s, set] = useState(initial),
    persisted = useRef(initial.rev),
    [ok, status] = useState(!!cache)
  const [page, display] = useState<Page>(route(location.hash)),
    [size, resize] = useState(18)
  const [running, tick] = useState(false),
    [focus, setFocus] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null)
  const [popup, show] = useState<'submit' | 'about' | 'record' | 'speak'>('about')
  const open = (mode: typeof popup) => {
    show(mode)
    dialog.current?.showModal()
  }
  const change = (p: Partial<State>) => set((old) => ({ ...old, ...p }))
  const count = Object.keys(s.active.answers).length,
    done = finished(s),
    points = grade(s.active, questions)
  const go = (p: Page) => {
    if (page !== p) location.hash = p
  }
  const desk = (index: number) => {
    change({ index })
    go('paper')
    window.scrollTo(0, 0)
  }
  const read = (current: 0 | 1) => {
    change({ current })
    go('reader')
  }
  const i = s.index,
    q = questions[i],
    blockIndex = i < 5 ? 0 : 1,
    b = blocks[blockIndex]
  const isStudy = page === 'study' || page === 'paper'
  useEffect(() => {
    const nav = () => {
      display(route(location.hash))
      tick(false)
      setFocus(false)
      dialog.current?.close()
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', nav)
    return () => window.removeEventListener('hashchange', nav)
  }, [])
  useEffect(() => {
    document.title = routeTitles[page] + ' · 和知 AI 设计原型'
  }, [page])
  useEffect(() => {
    if (s === initial || !cache) return
    try {
      persisted.current = cache.write({ ...s, rev: persisted.current }).rev
      status(true)
    } catch {
      status(false)
    }
  }, [s])
  useEffect(() => {
    if (!running || done || page !== 'paper') return
    let last = Date.now()
    const id = setInterval(() => {
      const seconds = Math.floor((Date.now() - last) / 1000)
      if (seconds > 0) {
        last += seconds * 1000
        set((old) =>
          finished(old) ? old : { ...old, active: { ...old.active, seconds: old.active.seconds + seconds } },
        )
      }
    }, 500)
    return () => clearInterval(id)
  }, [running, done, page])
  function download() {
    const raw = JSON.stringify(
      {
        description: '和知 AI 设计原型，练习记录与试读笔记，仅供自用',
        paper: 'chinese-a-literary / 1–10',
        edition,
        attempts: s.history,
        current: s.active,
        flaggedQuestionIds: s.flags.map((i) => questions[i].id),
        reflection: s.reflection,
        sources: texts.map((x) => ({ name: x.name, url: x.url, lines: x.lines })),
        notes: s.notes,
        pinned: s.pinned,
      },
      null,
      2,
    )
    const url = URL.createObjectURL(new Blob([raw], { type: 'application/json' }))
    const a = document.createElement('a')
    a.href = url
    a.download = '和知-试用记录.json'
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 3000)
  }
  const textSize = (
    <div className="buttons">
      <button aria-label="缩小字号" disabled={size <= 16} onClick={() => resize(size - 2)}>
        <Minus />
      </button>
      <span>字号 {size}</span>
      <button aria-label="放大字号" disabled={size >= 26} onClick={() => resize(size + 2)}>
        <Plus />
      </button>
    </div>
  )
  const saveMsg = ok ? '当前标签页暂存' : '存储不可用，请导出'
  const notes = s.notes.filter((n) => n.trim()).length
  const startOver = () => {
    if (done) {
      set(restart(s, createId()))
      tick(false)
      go('paper')
      window.scrollTo(0, 0)
    }
  }
  return (
    <div className={isStudy ? 'study' : 'research'}>
      <header>
        <div className="bar">
          <a className="logo" href={isStudy ? '#study' : '#research'}>
            <img alt="" src={art.logo} />
            和知 <small>AI</small>
          </a>
          <nav aria-label="切换空间">
            <a href="#study" aria-current={isStudy ? 'page' : undefined}>
              <GraduationCap />
              备考空间
            </a>
            <a href="#research" aria-current={!isStudy ? 'page' : undefined}>
              <Library />
              研究空间
            </a>
          </nav>
          <div className="right">
            <button onClick={() => open('about')} title="原型说明" aria-label="设计原型">
              <Info />
              <span>设计原型</span>
            </button>
            <button className="export" aria-label="导出试用记录" title="导出试用记录" onClick={download}>
              <FileDown />
              <span>导出</span>
            </button>
          </div>
        </div>
      </header>
      {!ok && (
        <div role="alert" className="warning">
          {saveMsg}。数据仅保留在内存中。
        </div>
      )}
      <main style={{ '--reading': size + 'px' } as React.CSSProperties}>
        {page === 'study' && (
          <>
            <div className="eyebrow">
              <span>
                <i /> 今日学习
              </span>
              <span>语文 · 阅读专项</span>
            </div>
            <section className="hero" style={{ '--art': 'url(' + art.art + ')' } as React.CSSProperties}>
              <div className="kicker">现代文阅读　/　两篇选读</div>
              <h1>重逢与旁观</h1>
              <p>
                读鲁迅的《在酒楼上》和芥川龙之介的《鼻子》，
                <br />
                留意叙述者看人的方式。
              </p>
              <button className="primary" onClick={() => desk(i)}>
                {done ? '查看本次解析' : count ? '继续作答' : '开始练习'} <ArrowRight />
              </button>
              <span className="meta">10 题 · 40 分</span>
              <small className="credit">葛饰北斋《骏州江尻》</small>
            </section>
            <div className="split">
              <section>
                <div className="sectionTitle">
                  <h2>训练清单</h2>
                  <span>语文模拟卷 A · 选段</span>
                </div>
                {titles.map((name, k) => (
                  <button key={name} className="row" onClick={() => desk(k * 5)}>
                    <b className="num">{two(k + 1)}</b>
                    <span className="rowMain">
                      <strong>{name}</strong>
                      <small>{authors[k]}　·　单选 5 题</small>
                    </span>
                    <span className="meta">
                      {blocks[k].questions.filter((v) => s.active.answers[v.id]).length} / 5
                    </span>
                    <ChevronRight />
                  </button>
                ))}
                <button className="row" onClick={() => open('speak')}>
                  <b className="num">03</b>
                  <span className="rowMain">
                    <strong>口试追问</strong>
                    <small>从两篇小说中各找一处依据</small>
                  </span>
                  <span className="meta">{s.reflection.trim() ? '已记录' : '写提纲'}</span>
                  <ChevronRight />
                </button>
              </section>
              <aside className="panel">
                <div className="sectionTitle">
                  <h2>本次进度</h2>
                  <Clock3 /> {time(s.active.seconds)}
                </div>
                <div className="meter">
                  <strong>{count}</strong> / 10 题
                  <span>{done ? points + ' / 40 分' : s.flags.length + ' 题标记'}</span>
                </div>
                <div className="progress">
                  {questions.map((v) => (
                    <span key={v.id} className={s.active.answers[v.id] ? 'fill' : ''} />
                  ))}
                </div>
                <button className="link" onClick={() => open('record')}>
                  练习记录 · {s.history.length} 次交卷 <ArrowUpRight />
                </button>
                {done && (
                  <button className="link" onClick={startOver}>
                    另开一次练习 <RotateCcw />
                  </button>
                )}
              </aside>
            </div>
          </>
        )}

        {page === 'paper' && (
          <>
            <div className="crumb">
              <a href="#study">
                <ArrowLeft />
                今日学习
              </a>{' '}
              / 笔试工作台
              <div className="right">
                {!done && (
                  <button className="timer" onClick={() => tick(!running)}>
                    {running ? <Pause /> : <Play />} {time(s.active.seconds)}　{running ? '暂停' : '计时'}
                  </button>
                )}
                <button onClick={() => setFocus(!focus)}>
                  <Columns2 />
                  {focus ? '双栏' : '只看题目'}
                </button>
              </div>
            </div>
            <div className="sectionTitle wrap">
              <h2>现代文阅读</h2>
              <span>{done ? '已交卷 · ' + points + ' / 40 分' : '已答 ' + count + ' / 10'}</span>
              <div className="map" aria-label="答题卡">
                {questions.map((v, k) => (
                  <button
                    key={k}
                    aria-label={'第' + (k + 1) + '题' + (s.flags.includes(k) ? ' 已标记' : '')}
                    aria-current={i === k ? 'step' : undefined}
                    className={
                      (s.active.answers[v.id] ? 'marked ' : '') +
                      (s.flags.includes(k) ? 'flag ' : '') +
                      (done && s.active.answers[v.id] !== v.answer ? 'miss' : '')
                    }
                    onClick={() => desk(k)}
                  >
                    {k + 1}
                  </button>
                ))}
              </div>
            </div>
            <div className={'paper ' + (focus ? 'solo' : '')}>
              {!focus && (
                <article key={blockIndex} className="page">
                  <div className="sectionTitle wrap">
                    <h2>{titles[blockIndex]}</h2>
                    {textSize}
                  </div>
                  <p className="sub">
                    {b.source} · 节选{' '}
                    <a href={b.sourceUrl} target="_blank" rel="noreferrer">
                      出处 ↗
                    </a>
                  </p>
                  <details>
                    <summary>选段及删节说明</summary>
                    <p>{b.note}</p>
                  </details>
                  <div className="prose" tabIndex={0}>
                    {b.text
                      .split(/\n+/)
                      .filter(Boolean)
                      .map((line, k) => (
                        <p key={k}>{line}</p>
                      ))}
                  </div>
                  {q.id === 10 && (
                    <details>
                      <summary>同时查看《在酒楼上》</summary>
                      <div className="prose">{blocks[0].text}</div>
                    </details>
                  )}
                </article>
              )}
              <section className="sheet">
                <div className="sectionTitle">
                  <span className="kicker">
                    第 {two(q.id)} 题　/　单选 · {q.points} 分
                  </span>
                  <button
                    className="tag"
                    aria-pressed={s.flags.includes(i)}
                    onClick={() => change({ flags: toggle(s.flags, i) })}
                  >
                    <Flag />
                    {s.flags.includes(i) ? '已标记' : '标记'}
                  </button>
                </div>
                <h3>{q.stem}</h3>
                <div className="options">
                  {q.options.map((option, k) => {
                    const letter = choices[k],
                      selected = s.active.answers[q.id] === letter
                    return (
                      <button
                        key={k}
                        className={
                          'option ' +
                          (selected ? 'chosen ' : '') +
                          (done && q.answer === letter ? 'correct' : done && selected ? 'wrong' : '')
                        }
                        disabled={done}
                        aria-pressed={selected}
                        onClick={() =>
                          change({
                            active: { ...s.active, answers: { ...s.active.answers, [q.id]: letter } },
                          })
                        }
                      >
                        <b>{letter}</b>
                        <span>{option}</span>
                        {selected && <Check />}
                      </button>
                    )
                  })}
                </div>
                {done && (
                  <section className="explain">
                    <b>
                      答案 {q.answer}　·　{q.tag}
                    </b>
                    <p>{q.analysis}</p>
                  </section>
                )}
                <div className="actions">
                  <button disabled={i === 0} onClick={() => desk(i - 1)}>
                    上一题
                  </button>
                  <button disabled={i === 9} onClick={() => desk(i + 1)}>
                    下一题
                  </button>
                  {done ? (
                    <button className="primary" onClick={() => open('record')}>
                      复盘
                    </button>
                  ) : (
                    <button className="primary" disabled={!count} onClick={() => open('submit')}>
                      交卷核分
                    </button>
                  )}
                </div>
              </section>
            </div>
          </>
        )}
        {page === 'research' && (
          <>
            <div className="eyebrow">
              <span>
                <i /> 文学研究
              </span>
              <span>中日对读 · 试读专题</span>
            </div>
            <section className="hero" style={{ '--art': 'url(' + art.stream + ')' } as React.CSSProperties}>
              <div className="kicker">鲁迅　/　故乡</div>
              <h1>一句称呼的距离</h1>
              <p>
                重逢时的两句对白，在井上红梅和佐藤春夫的
                <br />
                日译本中有什么不同？
              </p>
              <button className="primary" onClick={() => read(s.current)}>
                打开对读 <ArrowRight />
              </button>
              <span className="meta">原文 + 两种日译</span>
              <small className="credit">葛饰北斋 · 河景与桥</small>
            </section>
            <div className="split">
              <section>
                <div className="sectionTitle">
                  <h2>版本与出处</h2>
                  <span>点击查看来源全文 ↗</span>
                </div>
                {texts.map((t, k) => (
                  <a key={k} className="row" href={t.url} target="_blank" rel="noreferrer">
                    <span className="book">{['中', '日', '日'][k]}</span>
                    <span className="rowMain">
                      <strong>
                        {t.title}　·　{t.name}
                        {k ? '译' : ''}
                      </strong>
                      <small>{t.source}</small>
                    </span>
                    <ArrowUpRight />
                  </a>
                ))}
              </section>
              <aside className="panel">
                <div className="sectionTitle">
                  <h2>我的对读</h2>
                  <NotebookPen />
                </div>
                <p className="sub">
                  {notes} 条批注　·　{s.pinned.filter(Boolean).length} 处收藏
                </p>
                {labels.map((l, k) => (
                  <button className="note" key={k} onClick={() => read(k === 0 ? 0 : 1)}>
                    <strong>
                      {s.pinned[k] ? '◆ ' : ''}
                      {two(k + 1)}　{l}
                    </strong>
                    <small>{s.notes[k].trim() || '前往选段，写下观察'}</small>
                  </button>
                ))}
              </aside>
            </div>
          </>
        )}
        {page === 'reader' && (
          <>
            <div className="crumb">
              <a href="#research">
                <ArrowLeft />
                文学研究
              </a>{' '}
              / 版本对读<div className="right">{textSize}</div>
            </div>
            <div className="sectionTitle wrap">
              <h2>
                故乡 <em>鲁迅</em>
              </h2>
              <span>重逢场景 · 两处节录，省略中间叙述</span>
              <button
                className="tag"
                aria-pressed={s.pinned[s.current]}
                onClick={() => {
                  const p: [boolean, boolean] = [...s.pinned]
                  p[s.current] = !p[s.current]
                  change({ pinned: p })
                }}
              >
                <Bookmark />
                {s.pinned[s.current] ? '已收藏' : '收藏本段'}
              </button>
            </div>
            <div className="cols">
              {texts.map((t, k) => (
                <article key={k} className="version">
                  <div className="edition">
                    <div className="kicker">{k ? '日译 ' + two(k) : '中文原作'}</div>
                    <h3>{t.name}</h3>
                    <a className="sub" href={t.url} target="_blank" rel="noreferrer">
                      {t.source} ↗
                    </a>
                  </div>
                  {t.lines.map((line, j) => {
                    const [before, after] = line.split(t.terms[j])
                    return (
                      <button
                        key={j}
                        aria-pressed={j === s.current}
                        className="passage"
                        onClick={() => read(j === 0 ? 0 : 1)}
                      >
                        <small>
                          {two(j + 1)}　{labels[j]}
                        </small>
                        <span lang={t.lang}>
                          {before}
                          <mark>{t.terms[j]}</mark>
                          {after}
                        </span>
                      </button>
                    )
                  })}
                </article>
              ))}
            </div>
            <section className="annotate">
              <div>
                <h2>
                  {two(s.current + 1)}　{labels[s.current]}
                </h2>
                <p>{prompts[s.current]}</p>
                <button className="link" onClick={() => read(s.current ? 0 : 1)}>
                  {s.current ? '回到问候' : '再读回应'} <ArrowRight />
                </button>
              </div>
              <label>
                我的批注
                <textarea
                  key={s.current}
                  value={s.notes[s.current]}
                  maxLength={2000}
                  placeholder="记下差异、疑问，或需要查证的地方…"
                  onChange={(e) => {
                    const a: [string, string] = [...s.notes]
                    a[s.current] = e.target.value
                    change({ notes: a })
                  }}
                />
              </label>
            </section>
          </>
        )}
        <footer>
          <span>
            <CircleCheck />
            {saveMsg} · 不同步账户，关闭前可导出
          </span>
          <button onClick={() => open('about')}>和知 AI　/　4.0 原型</button>
        </footer>
      </main>

      <dialog ref={dialog} aria-label="操作窗口">
        <div className="sectionTitle">
          <h2>
            {{ about: '关于这份原型', submit: '交卷核分', record: '练习记录', speak: '口试追问' }[popup]}
          </h2>
          <button aria-label="关闭" onClick={() => dialog.current?.close()}>
            <X />
          </button>
        </div>
        {popup === 'about' && (
          <>
            <p>
              此页面用于试用备考与研究界面。只读入公开材料，在当前标签页暂存练习和批注。关闭标签页可能丢失记录，请按需导出。未连接账户、云端评分或模型服务。
            </p>
            <p>
              题目来自项目语文模拟卷 A 的第 1–10
              题，保留原编号及解析。对读采用维基文库简体显示和青空文库两个版本的对话节录。对齐和问题为示例，人物关系留待读者判断。
            </p>
            <p>
              插图沿用项目素材，选自大都会艺术博物馆所藏葛饰北斋作品{' '}
              <a
                href="https://www.metmuseum.org/art/collection/search/56988"
                target="_blank"
                rel="noreferrer"
              >
                《骏州江尻》
              </a>
              、
              <a
                href="https://www.metmuseum.org/art/collection/search/54349"
                target="_blank"
                rel="noreferrer"
              >
                河景与桥
              </a>
              。
            </p>
            <button className="primary" onClick={download}>
              导出本次记录 <FileDown />
            </button>
          </>
        )}
        {popup === 'submit' && (
          <>
            <p>
              已答 {count} 题，标记 {s.flags.length}{' '}
              题。未答按零分计。确认后可查看解析，原作答将锁定在当前标签页。
            </p>
            <div className="actions">
              <button onClick={() => dialog.current?.close()}>继续检查</button>
              <button
                className="primary"
                onClick={() => {
                  tick(false)
                  set(lock)
                  dialog.current?.close()
                }}
              >
                确认交卷
              </button>
            </div>
          </>
        )}
        {popup === 'record' && (
          <>
            {s.history.length === 0 && <p>还没有提交过本卷。</p>}
            {s.history.map((a, k) => (
              <div key={a.id} className="history">
                <strong>
                  练习 {two(k + 1)}　{grade(a, questions)} / 40 分
                </strong>
                <p>
                  计时 {time(a.seconds)}　·　已答 {Object.keys(a.answers).length} 题
                </p>
                <div className="map">
                  {questions.map((v, j) => (
                    <button
                      className={v.answer === a.answers[v.id] ? 'marked' : 'miss'}
                      disabled={a.id !== s.active.id}
                      key={j}
                      onClick={() => {
                        dialog.current?.close()
                        desk(j)
                      }}
                    >
                      {j + 1} {a.answers[v.id] || '–'}
                    </button>
                  ))}
                </div>
              </div>
            ))}
            <p>红色为未答或答错。当前交卷可点击题号查看解析。</p>
            <button
              className="primary"
              onClick={() => {
                dialog.current?.close()
                if (done) startOver()
                else desk(i)
              }}
            >
              {done ? '另开一次练习' : '回到练习'}
            </button>
          </>
        )}
        {popup === 'speak' && (
          <>
            <p>《在酒楼上》中的“我”和《鼻子》中的旁观者，怎样影响我们对主人公的判断？请各举一处细节。</p>
            <textarea
              aria-label="口试提纲"
              placeholder="试着写下一段 90 秒回答的提纲…"
              value={s.reflection}
              maxLength={1800}
              onChange={(e) => change({ reflection: e.target.value })}
            />
            <button className="primary" onClick={() => dialog.current?.close()}>
              完成提纲
            </button>
          </>
        )}
      </dialog>
    </div>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
