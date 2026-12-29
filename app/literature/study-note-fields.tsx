import { Filter } from './study-filter'
import { AcademicEditor } from './academic-editor'
import type { StudyNotes } from './use-study-notes'
import type { StudyLibrary } from './use-study-library'
export function NoteFields({ notes, library }: { notes: StudyNotes; library: StudyLibrary }) {
  const { materials, localDrafts, storageFailed, writable } = library
  const { draft, active, editDraft, save, autoCloud, setAutoCloud, saving, linkedWork, conflict } = notes
  if (!draft) return null
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault()
        await save({ ...draft, workId: linkedWork(draft) || null })
      }}
    >
      <fieldset disabled={saving || !writable} style={{ border: 0, padding: 0, margin: 0 }}>
        {!active && (
          <label>
            关联作品
            <select
              value={linkedWork(draft)}
              onChange={(e) => editDraft({ ...draft, workId: e.target.value })}
            >
              <option value="">独立笔记</option>
              {materials.map((w) => (
                <option value={w.id} key={w.id}>
                  {w.title}
                </option>
              ))}
            </select>
          </label>
        )}
        <label>
          标题
          <input
            required
            maxLength={200}
            value={draft.title}
            onChange={(e) => editDraft({ ...draft, title: e.target.value })}
          />
        </label>
        <div className="status-row">
          <label>阅读状态</label>
          <Filter
            value={draft.status}
            onChange={(v) => editDraft({ ...draft, status: v })}
            items={['未开始', '在读', '已读']}
            label="选择阅读状态"
          />
        </div>
        <details className="note-fields">
          <summary>语种、学科与复习设置</summary>
          <div className="field-pair">
            <label>
              笔记语种
              <input
                maxLength={100}
                value={draft.language || ''}
                onChange={(e) => editDraft({ ...draft, language: e.target.value })}
              />
            </label>
            <label>
              原文语种
              <input
                maxLength={100}
                value={draft.sourceLanguage || ''}
                onChange={(e) => editDraft({ ...draft, sourceLanguage: e.target.value })}
              />
            </label>
          </div>
          <label>
            学科
            <input
              maxLength={100}
              value={draft.discipline || ''}
              onChange={(e) => editDraft({ ...draft, discipline: e.target.value })}
            />
          </label>
          <label>
            主题标签（逗号分隔）
            <input
              maxLength={300}
              value={draft.tags || ''}
              onChange={(e) => editDraft({ ...draft, tags: e.target.value })}
            />
          </label>
          <label>
            版本、章节或页码
            <input
              maxLength={300}
              value={draft.locator || ''}
              onChange={(e) => editDraft({ ...draft, locator: e.target.value })}
            />
          </label>
          <label>
            下次复习
            <input
              type="date"
              value={draft.reviewOn || ''}
              onChange={(e) => editDraft({ ...draft, reviewOn: e.target.value })}
            />
          </label>
        </details>
        <AcademicEditor
          key={draft.id}
          value={draft.content}
          onChange={(content) => editDraft({ ...draft, content })}
          label={active ? '阅读笔记 / 面试回答提纲' : '正文'}
          noteId={draft.id}
          revision={draft.revision ?? 0}
          onRestore={(v) => {
            if (
              window.confirm('将旧标题和正文载入草稿？当前未提交的修改将被替换，云端不变，直到保存。')
            ) {
              setAutoCloud(false)
              editDraft({ ...draft, title: v.title, content: v.content })
            }
          }}
        />
        <label className="academic-autosave">
          <input
            type="checkbox"
            checked={autoCloud}
            onChange={(e) => {
              setAutoCloud(e.target.checked)
            }}
          />{' '}
          本次编辑启用云端自动保存（停笔4秒；失败或冲突需手动处理）
        </label>
        <div className="save-row">
          <span role="status">
            {!writable
              ? '登录并加载笔记后可编辑'
              : storageFailed
                ? '本机草稿存储不可用，请点击保存'
                : localDrafts.some((n) => n.id === draft.id)
                  ? '草稿已保存在本机，点击保存可同步'
                  : '编辑后自动保留本机草稿'}
          </span>
          <button className="primary" type="submit" disabled={saving || !writable || !!conflict}>
            {saving ? '保存中…' : '保存'}
          </button>
        </div>
      </fieldset>
    </form>
  )
}
