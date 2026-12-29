import type { Answers } from './types'

type Controls = {
  mode: 'all' | 'single' | 'split'
  mobile: boolean
  ratio?: number
  focusMode: boolean
  hasMaterial: boolean
  materialOpen: boolean
  canMark: boolean
  canFilter: boolean
  canRedo: boolean
  wrongOnly: boolean
  current?: string
  visible: string[]
  total: number
  answered: number
  answers: Answers
  flags: Set<string>
  cardOpen: boolean
}

export function ExamControls(props: Controls) {
  const { mode, mobile, focusMode, hasMaterial, materialOpen, ratio = 46, canMark, canFilter,
    canRedo, wrongOnly, current, visible, total, answered, flags, cardOpen, answers } = props
  const pos = current ? visible.indexOf(current) : -1
  const flagged = !!current && flags.has(current)
  return <>
    <div className="exam-mode-row">
      <button type="button" data-exam-mode="all" className="btn secondary" aria-pressed={mode === 'all'}>整卷</button>
      <button type="button" data-exam-mode="single" className="btn secondary" aria-pressed={mode === 'single'}>单题</button>
      <button type="button" data-exam-mode="split" className="btn secondary" aria-pressed={mode === 'split'} hidden={mobile}>材料分屏</button>
      <button type="button" data-exam-action="focus" className="btn secondary" aria-pressed={focusMode}>
        {focusMode ? '退出专注' : '专注模式'}
      </button>
      <button type="button" data-exam-action="material" className="btn secondary"
        hidden={mode === 'all' || !hasMaterial} aria-expanded={materialOpen}>
        {materialOpen ? '收起材料' : '查看材料'}
      </button>
      <label className="exam-ratio">材料宽度 <input type="range" min="30" max="65" defaultValue={ratio} aria-label="材料栏宽度" /></label>
    </div>
    <div className="exam-mode-row exam-pagination">
      <button type="button" className="btn secondary" data-exam-action="prev" disabled={pos <= 0}>上一题</button>
      <span id="exam-position" role="status">{visible.length ? '第 ' + (pos + 1) + ' / ' + visible.length + ' 题（原题 ' + current + '）' : '0 题'}</span>
      <button type="button" className="btn secondary" data-exam-action="next" disabled={pos < 0 || pos >= visible.length - 1}>下一题</button>
      <button type="button" className="btn secondary" data-exam-action="flag" hidden={!canMark} aria-pressed={flagged}>
        {flagged ? '取消标记' : '标记本题'}
      </button>
      <button type="button" className="btn secondary" data-exam-action="find-flag" disabled={!flags.size}>找标记（{flags.size}）</button>
      <button type="button" className="btn secondary" data-exam-action="unanswered" disabled={answered === total}>找未答</button>
      <button type="button" className="btn secondary" data-exam-action="card" aria-controls="exam-card" aria-expanded={cardOpen}>答题卡</button>
      <button type="button" className="btn secondary" data-exam-action="wrong" hidden={!canFilter} aria-pressed={wrongOnly}>
        {wrongOnly ? '查看全部题' : '只看错题'}
      </button>
      <button type="button" className="btn secondary" data-exam-action="redo" hidden={!canRedo}>重新练习（另存）</button>
    </div>
    <div className="exam-progress">
      <progress id="exam-answered" max={Math.max(1, total)} value={answered} aria-label="已答题目" />
      <span id="exam-answered-count">已答 {answered} / {total}</span>
    </div>
    <div id="exam-card" className="exam-answer-card" data-layout={visible.join(',')} hidden={!cardOpen}>
      {visible.map((id) => {
        const done = !!String(answers[id] ?? '').trim()
        const marked = flags.has(id)
        return (
          <button key={id} type="button" className={'exam-card-number' + (done ? ' answered' : '') + (marked ? ' exam-flagged' : '')}
            data-exam-jump={id} aria-current={id === current ? 'true' : undefined}
            aria-label={'第 ' + id + ' 题，' + (done ? '已答' : '未答') + (marked ? '，已标记' : '')}>
            {id}
          </button>
        )
      })}
    </div>
    <p id="exam-draft-state" role="status" />
    <p id="exam-empty" hidden={!!visible.length}>没有需要订正或未答的客观题。</p>
  </>
}
