"use client";
import {researchRequest} from "@/lib/research-session";
import {SaveMaterial} from "./save-material";
import {VolumeLinks,type Volume} from "./volume-links";
import {WorkspaceContext} from "../../components/workspace-chrome";
import type {Suggestions} from "../../lib/library-center/suggestions";
import {useEffect,useState,lazy,Suspense} from "react";
import {PassageLocator} from "./passage-locator";
import {detectLanguage,languages,passages,statistics,type Language} from "../../lib/humanities/statistics";
import {Literary,type LiteratureRun} from "./literary";
import {ComparisonDesk} from "./comparison";
import {ProjectLink} from "../literature/atlas/project-link";
import {trainingHref} from "../literature/atlas/integration-links";
import {entities,domainEntity} from "../literature/atlas/network";
import {graphLink} from "./links";
import "./workspace.css";
type Metadata={volume?:Volume;rights?:string;noteIds?:string[];fileId:string;filename:string;domainEntity:string;title:string;author:string;translator:string;source:string;tags:string;language:Language;format:string};
const blank=():Metadata=>({fileId:"",filename:"",domainEntity:"",title:"",author:"",translator:"",source:"",tags:"",language:"und",format:"paste"});
type RecordItem={text_id:string;revision:number;metadata:string};
type History={id:string;revision:number;created_at:string;kind:string};
type Stats=ReturnType<typeof statistics>&{reviewedKeywords:string[]|null;note:string};
declare const ExamImports:{docxText:(f:File)=>Promise<string>};
declare const readExamPdf:(f:File,options:object)=>Promise<string[]>;
async function script(path:string){
  if(document.querySelector('script[data-ready="'+path+'"]'))return;
  await new Promise<void>((ok,fail)=>{const el=document.createElement("script");el.src=path;el.onload=()=>{el.dataset.ready=path;ok();};el.onerror=()=>{el.remove();fail(Error("文件提取组件加载失败。"));};document.head.appendChild(el);});
}
async function request(query="",payload?:object){
  const response=await researchRequest("/api/humanities"+query,payload?{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)}:{cache:"no-store"});
  const data=await response.json<any>();
  if(!response.ok)throw Error(data.error||"请求失败。");
  return data;
}
const ParallelDesk=lazy(()=>import('./parallel-desk'))
export default function Workbench(){
 if(typeof location!=='undefined'){
   const q=new URLSearchParams(location.search)
   if(q.has('parallel')||q.get('run')?.startsWith('cmp-'))return <Suspense fallback={<main><p role="status">正在读取版本工作台…</p></main>}><ParallelDesk/></Suspense>
 }
 return <TextWorkbench/>
}
function TextWorkbench(){
 const [sourceDigest,saveDigest]=useState("")
  const [list,setList]=useState<RecordItem[]>([]),[id,setId]=useState(""),[revision,setRevision]=useState(0);
  const [meta,setMeta]=useState(blank),[body,setBody]=useState(""),[dirty,change]=useState(false);
  const [history,setHistory]=useState<History[]>([]),[stats,setStats]=useState<Stats|null>(null),[stamp,setStamp]=useState("");
  const [literary,setLiterary]=useState<LiteratureRun|null>(null);
  const [comparison,setComparison]=useState<any>(null);
  const [runId,setRunId]=useState(""),[judgment,setJudgment]=useState(""),[chosen,setChosen]=useState("");
  const [exclude,setExclude]=useState(true),[custom,setCustom]=useState(""),[query,setQuery]=useState(""),[selected,select]=useState("");
  const [message,say]=useState(""),[busy,setBusy]=useState(false);
  const [archive,setArchive]=useState<{reports:{id:string;title:string;kind:string;createdAt:string}[];limited:boolean}>({reports:[],limited:false});
  const [sourceFocus,setSourceFocus]=useState("");
  const [projectPassage,setProjectPassage]=useState("");
  const [suggestions,setSuggestions]=useState<Suggestions|null>(null);
  const [file,setFile]=useState<File|null>(null);
  const [archiveEntity,setArchiveEntity]=useState("");
  const refresh=async()=>{const entity=new URLSearchParams(location.search).get("entity")??"";setArchiveEntity(entity);const [docs,reports]=await Promise.all([request(),request("?"+new URLSearchParams({archive:"1",entity}))]);setList(docs);setArchive(reports);};
  useEffect(()=>{const q=new URLSearchParams(location.search),run=q.get("run"),key=q.get("id"),rev=Number(q.get("revision"));
    void act("读取资料",async()=>{await refresh();const noteId=q.get("note");
      if(noteId){
        const item=await request("?"+new URLSearchParams({note:noteId}));
        if(item.existingRevision)await open(item.textId,item.existingRevision);
        else{
          setId(item.textId);setBody(item.content);
          setMeta({...blank(),title:item.title.slice(0,180),source:("笔记 "+item.id+" · v"+item.revision+" · "+(item.locator??"")).slice(0,500),domainEntity:item.domainEntity});
          change(true);
        }
      }else if(run)await showRun(run);else if(key&&Number.isSafeInteger(rev)&&rev>0){await open(key,rev);setSourceFocus(q.get("passage")??"");}});
  },[]);
  useEffect(()=>{if(sourceFocus)document.getElementById("dh-source-"+sourceFocus)?.scrollIntoView({block:"center"});},[sourceFocus,body]);
  async function act(label:string,fn:()=>Promise<void|string>){
    setBusy(true);say(label+"…");
    try{say(await fn()||label+"完成。");}catch(e){say(e instanceof Error?e.message:"操作失败。");}finally{setBusy(false);}
  }
  async function open(key:string,rev:number){
    const {doc,history}=await request("?"+new URLSearchParams({id:key,revision:String(rev)}));
    saveDigest(doc.digest);setFile(null);setSuggestions(null);setProjectPassage("");setId(key);setRevision(rev);setMeta({...blank(),...doc.metadata});setBody(doc.body);setSourceFocus("");setHistory(history);setLiterary(null);setComparison(null);change(false);setStats(null);select("");
  }
  function edit(key:Exclude<keyof Metadata,"noteIds"|"volume"|"rights">,value:string){setMeta({...meta,[key]:value});change(true);setStats(null);}
  function discard(){return !dirty||window.confirm("放弃尚未保存的编辑？");}
  async function loadFile(file:File){
    if(!file.size||file.size>8*1024*1024)throw Error("文件为空或超过 8 MB。");
    const format=file.name.split(".").pop()?.toLowerCase();
    let content="",manual=false;
    if(format==="txt"){
      try{content=new TextDecoder("utf-8",{fatal:true}).decode(await file.arrayBuffer());}catch{throw Error("TXT 编码无效，请另存为 UTF-8。");}
    }else if(format==="docx"){await script("/exam-imports.js");content=await ExamImports.docxText(file);}
    else if(format==="pdf"){
      await script("/exam-pdf.js");
      const scanned=new Error("scanned page");
      try{content=(await readExamPdf(file,{signal:new AbortController().signal,progress:say,recognize:()=>{throw scanned;}})).join("\n\n");}
      catch(e){if(e!==scanned)throw e;manual=true;}
    }
    else throw Error("仅支持 TXT、DOCX、PDF。");
    if(!manual&&(!content.trim()||content.length>256000||content.includes("\0")))throw Error("提取文字为空、含二进制内容或超过 256,000 个 UTF-16 码元。");
    const title=meta.title||file.name.slice(0,180);
    setSuggestions(null);setFile(file);setBody(content);setMeta({...meta,fileId:"",filename:"",title,format,language:detectLanguage(content)});change(true);setStats(null);
    if(manual)return "PDF 含扫描页，未能提取完整文字。已选择原文件，请将校对后的文字粘贴到原文框再保存。";
    if(content.length>32000)return "已读取全文，请核对语种、来源和分卷范围。";
    try{setSuggestions(await request("",{action:"suggest",title,author:meta.author,filename:file.name.slice(0,180),body:content}));}
    catch{return "文字已提取。关联建议暂不可用，可点击推荐资料关联重试。";}
  }
  function suggest(){return act("匹配资料",async()=>{setSuggestions(await request("",{action:"suggest",title:meta.title,author:meta.author,filename:(file?.name??meta.filename).slice(0,180),body}));});}
  useEffect(()=>{if(revision&&body&&new URLSearchParams(location.search).get("suggest")==="1")void suggest();},[id,revision]);
  async function showRun(key:string){
    if(key.startsWith("cmp-")){location.assign("/humanities?"+new URLSearchParams({run:key}));return;}
    const record=await request("?run="+encodeURIComponent(key));
    await open(record.text_id,record.revision);await refresh();
    if(record.kind.startsWith("literary-")){setComparison(null);setLiterary(record);return;}
    if(record.kind==="comparison"){setStats(null);setComparison(record);return;}
    setComparison(null);setStats(record.result);setStamp(record.created_at);setRunId(key);setJudgment(record.result.note);setChosen((record.result.reviewedKeywords??record.result.keywords).join(" "));
  }
  const parts=body.length<=32000?passages(body):[],row=stats?.rows.find(r=>r.word===selected),visible=stats?.rows.filter(r=>r.word.includes(query));
  const sections=new Map<string,number>();
  const chapterById=new Map(parts.map(p=>[p.id,p.chapter]));
  for(const hit of row?.hits??[]){const name=chapterById.get(hit.passage)??"正文";sections.set(name,(sections.get(name)??0)+1);}
  const matched=new Map(row?.hits.map(h=>[h.start,h]));
  function jump(start:number){requestAnimationFrame(()=>document.getElementById("hit-"+start)?.scrollIntoView({block:"center"}));}
  return <main className="dh-work"><nav aria-label="资料导航"><a href="/literature">全球文学研习</a> · <a href="/#library-center">统一资料库</a>{id&&revision>0&&<> · <a href={"/?"+new URLSearchParams({taskDocument:id})+"#task-center"}>设置文档任务</a></>}</nav><h1>数字人文分析工作台</h1><p>导入、校对并分析文本，保存可引用的研究证据。</p>
    <nav className="dh-section-links" aria-label="数字人文工作区">
      <a href="#dh-documents">文本资料</a>
      <a data-parallel-link href={"/humanities?"+new URLSearchParams({parallel:"1",...(id&&!dirty&&revision?{id,revision:String(revision)}:{})})}>版本对读与复算</a>
      <a href="#dh-analysis">文本分析</a>
      {id&&revision&&!dirty&&<a href="#dh-comparison">跨语言与译本对照</a>}
      <a href="#dh-archive">分析档案</a>
    </nav>
    <p role="status" aria-live="polite">{message}</p>
    <details id="dh-archive" open={!!archiveEntity||undefined}><summary>我的数字人文成果档案（{archive.reports.length}）</summary><p>保存的统计、个人解读和比较报告，可在私人图谱中手动关联研究项目。AI 候选不进入此档案。</p>
    {archiveEntity&&<p>关联实体 · {domainEntity(archiveEntity)?.name??archiveEntity} · <a href="/humanities">显示全部成果</a></p>}
    {archive.limited&&<p>当前档案仅显示有界的最近成果；更多记录可从原始文本的历史分析打开。</p>}
    {archive.reports.map(r=><div key={r.id}><button disabled={busy} onClick={()=>discard()&&act("读取成果",()=>showRun(r.id))}>{r.title} · {r.createdAt.slice(0,10)}</button> <a href={graphLink("dh_analysis",r.id)}>在图谱中查看</a><details><summary>关联此分析到研究项目</summary><ProjectLink entity={{id:r.id,name:r.title}} records={[]} source={{kind:"analysis",id:r.id}}/></details></div>)}
    <p><a href="/#knowledge-graph">打开私人知识图谱</a> · <a href="/#projects">个人研究项目</a></p></details><fieldset id="dh-documents" disabled={busy}><legend>我的阅读资料</legend>
    <button onClick={()=>{if(discard()){setFile(null);setSuggestions(null);setId("");setRevision(0);setMeta({...blank(),domainEntity:archiveEntity});setBody("");setHistory([]);setStats(null);setLiterary(null);setComparison(null);setSourceFocus("");change(false);}}}>新建文本</button>
    {list.map(item=><button key={item.text_id} onClick={()=>discard()&&act("读取",()=>open(item.text_id,item.revision))}>{JSON.parse(item.metadata).title} · v{item.revision}</button>)}</fieldset>
    <fieldset disabled={busy}><legend>原始文本 {revision?"· v"+revision:""}</legend><label>导入或重新上传<input type="file" accept=".txt,.pdf,.docx" onChange={e=>{const f=e.target.files?.[0];e.target.value="";if(f)act("提取文字",()=>loadFile(f));}}/></label>
    {([["title","标题"],["author","作者"],["translator","译者（可选）"],["source","来源"],["tags","标签"]] as const).map(([key,label])=><label key={key}>{label}<input data-meta-field={key} value={meta[key]} onChange={e=>edit(key,e.target.value)}/></label>)}
    <label>关联文学实体<select value={meta.domainEntity} onChange={e=>edit("domainEntity",e.target.value)}>
      <option value="">未关联</option>{entities.filter(e=>["作家","作品","思想"].includes(e.kind)||e.id===meta.domainEntity).map(e=><option key={e.id} value={e.id}>{e.kind} · {e.name}</option>)}
    </select></label>
    {meta.domainEntity&&<a href={"/literature?"+new URLSearchParams({entity:meta.domainEntity})+"#relations"}>核对文学实体及来源</a>}
    <label>语言<select data-meta-lang value={meta.language} onChange={e=>edit("language",e.target.value)}>{Object.entries(languages).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
    <label>原文<textarea id="dh-original-text" rows={6} value={body} onChange={e=>{setBody(e.target.value);setSuggestions(null);setStats(null);change(true);}}/></label>
    <button type="button" disabled={!body.trim()||body.length>32000} onClick={()=>void suggest()}>推荐资料关联</button>
    {!!meta.noteIds?.length&&<details><summary>已选择的笔记</summary><ul>{meta.noteIds.map((noteId,i)=><li key={noteId}><a href={"/reading-notes#note/"+encodeURIComponent(noteId)}>关联笔记 {i+1}</a><button type="button" onClick={()=>{setMeta({...meta,noteIds:meta.noteIds?.filter(id=>id!==noteId)});change(true);}}>移除关联</button></li>)}</ul></details>}
    {suggestions&&<section aria-label="建议关联"><h3>建议关联</h3><p>根据作者名、书名、语种特征及主题匹配。请先核对，再选择要保存的关联。</p>
      <button type="button" onClick={()=>edit("language",suggestions.language.id)}>采用语种：{suggestions.language.title}</button>
      {suggestions.authors.map(a=><button type="button" key={a.id} title={a.reason} onClick={()=>{setMeta({...meta,author:a.title,domainEntity:meta.domainEntity||a.id});change(true);}}>采用作者：{a.title}</button>)}
      {suggestions.works.map(w=><button type="button" key={w.id} title={w.reason} onClick={()=>edit("domainEntity",w.id)}>关联作品：{w.title}</button>)}
      {suggestions.themes.map(t=><button type="button" key={t} onClick={()=>edit("tags",[...new Set([...meta.tags.split(/[、，,\s]+/).filter(Boolean),t])].join("、").slice(0,500))}>添加主题：{t}</button>)}
      {suggestions.notes.map(n=><div key={n.id}><a href={"/reading-notes#note/"+encodeURIComponent(n.id)}>{n.title}</a> <button type="button" disabled={meta.noteIds?.includes(n.id)||(meta.noteIds?.length??0)>=12} onClick={()=>{setMeta({...meta,noteIds:[...(meta.noteIds??[]),n.id]});change(true);}}>关联此笔记</button></div>)}
      {suggestions.projects.length>0&&<p>匹配的研究项目：{suggestions.projects.map(p=><span key={p.id}><a href={"/?openProject="+encodeURIComponent(p.id)+"#projects"}>{p.title}</a>{" · "}</span>)}保存原文后可在「把原文段落加入研究项目」中确认。</p>}
    </section>}
    <SaveMaterial id={id} revision={revision} body={body} file={file} meta={meta} act={act} complete={async (key,revision)=>{await open(key,revision);await refresh()}}/>
    {meta.volume&&!dirty&&<VolumeLinks volume={meta.volume} id={id} rights={meta.rights}/>}
    {meta.fileId&&<p><a href={"/api/humanities?"+new URLSearchParams({original:meta.fileId})}>下载原文件 · {meta.filename}</a></p>}
    {id&&revision>0&&!dirty&&<><p><a href={trainingHref("text",id,String(revision))}>将此原文版本用于训练</a></p>
      {parts[0]&&<details><summary>把原文段落加入研究项目</summary><label>选择段落<select value={projectPassage||parts[0].id} onChange={e=>setProjectPassage(e.target.value)}>{parts.map(p=><option key={p.id} value={p.id}>{p.id} · {p.text.slice(0,60)}</option>)}</select></label>
        <ProjectLink entity={{id,name:meta.title}} records={[]} source={{kind:"text",id,revision,passage:projectPassage||parts[0].id}} key={id+":"+revision+":"+projectPassage}/></details>}</>}
    {id&&<button onClick={()=>window.confirm("删除本文、全部版本、分析记录及引用该文本的比较报告？")&&act("删除",async()=>{await request("",{action:"delete",id,revision});setId("");setRevision(0);setBody("");setMeta(blank());setStats(null);setHistory([]);setLiterary(null);setComparison(null);setSourceFocus("");change(false);await refresh();})}>删除文本</button>}</fieldset>
    {id&&revision&&!dirty&&<section><h2>原文与知识关联</h2><WorkspaceContext kind="document" id={id} revision={revision}/><a href={graphLink("dh_text",id,String(revision))}>在私人图谱中查看此原文版本</a>
      {sourceFocus&&<PassageLocator id={id} revision={revision} digest={sourceDigest} passage={sourceFocus} part={parts.find(p=>p.id===sourceFocus)}/>}
    </section>}
    <fieldset id="dh-analysis" disabled={busy||dirty||!revision}><legend>词频与关键词</legend><label><input type="checkbox" checked={exclude} onChange={e=>setExclude(e.target.checked)}/>排除常见虚词</label><label>自定义停用词（空格分隔）<input value={custom} onChange={e=>setCustom(e.target.value)}/></label>
    <button onClick={()=>act("统计",async()=>{const r=await request("",{action:"statistics",id,revision,exclude,custom:custom.split(/\s+/).filter(Boolean)});await showRun(r.run);})}>计算并保存</button></fieldset>
    {history.length>0&&<details><summary>历史分析（{history.length}）</summary>{history.map(h=><button key={h.id} disabled={busy} onClick={()=>discard()&&act("读取历史",()=>showRun(h.id))}>v{h.revision} · {h.kind==="statistics"?"词频":h.kind==="literary-ai"?"AI 文学建议":h.kind==="literary-review"?"个人解读":h.kind==="comparison"?"跨语言比较":"分析"} · {h.created_at}</button>)}</details>}
    {id&&revision&&!dirty&&<Literary key={id+"-"+revision+"-"+(literary?.id??"new")} body={body} record={literary} busy={busy} act={act} submit={(action,extra)=>request("",{id,revision,action,...extra})} show={showRun}/>}
    {id&&revision&&!dirty&&<section id="dh-comparison"><ComparisonDesk key={id+"-"+revision} id={id} revision={revision} list={list} record={comparison} busy={busy} act={act} onRecord={async record=>{setComparison(record);if(record){const current=await request("?"+new URLSearchParams({id,revision:String(revision)}));setHistory(current.history);await refresh();}}}/></section>}
    {comparison&&<button disabled={busy} onClick={()=>window.confirm("删除这份比较报告？原始文本不受影响。")&&act("删除比较报告",async()=>{await request("",{id,revision,action:"removeRun",run:comparison.id});await open(id,revision);await refresh();})}>删除此比较报告</button>}
    {literary&&<button disabled={busy} onClick={()=>window.confirm("删除此分析版本？")&&act("删除分析",async()=>{await request("",{id,revision,action:"removeRun",run:literary.id});await open(id,revision);await refresh();})}>删除此文学分析</button>}
    {stats&&<section><h2>统计结果</h2><p>全文 · {stats.total} 个有效词次 · {stats.paragraphCount} 段 · {stamp}</p><details><summary>方法与参数</summary><p>Intl.Segmenter 按{languages[stats.language]}词边界切分，统一词形宽度和大小写。各语种切分规则不同。关键词按次数 × ln[(段数+1)/(含词段数+1)] 排序。单段文本无法估计段间区分度。</p><p>{stats.algorithm} · 常见停用词{stats.options.exclude?"已排除":"已保留"} · 自定义：{stats.options.custom.join("、")||"无"}</p></details>
    <h3>关键词</h3>{stats.keywords.map(w=><button key={w} onClick={()=>select(w)}>{w}</button>)}{!stats.keywords.length&&<p>段间差异不足。</p>}
    <fieldset disabled={busy}><legend>我的判断</legend><label>保留或补充的关键词（用空格分隔）<input value={chosen} onChange={e=>setChosen(e.target.value)}/></label><label>我的分析笔记<textarea value={judgment} onChange={e=>setJudgment(e.target.value)}/></label>
    <button onClick={()=>act("保存判断",async()=>{const r=await request("",{action:"statistics",id,revision,...stats.options,keywords:chosen.split(/\s+/).filter(Boolean),note:judgment});await showRun(r.run);})}>另存分析版本</button>
    <button onClick={()=>window.confirm("删除这一条分析记录？")&&act("删除分析",async()=>{await request("",{action:"removeRun",id,revision,run:runId});await open(id,revision);await refresh();})}>删除此分析</button></fieldset>
    <h3>词云</h3><div>{stats.rows.slice(0,40).map(r=><button key={r.word} style={{fontSize:(1+Math.sqrt(r.count/stats.rows[0].count))+"rem"}} onClick={()=>select(r.word)}>{r.word}</button>)}</div>
    <label>查找词语<input value={query} onChange={e=>setQuery(e.target.value)}/></label><ol>{visible?.slice(0,100).map(r=><li key={r.word}><button onClick={()=>select(r.word)}>{r.word}</button> {r.count} 次 <meter max={stats.rows[0].count} value={r.count}/></li>)}</ol>
    {row&&<div><h3>{row.word} · 原文位置</h3>{Array.from(sections,([name,count])=><p key={name}>{name}：{count} 次</p>)}{row.hits.map(h=><button key={h.start} onClick={()=>jump(h.start)}>{h.passage} · {h.start+1}</button>)}</div>}
    <h3>原文逐段核对</h3>{parts.map(p=>{const content=[];let prev=0;for(let i=0;i<p.text.length;i++){const hit=matched.get(p.start+i);if(hit){content.push(p.text.slice(prev,i),<mark key={i} id={"hit-"+hit.start}>{body.slice(hit.start,hit.end)}</mark>);prev=hit.end-p.start;i=prev-1;}}return <p key={p.id}><small>{p.chapter} · {p.id}</small><br/>{content}{p.text.slice(prev)}</p>;})}</section>}
  </main>;
}
