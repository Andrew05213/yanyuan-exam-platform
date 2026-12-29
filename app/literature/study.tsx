"use client"
import { useState, useEffect, useEffectEvent, useRef } from "react"
import { ResearchMapTab } from "./research-home-tabs"
import "./atlas/atlas.css"
import { Globe2, BookOpen, Mic, Lock, Library } from "lucide-react"
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs"
import { Progress } from "@/components/ui/progress"
import { Toaster } from "sonner"
import { workReadingNote } from "./notes"
import { GroundedQuestions } from "./grounded-questions"
import { trainingHref } from "./atlas/integration-links"
import { CrossTrackIntegration } from "./cross-track-integration"
import { Notebook } from "./notebook"
import { ResearchHome } from "./research-home"
import { EditionDesk } from "./edition-desk"
import { ReadingWorkbench } from "./reading-workbench"
import { Community } from "./community"
import { languageLabel, disciplineLabel } from "./research-catalog"
import { GovernanceGate } from "./governance"
import { ReviewDesk } from "./review-desk"
import { useStudyNavigation } from "./use-study-navigation"
import { useStudyLibrary, useLibraryAccess } from "./use-study-library"
import { useStudyNotes, newEntry } from "./use-study-notes"
import { useMaterialEditor } from "./use-material-editor"
import { CatalogTab, HistoryTab, InterviewTab } from "./study-catalog"
import { NoteDialog } from "./study-note-dialog"
import { MaterialDialogs } from "./study-material-dialog"

