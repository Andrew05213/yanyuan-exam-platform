import citations from './paper-citations.json'
const paperInfo: Record<string, string> = citations
import { WorkspaceContext } from '../../components/workspace-chrome'
import { furtherReading } from './research'
import { Practice } from './practice'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import { metadataFor, languageName } from './world-literature'
import { NoteLocator } from './note-locator'
import { readingPaths } from './paths'
import { oralLinks } from './oral-links'
import { newEntry, type StudyNotes } from './use-study-notes'
import type { StudyNavigation } from './use-study-navigation'
import type { StudyLibrary } from './use-study-library'
import { NoteFields } from './study-note-fields'

const graphHref = '/#knowledge-graph'
export function NoteDialog({
  notes,
  navigation,
  library,
  notebook,
}: {
  notes: StudyNotes
  navigation: StudyNavigation
  library: StudyLibrary
  notebook: boolean
}) {
  const { materials, entries, writable, draftOwner, localDrafts } = library
  const {
    draft,
    active,
    showHints,
    toggleHints,
    editDraft,
    close,
    saving,
    conflict,
    open,
    save,
    linkedWork,
    recover,
  } = notes
  const secondaryPaper = active ? furtherReading[active.id] : undefined
  const relatedNotes = active
    ? entries.filter(
        (note) =>
          note.id !== draft?.id &&
          (note.folder ?? 'active') === 'active' &&
          linkedWork(note) === active.id,
      )
    : []
  const practiceWork = active || (draft && materials.find((m) => m.id === linkedWork(draft)))
  return (
    <Dialog
      open={!!draft}
      onOpenChange={(o) => {
        if (!o && !saving) {
          close()
        }
      }}
    >
      <DialogContent className={active ? 'editor notebook-editor work-detail' : 'editor notebook-editor'}>
        <DialogHeader>
          <DialogTitle>{active ? active.title : '读书笔记'}</DialogTitle>
          <DialogDescription>
            {active
              ? languageName(metadataFor(active).languageId) +
                ' · ' +
                active.author +
                ' · ' +
                (active.period || active.era)
              : '写下你的阅读与思考，点击保存后长期保留。'}
          </DialogDescription>
        </DialogHeader>
        {notebook && draft && <NoteLocator note={draft} />}
        {active ? (
          <WorkspaceContext kind="work" id={active.id} />
        ) : (
          draft?.updated_at &&
          (draft.folder ?? 'active') === 'active' && <WorkspaceContext kind="note" id={draft.id} />
        )}
        {active && writable && (
          <button
            type="button"
            className="text-button jump-to-note"
            onClick={() => document.getElementById('note-body')?.focus()}
          >
            直接写笔记 ↓
          </button>
        )}
        {active && (
          <div className="reading-guide">
            <div className="work-detail-copy">
              <h4>阅读切入点</h4>
              {active.originalTitle && (
                <p dir="auto">
                  {active.originalTitle} · {active.originalAuthor}
                </p>
              )}
              <p>{active.guide || '记录你的阅读重点与文本依据。'}</p>
              {active.source && (
                <a href={active.source} target="_blank" rel="noreferrer">
                  {paperInfo[active.source] || active.sourceName || '参考来源'}
                </a>
              )}
              {secondaryPaper && (
                <p>
                  <a href={secondaryPaper[1]} target="_blank" rel="noreferrer">
                    {paperInfo[secondaryPaper[1]] || secondaryPaper[0]} · 知网
                  </a>
                </p>
              )}
              {active.id === 'research_18' && (
                <p>
                  作者依据图书馆目录校正为山冈庄八。
                  <a
                    href="https://opac.lib.uibe.edu.cn/opac/book/21d7aac32e24bc564ad189cf6c68b2d9"
                    target="_blank"
                    rel="noreferrer"
                  >
                    核对馆藏书目
                  </a>
                </p>
              )}
              {active.question && (
                <div className="prompt">
                  <small>面试思考</small>
                  <h4>{active.question}</h4>
                  <button className="text-button" onClick={() => toggleHints()}>
                    {showHints ? '收起思路' : '查看展开思路'}
                  </button>
                  {showHints && (
                    <ol>
                      {active.angles.map((a) => (
                        <li key={a}>{a}</li>
                      ))}
                    </ol>
                  )}
                </div>
              )}
            </div>
            <aside className="work-detail-rail" aria-label="继续研习">
              <img src="/assets/sansui-study.webp" alt="" loading="lazy" />
              <a
                href={'/literature?work=' + encodeURIComponent(active.id) + '#reader'}
                onClick={(e) => {
                  if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || saving) return
                  e.preventDefault()
                  if (navigation.read(active.id, e.currentTarget.href)) close()
                }}
              >
                打开专业研习 →
              </a>
              <a href={graphHref}>查看知识图谱 →</a>
            </aside>
          </div>
        )}
        {active && (
          <button
            type="button"
            className="text-button"
            disabled={!writable}
            onClick={() => {
              const title = active.title
              editDraft({
                ...newEntry(),
                workId: active.id,
                title: title + ' · 读书笔记',
                content: '作品： ' + title + '\n\n摘录与页码：\n\n阅读感想：\n\n值得追问的问题：\n',
              })
            }}
          >
            为这部作品新建一篇笔记
          </button>
        )}
        {active && (
          <section>
            <h4>这部作品的笔记</h4>
            {relatedNotes.length === 0 ? (
              <p>尚无独立笔记。</p>
            ) : (
              relatedNotes.map((n) => (
                <p key={n.id}>
                  <button className="text-button" onClick={() => recover(n)}>
                    {n.title}
                  </button>
                </p>
              ))
            )}
          </section>
        )}
        {active && (
          <details className="notebook-tools">
            <summary>关联阅读与口试</summary>
            {readingPaths
              .filter((p) => p.ids.includes(active.id))
              .map((p) => (
                <section key={p.title}>
                  <h4>{p.title}</h4>
                  <p>{p.question}</p>
                  {p.ids
                    .filter((id) => id !== active.id)
                    .map((id) => materials.find((m) => m.id === id))
                    .filter((w) => !!w)
                    .map((w) => (
                      <button key={w.id} onClick={() => open(w)}>
                        {w.title}
                      </button>
                    ))}
                </section>
              ))}
            {oralLinks
              .filter((t) => t.works.includes(active.id))
              .map((t) => (
                <p key={t.id}>
                  <a
                    href={
                      '/?readingPractice=ja&readingWork=' +
                      encodeURIComponent(active.id) +
                      '&readingTask=' +
                      encodeURIComponent(t.id) +
                      '#task/pku/' +
                      t.id
                    }
                  >
                    {t.title} →
                  </a>
                </p>
              ))}
            <p>本条目的专题面试可在下方练习。</p>
          </details>
        )}
        {practiceWork && (
          <Practice
            owner={draftOwner}
            key={draftOwner + practiceWork.id}
            work={practiceWork}
            save={save}
            enabled={writable}
            previous={entries.filter(
              (n) =>
                linkedWork(n) === practiceWork.id &&
                (n.tags?.includes('面试复练') || n.title.startsWith('面试复练 · ')),
            )}
          />
        )}{' '}
        {draft &&
          localDrafts.some((n) => n.id === draft.id && JSON.stringify(n) !== JSON.stringify(draft)) && (
            <button
              className="text-button"
              onClick={() => recover(localDrafts.find((n) => n.id === draft.id)!)}
            >
              恢复这篇笔记的本机草稿
            </button>
          )}
        {conflict && (
          <div className="notice" role="alert">
            <strong>云端笔记已有变动</strong>
            <p>你的草稿仍保存在本机。可以打开当前版本对照，或将草稿另存为一篇笔记。</p>
            {conflict.current?.folder === 'active' && (
              <button type="button" onClick={() => recover(conflict.current!)}>
                打开云端版本
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                const original = conflict.draft
                editDraft({
                  ...original,
                  id: newEntry().id,
                  workId: linkedWork(original),
                  folder: 'active',
                  revision: 0,
                })
              }}
            >
              另存为新笔记
            </button>
          </div>
        )}
        <NoteFields notes={notes} library={library} />
      </DialogContent>
    </Dialog>
  )
}
