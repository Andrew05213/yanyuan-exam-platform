import { BookOpen, Search, PenLine, Plus, Trash2 } from 'lucide-react'
import { TabsContent } from '@/components/ui/tabs'
import { researchCatalog } from './research'
import { eras } from './data'
import { Filter } from './study-filter'
import { workReadingNote } from './notes'
import {
  literatureLanguages,
  literaryGenres,
  languageName,
  metadataFor,
  searchLiterature,
} from './world-literature'
import { readingPaths } from './paths'
import type { Material } from './materials'
import type { StudyNavigation } from './use-study-navigation'
import type { StudyLibrary } from './use-study-library'
import type { MaterialEditor } from './use-material-editor'
type CatalogProps = {
  navigation: StudyNavigation
  library: StudyLibrary
  editor: MaterialEditor
  open: (work: Material) => void
}
const researchById = new Map(researchCatalog.map((item) => [item.id, item]))
function LanguageNavigation({ navigation }: { navigation: StudyNavigation }) {
  const {
    filters: { language },
    dispatch,
  } = navigation
  function selectLanguage(id: string) {
    dispatch({ type: 'language', id })
  }
  return (
    <div className="world-language-filter">
      <div className="research-language-nav" role="group" aria-label="文学语种">
        <button type="button" aria-pressed={!language} onClick={() => selectLanguage('')}>
          <strong>全部语言</strong>
          <small>World literature</small>
        </button>
        {literatureLanguages
          .filter((l) => l.tier === 'core')
          .map((l) => (
            <button
              type="button"
              key={l.id}
              aria-pressed={language === l.id}
              onClick={() => selectLanguage(l.id)}
            >
              <strong>{l.label}</strong>
              <small>{l.native}</small>
            </button>
          ))}
      </div>
      <details
        key={
          literatureLanguages.some((l) => l.id === language && l.tier === 'basic')
            ? 'basic-selected'
            : 'basic-default'
        }
        open={literatureLanguages.some((l) => l.id === language && l.tier === 'basic') ? true : undefined}
      >
        <summary>其他语言及未分类资料</summary>
        <div className="research-language-nav">
          {literatureLanguages
            .filter((l) => l.tier === 'basic')
            .map((l) => (
              <button
                key={l.id}
                type="button"
                aria-pressed={language === l.id}
                onClick={() => selectLanguage(l.id)}
              >
                {l.label}
              </button>
            ))}
        </div>
      </details>
    </div>
  )
}
export function CatalogTab({ navigation, library, editor, open }: CatalogProps) {
  const {
    filters: { language, category, era, genre, query, status },
    dispatch,
  } = navigation
  const { entries, materials, writable } = library
  const state = (work: Material) => workReadingNote(entries, work)?.status || '未开始'
  const found = searchLiterature(materials, { language, category, era, genre, query }).filter(
    (w) => status === '全部' || state(w) === status,
  )
  return (
    <TabsContent value="library">
      <section className="section-heading">
        <div>
          <h2>作品与研究专题</h2>
          <p>
            按原作语种、作者、原文书名、时代、体裁与主题检索。新增条目为原创导读，非作品全文；具体版本与阅读权限请核对来源。
          </p>
        </div>
        <div className="library-actions">
          <span className="muted">{found.length} 个条目</span>
          <button className="primary" disabled={!writable} onClick={() => editor.create(language)}>
            <Plus size={17} />
            新增资料
          </button>
        </div>
      </section>
      <LanguageNavigation navigation={navigation} />
      <div className="filters world-filters">
        <label className="search">
          <Search size={18} />
          <input
            aria-label="搜索文学资料"
            placeholder="作品、原文书名、作者、主题"
            value={query}
            onChange={(e) => dispatch({ type: 'filter', field: 'query', value: e.target.value })}
          />
        </label>
        <Filter
          value={category}
          onChange={(value) => dispatch({ type: 'filter', field: 'category', value })}
          items={['全部', '文学', '传统文化', '近现代社会']}
          label="筛选资料类别"
        />
        <Filter
          value={era}
          onChange={(value) => dispatch({ type: 'filter', field: 'era', value })}
          items={['全部', ...eras.map((e) => e.title)]}
          label="筛选宽泛阅读时期"
        />
        <select
          aria-label="筛选体裁"
          value={genre}
          onChange={(e) => dispatch({ type: 'filter', field: 'genre', value: e.target.value })}
        >
          <option value="">全部体裁</option>
          {literaryGenres.map((g) => (
            <option key={g}>{g}</option>
          ))}
        </select>
        <Filter
          value={status}
          onChange={(value) => dispatch({ type: 'filter', field: 'status', value })}
          items={['全部', '未开始', '在读', '已读']}
          label="筛选阅读状态"
        />
      </div>
      <button
        type="button"
        className="text-button world-reset"
        onClick={() => dispatch({ type: 'search' })}
      >
        清除全部筛选
      </button>
      <div className="grid">
        {found.map((w) => (
          <article className="material-card" key={w.id}>
            <button className="work-card" onClick={() => open(w)}>
              <div className="card-top">
                <span>
                  {languageName(metadataFor(w).languageId)} ·{' '}
                  {metadataFor(w).period || researchById.get(w.id)?.group || w.era} / {w.author}
                </span>
                <span className="status">{state(w)}</span>
              </div>
              <h3>{w.title}</h3>
              {w.originalTitle && w.originalTitle !== w.title && (
                <small dir="auto" className="muted">
                  {w.originalTitle}
                </small>
              )}
              {w.originalAuthor && w.originalAuthor !== w.author && (
                <small dir="auto" className="muted">
                  {w.originalAuthor}
                </small>
              )}
              <p>{w.brief}</p>
              <div className="card-foot">
                <span>{w.theme}</span>
                <BookOpen size={18} />
              </div>
            </button>
            <div className="material-actions">
              <button disabled={!writable} onClick={() => navigation.read(w.id)}>
                对读研习
              </button>
              <button
                disabled={!writable}
                onClick={() => editor.show('library', w)}
                aria-label={'编辑' + w.title}
              >
                <PenLine size={16} />
                编辑
              </button>
              <button
                className="danger-link"
                disabled={!writable}
                onClick={() => editor.show('delete', w)}
                aria-label={'删除' + w.title}
              >
                <Trash2 size={16} />
                删除
              </button>
            </div>
          </article>
        ))}
      </div>
      {!found.length && <div className="empty">没有符合条件的条目。试试其他关键词或筛选条件。</div>}
    </TabsContent>
  )
}
export function HistoryTab({ navigation, library, open }: Omit<CatalogProps, 'editor'>) {
  const {
    filters: { language },
  } = navigation
  const { entries, materials } = library
  const state = (work: Material) => workReadingNote(entries, work)?.status || '未开始'
  return (
    <TabsContent value="history">
      <section className="section-heading">
        <div>
          <h2>全球文学脉络</h2>
          <p>
            按原作语种和宽泛阅读时期组织；各语言实际分期以作品专属时期标签为准，不把日本朝代套用于其他文学。
          </p>
        </div>
      </section>
      <LanguageNavigation navigation={navigation} />
      <section className="notebook-tools">
        <h3>比较阅读路线</h3>
        {readingPaths
          .filter(
            (path) =>
              !language ||
              path.ids.some((id) =>
                materials.some((w) => w.id === id && metadataFor(w).languageId === language),
              ),
          )
          .map((path) => (
            <details key={path.title}>
              <summary>{path.title}</summary>
              <p>{path.question}</p>
              {path.ids
                .map((id) => materials.find((m) => m.id === id))
                .filter((w) => !!w)
                .map((w) => (
                  <button key={w.id} onClick={() => open(w)}>
                    {w.title}
                  </button>
                ))}
            </details>
          ))}
      </section>
      <div className="literary-periods">
        {eras.map((period, index) => {
          const periodWorks = searchLiterature(materials, {
            language,
            era: period.title,
            category: '文学',
          })
          const globalPeriod = ['早期与古典', '古典与中古', '中古传统', '近世与早期近代', '近现代'][index]
          return (
            <section
              key={period.title}
              className="literary-period"
              aria-labelledby={`period-${period.title}`}
            >
              <small className="muted">
                {language === 'ja' ? period.date : '粗略阅读分组'} · {periodWorks.length} 部作品
              </small>
              <h3 id={`period-${period.title}`}>{language === 'ja' ? period.title : globalPeriod}</h3>
              {language === 'ja' && <p>{period.text}</p>}
              {periodWorks.length ? (
                <div className="grid">
                  {periodWorks.map((work) => (
                    <button type="button" key={work.id} className="work-card" onClick={() => open(work)}>
                      <div className="card-top">
                        <span>
                          {languageName(metadataFor(work).languageId)} ·{' '}
                          {metadataFor(work).period || work.era} / {work.author}
                        </span>
                        <span className="status">{state(work)}</span>
                      </div>
                      <h4>{work.title}</h4>
                      <p>{work.brief}</p>
                      <div className="card-foot">
                        打开研读与笔记 <BookOpen size={16} />
                      </div>
                    </button>
                  ))}
                </div>
              ) : (
                <p className="muted">本时期暂无收录作品。</p>
              )}
            </section>
          )
        })}
      </div>
      {language === 'ja' && (
        <p className="source-line">
          日本文学分期参考{' '}
          <a href="https://www.nijl.ac.jp/etenji/bungakushi/contents/" target="_blank" rel="noreferrer">
            国文学研究资料馆 · 日本古典文学史
          </a>
        </p>
      )}
    </TabsContent>
  )
}
export function InterviewTab({ navigation, library, editor, open }: CatalogProps) {
  const {
    filters: { language },
  } = navigation
  const { materials, writable } = library
  return (
    <TabsContent value="interview">
      <section className="section-heading">
        <div>
          <h2>把阅读转化为表达</h2>
          <p>每题约 90 秒：明确观点，用文本举例，再说明观点的边界。</p>
        </div>
      </section>
      <LanguageNavigation navigation={navigation} />
      <div className="questions">
        {searchLiterature(materials, { language })
          .filter((w) => w.question)
          .map((w, i) => (
            <article key={w.id}>
              <span className="question-number">{String(i + 1).padStart(2, '0')}</span>
              <div>
                <small>
                  {languageName(metadataFor(w).languageId)} · {w.title} · {w.theme}
                </small>
                <h3>{w.question}</h3>
                <div className="interview-actions">
                  <button className="text-button" onClick={() => open(w)}>
                    准备回答与记录
                  </button>
                  <button
                    className="text-button edit-question"
                    disabled={!writable}
                    aria-label={'编辑' + w.title + '面试题'}
                    onClick={() => editor.show('interview', w)}
                  >
                    <PenLine size={16} />
                    编辑
                  </button>
                </div>
              </div>
            </article>
          ))}
      </div>
      <p className="source-line">以上为学习练习题，不代表学校官方考题。可以在条目笔记中保存回答提纲。</p>
    </TabsContent>
  )
}
