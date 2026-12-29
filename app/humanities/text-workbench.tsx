import { useTextWorkbench } from './use-text-workbench'
import { DocumentEditor } from './document-editor'
import { AnalysisPanels } from './analysis-panels'
import { domainEntity } from '../literature/atlas/network'
import { ProjectLink } from '../literature/atlas/project-link'
import { graphLink } from './links'
// Links into the hash-based study shell must load its separate entry point.
const studyLinks = { library: '/#library-center', graph: '/#knowledge-graph', projects: '/#projects' }

export default function TextWorkbench() {
  const model = useTextWorkbench()
  const {
    state: { id, revision, dirty },
    busy,
    message,
    act,
    archive,
    archiveEntity,
    discard,
    showRun,
    open,
    list,
    dispatch,
  } = model
  return (
    <main className="dh-work">
      <nav aria-label="资料导航">
        <a href="/literature">全球文学研习</a> · <a href={studyLinks.library}>统一资料库</a>
        {id && revision > 0 && (
          <>
            {' '}
            · <a href={'/?' + new URLSearchParams({ taskDocument: id }) + '#task-center'}>设置文档任务</a>
          </>
        )}
      </nav>
      <h1>数字人文分析工作台</h1>
      <p>导入、校对并分析文本，保存可引用的研究证据。</p>
      <nav className="dh-section-links" aria-label="数字人文工作区">
        <a href="#dh-documents">文本资料</a>
        <a
          data-parallel-link
          href={
            '/humanities?' +
            new URLSearchParams({
              parallel: '1',
              ...(id && !dirty && revision ? { id, revision: String(revision) } : {}),
            })
          }
        >
          版本对读与复算
        </a>
        <a href="#dh-analysis">文本分析</a>
        {id && revision && !dirty && <a href="#dh-comparison">跨语言与译本对照</a>}
        <a href="#dh-archive">分析档案</a>
      </nav>
      <p role="status" aria-live="polite">
        {message}
      </p>
      <details id="dh-archive" open={!!archiveEntity || undefined}>
        <summary>我的数字人文成果档案（{archive.reports.length}）</summary>
        <p>保存的统计、个人解读和比较报告，可在私人图谱中手动关联研究项目。AI 候选不进入此档案。</p>
        {archiveEntity && (
          <p>
            关联实体 · {domainEntity(archiveEntity)?.name ?? archiveEntity} ·{' '}
            <a href="/humanities">显示全部成果</a>
          </p>
        )}
        {archive.limited && <p>当前档案仅显示有界的最近成果；更多记录可从原始文本的历史分析打开。</p>}
        {archive.reports.map((r) => (
          <div key={r.id}>
            <button disabled={busy} onClick={() => discard() && act('读取成果', () => showRun(r.id))}>
              {r.title} · {r.createdAt.slice(0, 10)}
            </button>{' '}
            <a href={graphLink('dh_analysis', r.id)}>在图谱中查看</a>
            <details>
              <summary>关联此分析到研究项目</summary>
              <ProjectLink
                entity={{ id: r.id, name: r.title }}
                records={[]}
                source={{ kind: 'analysis', id: r.id }}
              />
            </details>
          </div>
        ))}
        <p>
          <a href={studyLinks.graph}>打开私人知识图谱</a> · <a href={studyLinks.projects}>个人研究项目</a>
        </p>
      </details>
      <fieldset id="dh-documents" disabled={busy}>
        <legend>我的阅读资料</legend>
        <button
          onClick={() => {
            if (discard()) dispatch({ type: 'new', domainEntity: archiveEntity })
          }}
        >
          新建文本
        </button>
        {list.map((item) => (
          <button
            key={item.text_id}
            onClick={() => discard() && act('读取', () => open(item.text_id, item.revision))}
          >
            {JSON.parse(item.metadata).title} · v{item.revision}
          </button>
        ))}
      </fieldset>
      <DocumentEditor model={model} />
      <AnalysisPanels model={model} />
    </main>
  )
}
