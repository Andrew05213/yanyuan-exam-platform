import type { TextWorkbenchModel } from './use-text-workbench'
import type { Metadata } from './text-state'
import { languages } from '../../lib/humanities/statistics'
import { entities } from '../literature/atlas/network'
import { SaveMaterial } from './save-material'
import { VolumeLinks } from './volume-links'
import { WorkspaceContext } from '../../components/workspace-chrome'
import { PassageLocator } from './passage-locator'
import { ProjectLink } from '../literature/atlas/project-link'
import { trainingHref } from '../literature/atlas/integration-links'
import { graphLink } from './links'
export function DocumentEditor({ model }: { model: TextWorkbenchModel }) {
  const {
    state: {
      id,
      revision,
      dirty,
      body,
      file,
      meta,
      suggestions,
      projectPassage,
      sourceFocus,
      sourceDigest,
    },
    busy,
    act,
    dispatch,
    loadFile,
    parts,
    reopen,
    suggest,
    deleteText,
  } = model
  const update = (changes: Partial<Metadata>) => dispatch({ type: 'metadata', changes })
  function edit(
    key: 'title' | 'author' | 'translator' | 'source' | 'tags' | 'domainEntity',
    value: string,
  ) {
    update({ [key]: value })
  }
  return (
    <>
      <fieldset disabled={busy}>
        <legend>原始文本 {revision ? '· v' + revision : ''}</legend>
        <label>
          导入或重新上传
          <input
            type="file"
            accept=".txt,.pdf,.docx"
            onChange={(e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              if (f) act('提取文字', () => loadFile(f))
            }}
          />
        </label>
        {(
          [
            ['title', '标题'],
            ['author', '作者'],
            ['translator', '译者（可选）'],
            ['source', '来源'],
            ['tags', '标签'],
          ] as const
        ).map(([key, label]) => (
          <label key={key}>
            {label}
            <input data-meta-field={key} value={meta[key]} onChange={(e) => edit(key, e.target.value)} />
          </label>
        ))}
        <label>
          关联文学实体
          <select value={meta.domainEntity} onChange={(e) => edit('domainEntity', e.target.value)}>
            <option value="">未关联</option>
            {entities
              .filter((e) => ['作家', '作品', '思想'].includes(e.kind) || e.id === meta.domainEntity)
              .map((e) => (
                <option key={e.id} value={e.id}>
                  {e.kind} · {e.name}
                </option>
              ))}
          </select>
        </label>
        {meta.domainEntity && (
          <a href={'/literature?' + new URLSearchParams({ entity: meta.domainEntity }) + '#relations'}>
            核对文学实体及来源
          </a>
        )}
        <label>
          语言
          <select
            data-meta-lang
            value={meta.language}
            onChange={(e) => update({ language: e.target.value as Metadata['language'] })}
          >
            {Object.entries(languages).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
        <label>
          原文
          <textarea
            id="dh-original-text"
            rows={6}
            value={body}
            onChange={(e) => dispatch({ type: 'body', value: e.target.value })}
          />
        </label>
        <button
          type="button"
          disabled={!body.trim() || body.length > 32000}
          onClick={() => void suggest()}
        >
          推荐资料关联
        </button>
        {!!meta.noteIds?.length && (
          <details>
            <summary>已选择的笔记</summary>
            <ul>
              {meta.noteIds.map((noteId, i) => (
                <li key={noteId}>
                  <a href={'/reading-notes#note/' + encodeURIComponent(noteId)}>关联笔记 {i + 1}</a>
                  <button
                    type="button"
                    onClick={() => {
                      update({ noteIds: meta.noteIds?.filter((id) => id !== noteId) })
                    }}
                  >
                    移除关联
                  </button>
                </li>
              ))}
            </ul>
          </details>
        )}
        {suggestions && (
          <section aria-label="建议关联">
            <h3>建议关联</h3>
            <p>根据作者名、书名、语种特征及主题匹配。请先核对，再选择要保存的关联。</p>
            <button type="button" onClick={() => update({ language: suggestions.language.id })}>
              采用语种：{suggestions.language.title}
            </button>
            {suggestions.authors.map((a) => (
              <button
                type="button"
                key={a.id}
                title={a.reason}
                onClick={() => {
                  update({ author: a.title, domainEntity: meta.domainEntity || a.id })
                }}
              >
                采用作者：{a.title}
              </button>
            ))}
            {suggestions.works.map((w) => (
              <button
                type="button"
                key={w.id}
                title={w.reason}
                onClick={() => edit('domainEntity', w.id)}
              >
                关联作品：{w.title}
              </button>
            ))}
            {suggestions.themes.map((t) => (
              <button
                type="button"
                key={t}
                onClick={() =>
                  edit(
                    'tags',
                    [...new Set([...meta.tags.split(/[、，,\s]+/).filter(Boolean), t])]
                      .join('、')
                      .slice(0, 500),
                  )
                }
              >
                添加主题：{t}
              </button>
            ))}
            {suggestions.notes.map((n) => (
              <div key={n.id}>
                <a href={'/reading-notes#note/' + encodeURIComponent(n.id)}>{n.title}</a>{' '}
                <button
                  type="button"
                  disabled={meta.noteIds?.includes(n.id) || (meta.noteIds?.length ?? 0) >= 12}
                  onClick={() => {
                    update({ noteIds: [...(meta.noteIds ?? []), n.id] })
                  }}
                >
                  关联此笔记
                </button>
              </div>
            ))}
            {suggestions.projects.length > 0 && (
              <p>
                匹配的研究项目：
                {suggestions.projects.map((p) => (
                  <span key={p.id}>
                    <a href={'/?openProject=' + encodeURIComponent(p.id) + '#projects'}>{p.title}</a>
                    {' · '}
                  </span>
                ))}
                保存原文后可在「把原文段落加入研究项目」中确认。
              </p>
            )}
          </section>
        )}
        <SaveMaterial
          id={id}
          revision={revision}
          body={body}
          file={file}
          meta={meta}
          act={act}
          complete={reopen}
        />
        {meta.volume && !dirty && <VolumeLinks volume={meta.volume} id={id} rights={meta.rights} />}
        {meta.fileId && (
          <p>
            <a href={'/api/humanities?' + new URLSearchParams({ original: meta.fileId })}>
              下载原文件 · {meta.filename}
            </a>
          </p>
        )}
        {id && revision > 0 && !dirty && (
          <>
            <p>
              <a href={trainingHref('text', id, String(revision))}>将此原文版本用于训练</a>
            </p>
            {parts[0] && (
              <details>
                <summary>把原文段落加入研究项目</summary>
                <label>
                  选择段落
                  <select
                    value={projectPassage || parts[0].id}
                    onChange={(e) => dispatch({ type: 'passage', value: e.target.value })}
                  >
                    {parts.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.id} · {p.text.slice(0, 60)}
                      </option>
                    ))}
                  </select>
                </label>
                <ProjectLink
                  entity={{ id, name: meta.title }}
                  records={[]}
                  source={{ kind: 'text', id, revision, passage: projectPassage || parts[0].id }}
                  key={id + ':' + revision + ':' + projectPassage}
                />
              </details>
            )}
          </>
        )}
        {id && (
          <button
            onClick={() =>
              window.confirm('删除本文、全部版本、分析记录及引用该文本的比较报告？') &&
              act('删除', deleteText)
            }
          >
            删除文本
          </button>
        )}
      </fieldset>
      {id && revision && !dirty && (
        <section>
          <h2>原文与知识关联</h2>
          <WorkspaceContext kind="document" id={id} revision={revision} />
          <a href={graphLink('dh_text', id, String(revision))}>在私人图谱中查看此原文版本</a>
          {sourceFocus && (
            <PassageLocator
              id={id}
              revision={revision}
              digest={sourceDigest}
              passage={sourceFocus}
              part={parts.find((p) => p.id === sourceFocus)}
            />
          )}
        </section>
      )}
    </>
  )
}
