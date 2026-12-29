import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogCancel,
  AlertDialogAction,
} from '@/components/ui/alert-dialog'
import { Filter } from './study-filter'
import { eras } from './data'
import { metadataFor, literatureLanguages, literaryGenres } from './world-literature'
import type { MaterialEditor } from './use-material-editor'
import type { StudyLibrary } from './use-study-library'

export function MaterialDialogs({ editor, library }: { editor: MaterialEditor; library: StudyLibrary }) {
  const { dialog, materialBusy, materialError, update, close, submit } = editor
  const { materials, writable } = library
  const interviewDraft = dialog?.kind === 'interview' ? dialog.work : null
  const materialDraft = dialog?.kind === 'library' ? dialog.work : null
  const deleteTarget = dialog?.kind === 'delete' ? dialog.work : null
  return (
    <>
      <Dialog open={!!interviewDraft} onOpenChange={close}>
        <DialogContent className="editor interview-editor">
          <DialogHeader>
            <DialogTitle>编辑面试题</DialogTitle>
            <DialogDescription>
              {interviewDraft?.title} · {interviewDraft?.theme}
            </DialogDescription>
          </DialogHeader>
          {interviewDraft && (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                void submit()
              }}
            >
              <label>
                面试讨论题
                <textarea
                  required
                  disabled={materialBusy}
                  maxLength={2000}
                  className="short-text"
                  value={interviewDraft.question}
                  onChange={(e) => update({ ...interviewDraft, question: e.target.value })}
                />
              </label>
              <label>
                展开思路（每行一条）
                <textarea
                  disabled={materialBusy}
                  value={interviewDraft.angles.join('\n')}
                  onChange={(e) => update({ ...interviewDraft, angles: e.target.value.split('\n') })}
                  placeholder="明确核心观点\n引用文本依据\n讨论观点的边界"
                />
              </label>
              {materialError && (
                <p className="form-error" role="alert">
                  {materialError}
                </p>
              )}
              <div className="save-row">
                <span>保存后同步到对应文学资料</span>
                <button className="primary" type="submit" disabled={materialBusy || !writable}>
                  {materialBusy ? '保存中…' : '保存修改'}
                </button>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>
      <Dialog open={!!materialDraft} onOpenChange={close}>
        <DialogContent className="editor material-editor">
          <DialogHeader>
            <DialogTitle>
              {materials.some((w) => w.id === materialDraft?.id) ? '编辑文学资料' : '新增文学资料'}
            </DialogTitle>
            <DialogDescription>
              填写作品信息；阅读切入点、面试问题和参考来源可稍后补充。
            </DialogDescription>
          </DialogHeader>
          {materialDraft && (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                void submit()
              }}
            >
              <div className="field-pair">
                <label>
                  作品 / 资料名称 *
                  <input
                    required
                    maxLength={200}
                    value={materialDraft.title}
                    onChange={(e) => update({ ...materialDraft, title: e.target.value })}
                    placeholder="例如：哈姆雷特"
                  />
                </label>
                <label>
                  作家 / 作者 *
                  <input
                    required
                    maxLength={200}
                    value={materialDraft.author}
                    onChange={(e) => update({ ...materialDraft, author: e.target.value })}
                    placeholder="例如：莎士比亚"
                  />
                </label>
              </div>
              <div className="field-pair">
                <label>
                  原作语种
                  <select
                    aria-label="资料原作语种"
                    value={metadataFor(materialDraft).languageId}
                    onChange={(e) => update({ ...materialDraft, languageId: e.target.value })}
                  >
                    {literatureLanguages.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  体裁
                  <select
                    value={metadataFor(materialDraft).genre}
                    onChange={(e) => update({ ...materialDraft, genre: e.target.value })}
                  >
                    {literaryGenres.map((g) => (
                      <option key={g}>{g}</option>
                    ))}
                  </select>
                </label>
              </div>
              <div className="field-pair">
                <label>
                  原文书名
                  <input
                    maxLength={200}
                    value={materialDraft.originalTitle || ''}
                    onChange={(e) => update({ ...materialDraft, originalTitle: e.target.value })}
                  />
                </label>
                <label>
                  原文作者名
                  <input
                    maxLength={200}
                    value={materialDraft.originalAuthor || ''}
                    onChange={(e) => update({ ...materialDraft, originalAuthor: e.target.value })}
                  />
                </label>
              </div>
              <div className="field-pair">
                <label>
                  实际文学时期
                  <input
                    maxLength={200}
                    value={materialDraft.period || ''}
                    onChange={(e) => update({ ...materialDraft, period: e.target.value })}
                    placeholder="如现实主义、明治、文艺复兴"
                  />
                </label>
                <label>
                  资料类别
                  <select
                    value={metadataFor(materialDraft).category}
                    onChange={(e) => update({ ...materialDraft, category: e.target.value })}
                  >
                    {['文学', '传统文化', '近现代社会'].map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                </label>
              </div>
              <div className="field-pair">
                <label>
                  宽泛阅读时期 *
                  <Filter
                    disabled={materialBusy}
                    value={materialDraft.era}
                    onChange={(v) => update({ ...materialDraft, era: v })}
                    items={eras.map((e) => e.title)}
                    label="资料时代"
                  />
                </label>
                <label>
                  主题 *
                  <input
                    required
                    maxLength={100}
                    value={materialDraft.theme}
                    onChange={(e) => update({ ...materialDraft, theme: e.target.value })}
                    placeholder="例如：美与毁灭"
                  />
                </label>
              </div>
              <label>
                作品介绍 *
                <textarea
                  required
                  className="short-text"
                  maxLength={2000}
                  value={materialDraft.brief}
                  onChange={(e) => update({ ...materialDraft, brief: e.target.value })}
                  placeholder="简要介绍这份资料的内容和学习价值"
                />
              </label>
              <label>
                阅读切入点
                <textarea
                  maxLength={20000}
                  className="short-text"
                  value={materialDraft.guide}
                  onChange={(e) => update({ ...materialDraft, guide: e.target.value })}
                  placeholder="你希望从哪些角度阅读？"
                />
              </label>
              <label>
                面试讨论题
                <textarea
                  className="short-text"
                  maxLength={2000}
                  value={materialDraft.question}
                  onChange={(e) => update({ ...materialDraft, question: e.target.value })}
                  placeholder="填写后将显示在“面试练习”中"
                />
              </label>
              <label>
                展开思路（每行一条）
                <textarea
                  className="short-text"
                  value={materialDraft.angles.join('\n')}
                  onChange={(e) => update({ ...materialDraft, angles: e.target.value.split('\n') })}
                  placeholder="明确核心观点\n引用文本依据\n讨论观点的边界"
                />
              </label>
              <div className="field-pair">
                <label>
                  参考来源名称
                  <input
                    maxLength={200}
                    value={materialDraft.sourceName}
                    onChange={(e) => update({ ...materialDraft, sourceName: e.target.value })}
                    placeholder="例如：图书馆资料页"
                  />
                </label>
                <label>
                  参考链接
                  <input
                    type="url"
                    maxLength={2000}
                    value={materialDraft.source}
                    onChange={(e) => update({ ...materialDraft, source: e.target.value })}
                    placeholder="https://"
                  />
                </label>
              </div>
              {materialError && (
                <p className="form-error" role="alert">
                  {materialError}
                </p>
              )}
              <div className="save-row">
                <span>* 为必填内容</span>
                <button className="primary" type="submit" disabled={materialBusy || !writable}>
                  {materialBusy ? '保存中…' : '保存资料'}
                </button>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>
      <AlertDialog open={!!deleteTarget} onOpenChange={close}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>删除《{deleteTarget?.title}》？</AlertDialogTitle>
            <AlertDialogDescription>该资料将从文学资料库和面试练习中移除。</AlertDialogDescription>
          </AlertDialogHeader>
          {materialError && (
            <p className="form-error" role="alert">
              {materialError}
            </p>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={materialBusy}>取消</AlertDialogCancel>
            <AlertDialogAction
              className="delete-confirm"
              disabled={materialBusy || !writable}
              onClick={(e) => {
                e.preventDefault()
                void submit()
              }}
            >
              {materialBusy ? '删除中…' : '确认删除'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
