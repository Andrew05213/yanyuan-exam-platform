import { useState } from 'react'
import { languages } from '../../lib/humanities/statistics'
import type { TextWorkbenchModel } from './use-text-workbench'
import type { StatsRun } from './text-state'
export function StatisticsResult({ run, model }: { run: StatsRun; model: TextWorkbenchModel }) {
  const {
    state: { body },
    parts,
    busy,
    act,
    compute,
    removeRun,
  } = model
  const { result: stats, created_at: stamp } = run
  const [judgment, setJudgment] = useState(stats.note)
  const [chosen, setChosen] = useState((stats.reviewedKeywords ?? stats.keywords).join(' '))
  const [query, setQuery] = useState(''),
    [selected, select] = useState('')
  const row = stats.rows.find((r) => r.word === selected),
    visible = stats.rows.filter((r) => r.word.includes(query))
  const sections = new Map<string, number>()
  const chapterById = new Map(parts.map((p) => [p.id, p.chapter]))
  for (const hit of row?.hits ?? []) {
    const name = chapterById.get(hit.passage) ?? '正文'
    sections.set(name, (sections.get(name) ?? 0) + 1)
  }
  const matched = new Map(row?.hits.map((h) => [h.start, h]))
  function jump(start: number) {
    requestAnimationFrame(() =>
      document.getElementById('hit-' + start)?.scrollIntoView({ block: 'center' }),
    )
  }
  return (
    <section>
      <h2>统计结果</h2>
      <p>
        全文 · {stats.total} 个有效词次 · {stats.paragraphCount} 段 · {stamp}
      </p>
      <details>
        <summary>方法与参数</summary>
        <p>
          Intl.Segmenter 按{languages[stats.language]}
          词边界切分，统一词形宽度和大小写。各语种切分规则不同。关键词按次数 × ln[(段数+1)/(含词段数+1)]
          排序。单段文本无法估计段间区分度。
        </p>
        <p>
          {stats.algorithm} · 常见停用词{stats.options.exclude ? '已排除' : '已保留'} · 自定义：
          {stats.options.custom.join('、') || '无'}
        </p>
      </details>
      <h3>关键词</h3>
      {stats.keywords.map((w) => (
        <button key={w} onClick={() => select(w)}>
          {w}
        </button>
      ))}
      {!stats.keywords.length && <p>段间差异不足。</p>}
      <fieldset disabled={busy}>
        <legend>我的判断</legend>
        <label>
          保留或补充的关键词（用空格分隔）
          <input value={chosen} onChange={(e) => setChosen(e.target.value)} />
        </label>
        <label>
          我的分析笔记
          <textarea value={judgment} onChange={(e) => setJudgment(e.target.value)} />
        </label>
        <button
          onClick={() =>
            act('保存判断', () =>
              compute({
                ...stats.options,
                keywords: chosen.split(/\s+/).filter(Boolean),
                note: judgment,
              }),
            )
          }
        >
          另存分析版本
        </button>
        <button
          onClick={() =>
            window.confirm('删除这一条分析记录？') && act('删除分析', () => removeRun(run.id))
          }
        >
          删除此分析
        </button>
      </fieldset>
      <h3>词云</h3>
      <div>
        {stats.rows.slice(0, 40).map((r) => (
          <button
            key={r.word}
            style={{ fontSize: 1 + Math.sqrt(r.count / stats.rows[0].count) + 'rem' }}
            onClick={() => select(r.word)}
          >
            {r.word}
          </button>
        ))}
      </div>
      <label>
        查找词语
        <input value={query} onChange={(e) => setQuery(e.target.value)} />
      </label>
      <ol>
        {visible.slice(0, 100).map((r) => (
          <li key={r.word}>
            <button onClick={() => select(r.word)}>{r.word}</button> {r.count} 次{' '}
            <meter max={stats.rows[0].count} value={r.count} />
          </li>
        ))}
      </ol>
      {row && (
        <div>
          <h3>{row.word} · 原文位置</h3>
          {Array.from(sections, ([name, count]) => (
            <p key={name}>
              {name}：{count} 次
            </p>
          ))}
          {row.hits.map((h) => (
            <button key={h.start} onClick={() => jump(h.start)}>
              {h.passage} · {h.start + 1}
            </button>
          ))}
        </div>
      )}
      <h3>原文逐段核对</h3>
      {parts.map((p) => {
        const content = []
        let prev = 0
        for (let i = 0; i < p.text.length; i++) {
          const hit = matched.get(p.start + i)
          if (hit) {
            content.push(
              p.text.slice(prev, i),
              <mark key={i} id={'hit-' + hit.start}>
                {body.slice(hit.start, hit.end)}
              </mark>,
            )
            prev = hit.end - p.start
            i = prev - 1
          }
        }
        return (
          <p key={p.id}>
            <small>
              {p.chapter} · {p.id}
            </small>
            <br />
            {content}
            {p.text.slice(prev)}
          </p>
        )
      })}
    </section>
  )
}
