import { useState } from 'react'
import { Literary } from './literary'
import { ComparisonDesk } from './comparison'
import { StatisticsResult } from './statistics-result'
import type { TextWorkbenchModel } from './use-text-workbench'

export function AnalysisPanels({ model }: { model: TextWorkbenchModel }) {
  const {
    state: { id, revision, dirty, body, history, literary, comparison, statistics },
    busy,
    act,
    list,
    submit,
    compute,
    showRun,
    discard,
    onRecord,
    removeRun,
  } = model
  const [exclude, setExclude] = useState(true),
    [custom, setCustom] = useState('')
  return (
    <>
      <fieldset id="dh-analysis" disabled={busy || dirty || !revision}>
        <legend>词频与关键词</legend>
        <label>
          <input type="checkbox" checked={exclude} onChange={(e) => setExclude(e.target.checked)} />
          排除常见虚词
        </label>
        <label>
          自定义停用词（空格分隔）
          <input value={custom} onChange={(e) => setCustom(e.target.value)} />
        </label>
        <button
          onClick={() =>
            act('统计', () => compute({ exclude, custom: custom.split(/\s+/).filter(Boolean) }))
          }
        >
          计算并保存
        </button>
      </fieldset>
      {history.length > 0 && (
        <details>
          <summary>历史分析（{history.length}）</summary>
          {history.map((h) => (
            <button
              key={h.id}
              disabled={busy}
              onClick={() => discard() && act('读取历史', () => showRun(h.id))}
            >
              v{h.revision} ·{' '}
              {h.kind === 'statistics'
                ? '词频'
                : h.kind === 'literary-ai'
                  ? 'AI 文学建议'
                  : h.kind === 'literary-review'
                    ? '个人解读'
                    : h.kind === 'comparison'
                      ? '跨语言比较'
                      : '分析'}{' '}
              · {h.created_at}
            </button>
          ))}
        </details>
      )}
      {id && revision && !dirty && (
        <Literary
          key={id + '-' + revision + '-' + (literary?.id ?? 'new')}
          body={body}
          record={literary}
          busy={busy}
          act={act}
          submit={submit}
          show={showRun}
        />
      )}
      {id && revision && !dirty && (
        <section id="dh-comparison">
          <ComparisonDesk
            key={id + '-' + revision}
            id={id}
            revision={revision}
            list={list}
            record={comparison}
            busy={busy}
            act={act}
            onRecord={onRecord}
          />
        </section>
      )}
      {comparison && (
        <button
          disabled={busy}
          onClick={() =>
            window.confirm('删除这份比较报告？原始文本不受影响。') &&
            act('删除比较报告', () => removeRun(comparison.id))
          }
        >
          删除此比较报告
        </button>
      )}
      {literary && (
        <button
          disabled={busy}
          onClick={() =>
            window.confirm('删除此分析版本？') && act('删除分析', () => removeRun(literary.id))
          }
        >
          删除此文学分析
        </button>
      )}
      {statistics && <StatisticsResult key={statistics.id} run={statistics} model={model} />}
    </>
  )
}