function redirectNote(hash: string) {
  location.replace("/reading-notes" + (hash === "notes" ? "" : "#" + hash))
}
const dock = [
  ["/#today", "首页"],
  ["/#schools", "学习"],
  ["/reading-notes", "笔记"],
  ["/literature#community", "研究"],
  ["/#saved", "档案"],
]
export default function Study({ notebook = false }: { notebook?: boolean }) {
  useEffect(() => {
    if (!document.querySelector('link[rel="manifest"]')) {
      const link = document.createElement("link")
      link.rel = "manifest"
      link.href = "/hezhi-manifest.json"
      document.head.appendChild(link)
    }
  }, [])
  const [homeMember, setHomeMember] = useState(false)
  const library = useStudyLibrary(notebook)
  const { materials, entries, login, returnTo, error, load, writable, loading, localDrafts } = library
  const navigation = useStudyNavigation(notebook, materials, redirectNote)
  const { tab, navigate, readerWork, setReadingDirty } = navigation
  const showCommunity = tab === "community" || writable || (tab === "research" && homeMember)
  useLibraryAccess(notebook || tab !== "research", load)
  const notes = useStudyNotes(library)
  const { draft, open, recover, discard, moveEntry, linkedWork } = notes
  const editor = useMaterialEditor(library, navigation.saved)
  const completed = materials.filter((w) => workReadingNote(entries, w)?.status === "已读").length
  const excerptLocator = draft?.locator?.match(/^研习 v(\d+) · ([A-Za-z0-9_-]{1,100}) · /)
  const deepLinkChecked = useRef(false)
  const followLink = useEffectEvent(() => {
    if (notebook) {
      if (!writable || !location.hash.startsWith("#note/")) return
      const note = entries.find(
        (n) => n.folder === "active" && encodeURIComponent(n.id) === location.hash.slice(6),
      )
      if (note) recover(note)
      return
    }
    const id = new URLSearchParams(location.search).get("work")
    const w = materials.find((m) => m.id === id)
    if (w) {
      if (location.hash === "#reader") navigation.setReaderWork(w.id)
      else open(w)
    }
  })
  useEffect(() => {
    if (loading || error || deepLinkChecked.current) return
    deepLinkChecked.current = true
    followLink()
  }, [loading, error])
  return (
    <>
      <Toaster richColors />
      <main className="shell">
        {notebook ? (
          <header className="notebook-intro">
            <img src="/assets/sansui-study.webp" width={1440} height={960} alt="" />
            <h1>研究与读书笔记</h1>
            <p>记录读过的作品、摘录与面试复练。</p>
            <span className="private">
              <Lock size={15} /> 仅本人可见
            </span>
          </header>
        ) : tab === "research" ? null : tab === "editions" ? (
          <h1 className="sr-only">中日文学版本对读</h1>
        ) : (
          <header className="intro">
            <div>
              <h1>全球文学研习</h1>
              <a href="/humanities">数字人文分析工作台</a>
              <p className="sub">按原作语种探索文学、比较阅读与研究专题；保留原有日本文学资料。</p>
            </div>
            <div className="reading-summary">
              <BookOpen size={22} />
              <strong>
                {completed}
                <span> / {materials.length}</span>
              </strong>
              <span>已读条目</span>
              <Progress
                value={materials.length ? (completed / materials.length) * 100 : 0}
                aria-label="已读比例"
              />
            </div>
          </header>
        )}
        {(notebook || tab !== "research") && login && (
          <div className="notice">
            登录后可保存笔记和阅读进度。
            <a href={"/signin-with-chatgpt?return_to=" + encodeURIComponent(returnTo)} target="_top">
              登录学习账号
            </a>
          </div>
        )}
        {(notebook || tab !== "research") && error && (
          <div className="notice" role="alert">
            {error}
            <button onClick={() => void load()}>重新读取</button>
          </div>
        )}
        {notebook && draft?.updated_at && draft.folder !== "trash" && draft.folder !== "archived" && (
          <p className="library-actions">
            {excerptLocator && draft.workId && (
              <a
                href={
                  "/literature?" +
                  new URLSearchParams({
                    work: draft.workId,
                    readerRevision: excerptLocator[1],
                    readerPassage: excerptLocator[2],
                  }) +
                  "#reader"
                }
              >
                核对研习选段
              </a>
            )}
            <a href={"/humanities?" + new URLSearchParams({ note: draft.id })}>
              用已保存笔记开启文本分析
            </a>
            <a href={trainingHref("private", draft.id, draft.updated_at)}>将已保存笔记备选为训练素材</a>
          </p>
        )}
        {(notebook || tab !== "research") && writable && localDrafts.length > 0 && (
          <details className="notice">
            <summary>本机有 {localDrafts.length} 篇未提交的笔记草稿</summary>
            {localDrafts.map((n) => (
              <p key={n.id}>
                {n.title || "无标题笔记"}　<button onClick={() => recover(n)}>恢复草稿</button>　
                <button onClick={() => discard(n.id)}>丢弃草稿</button>
              </p>
            ))}
          </details>
        )}
        {notebook &&
          !loading &&
          location.hash.startsWith("#note/") &&
          new URLSearchParams(location.search).has("noteRevision") &&
          !entries.some(
            (n) => n.folder === "active" && encodeURIComponent(n.id) === location.hash.slice(6),
          ) && (
            <p className="notice" role="alert">
              所引笔记已移出使用中列表，或当前账号无法查看。
            </p>
          )}
        {notebook ? (
          <Notebook
            entries={entries}
            materials={materials}
            loading={loading}
            writable={writable}
            workId={linkedWork}
            create={() => recover(newEntry())}
            open={recover}
            reload={() => load(true)}
            move={moveEntry}
          />
        ) : (
          <Tabs value={tab} onValueChange={navigate}>
            <TabsList className="navigation" variant="line" aria-label="文学研习">
              <TabsTrigger value="research">研究首页</TabsTrigger>
              <TabsTrigger value="library">
                <Library />
                研究资料
              </TabsTrigger>
              <TabsTrigger value="editions">
                <BookOpen />
                版本对读
              </TabsTrigger>
              <TabsTrigger value="reader">
                <BookOpen />
                专业研习
              </TabsTrigger>
              <TabsTrigger value="history">
                <BookOpen />
                文学脉络
              </TabsTrigger>
              <TabsTrigger value="transmission">思想传播</TabsTrigger>
              <TabsTrigger value="stars">文学知识星图</TabsTrigger>
              <TabsTrigger value="relations">文学关系</TabsTrigger>
              <TabsTrigger value="atlas">
                <Globe2 />
                文学地图与时间轴
              </TabsTrigger>
              <TabsTrigger value="interview">
                <Mic />
                面试练习
              </TabsTrigger>
              <TabsTrigger value="review">复习与进度</TabsTrigger>
              <TabsTrigger value="integration">两条主线联动</TabsTrigger>
              <TabsTrigger value="training-source">资料出题</TabsTrigger>
              {showCommunity && <TabsTrigger value="community">研究社区</TabsTrigger>}
            </TabsList>
            <TabsContent value="research">
              <ResearchHome onMember={setHomeMember} />
            </TabsContent>
            <CatalogTab navigation={navigation} library={library} editor={editor} open={open} />
            <TabsContent value="integration">
              <CrossTrackIntegration />
            </TabsContent>
            <TabsContent value="training-source">
              {writable ? (
                <GroundedQuestions initialTopic="" />
              ) : (
                <p>登录并加载本人资料后，可使用资料驱动出题。</p>
              )}
            </TabsContent>
            <TabsContent value="transmission">
              <ResearchMapTab name="transmission" />
            </TabsContent>
            <TabsContent value="stars">
              <ResearchMapTab name="stars" />
            </TabsContent>
            <TabsContent value="relations">
              <ResearchMapTab name="relations" />
            </TabsContent>
            <TabsContent value="atlas">
              <ResearchMapTab name="atlas" />
            </TabsContent>
            <TabsContent value="editions">
              <EditionDesk writable={writable} />
            </TabsContent>
            <TabsContent value="reader">
              <ReadingWorkbench
                key={readerWork}
                initialWork={readerWork}
                materials={materials}
                enabled={writable}
                onDirty={setReadingDirty}
              />
            </TabsContent>
            {showCommunity && (
              <TabsContent value="community">
                {writable ? (
                  <GovernanceGate>
                    <Community
                      entries={entries}
                      refreshNotes={() => load(true)}
                      createNote={(topic, source) =>
                        recover({
                          ...newEntry(),
                          title: source ? "回应：" + source.title : topic.title,
                          language: "中文",
                          sourceLanguage:
                            source?.sourceLanguage ||
                            (topic.languageId ? languageLabel(topic.languageId) : ""),
                          discipline:
                            source?.discipline ||
                            (topic.discipline ? disciplineLabel(topic.discipline) : ""),
                          content:
                            "研究问题：" +
                            topic.title +
                            "\n\n" +
                            (topic.description
                              ? "研究范围与检索线索：\n" + topic.description + "\n\n"
                              : "") +
                            "文本或文献依据（待核对）：\n\n尚待研究：\n",
                        })
                      }
                    />
                  </GovernanceGate>
                ) : (
                  <p role="status">
                    {login
                      ? "登录后查看研究社区。"
                      : error
                        ? "暂时无法检查社区访问权限。"
                        : "正在读取社区…"}
                  </p>
                )}
              </TabsContent>
            )}
            <TabsContent value="review">
              {writable ? (
                <ReviewDesk
                  entries={entries.filter((entry) => entry.folder === "active")}
                  materials={materials}
                  edit={recover}
                  open={open}
                />
              ) : (
                <p>登录并加载个人档案后可查看学习进度。</p>
              )}
            </TabsContent>
            <HistoryTab navigation={navigation} library={library} open={open} />
            <InterviewTab navigation={navigation} library={library} editor={editor} open={open} />
          </Tabs>
        )}
      </main>
      <nav className="literature-mobile-dock" aria-label="快捷导航">
        {dock.map(([href, title]) => (
          <a
            href={href}
            key={href}
            aria-current={href === "/reading-notes" && notebook ? "page" : undefined}
          >
            {title}
          </a>
        ))}
      </nav>
      <NoteDialog notebook={notebook} notes={notes} library={library} navigation={navigation} />
      <MaterialDialogs editor={editor} library={library} />
    </>
  )
}
