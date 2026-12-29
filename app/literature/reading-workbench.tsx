"use client";
import {researchRequest} from "@/lib/research-session";
import {WorkspaceContext} from "../../components/workspace-chrome";
import {trainingHref} from "./atlas/integration-links";
import {identityForMaterial,entityHref} from "./atlas/identity";
import {useState,useEffect,useEffectEvent,useRef} from "react";
import type {Material} from "./materials";
import {oralLinks} from "./oral-links";
import {metadataFor,languageName,searchLiterature,literatureLanguages} from "./world-literature";
import {blankPassage,emptyDesk,validateDesk,passageAnchor,annotationStale,citationText,type ReadingDesk,type Passage} from "../../lib/literature-reading-desk";
import type {ResearchResult} from "../../lib/research-assistant-contract";
type Preview={fingerprint:string;nonce:string;destination:{host:string;model:string};sources:{key:string;text:string}[];question:string};
type Snapshot={revision:number;desk:ReadingDesk|null};
async function request<T>(url:string,body?:unknown,method="POST",signal?:AbortSignal):Promise<T>{
 const r=await researchRequest(url,{cache:"no-store",credentials:"same-origin",signal,...(body?{method,headers:{"Content-Type":"application/json"},body:JSON.stringify(body)}:{})});
 const d:unknown=await r.json();if(!r.ok){const error=d&&typeof d==="object"&&"error" in d&&typeof d.error==="string"?d.error:"操作未完成。";throw Error(error);}return d as T;
}
const url=(id:string)=>"/api/literature/reading-desk?work="+encodeURIComponent(id);
const download=(name:string,text:string)=>{const href=URL.createObjectURL(new Blob([text],{type:"text/plain;charset=utf-8"})),a=document.createElement("a");a.href=href;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(href),1000);};
export function ReadingWorkbench({materials,enabled,initialWork,onDirty}:{materials:Material[];enabled:boolean;initialWork:string;onDirty:(v:boolean)=>void}){
 const [query,setQuery]=useState(""),[lang,setLang]=useState(""),[workId,setWorkId]=useState(initialWork),[desk,setDesk]=useState<ReadingDesk>(emptyDesk),[revision,setRevision]=useState(0),[dirty,setDirty]=useState(false),[loaded,setLoaded]=useState(false),[busy,setBusy]=useState(enabled&&!!initialWork),[message,setMessage]=useState(""),[rights,setRights]=useState(false),[mode,setMode]=useState("parallel"),[focus,setFocus]=useState(false),[editing,setEditing]=useState(false),[reload,setReload]=useState(0);
 const [compareId,setCompareId]=useState(""),[comparison,setComparison]=useState<{work:string;desk:ReadingDesk}|null>(null),[comparePos,setComparePos]=useState(""),[compareBusy,setCompareBusy]=useState(false);
 const [question,setQuestion]=useState(""),[preview,setPreview]=useState<{body:{scope:string;task:string;question:string;language:string;excerpt:string};data:Preview}|null>(null),[result,setResult]=useState<ResearchResult|null>(null),[aiBusy,setAiBusy]=useState(false);
 const generation=useRef({desk:0,ai:0,compare:0}),saveLock=useRef(false),aiLock=useRef(false);
 const work=materials.find(w=>w.id===workId),other=materials.find(w=>w.id===comparison?.work),current=desk.passages.find(p=>p.id===desk.position),otherPassage=comparison?.desk.passages.find(p=>p.id===comparePos),matches=searchLiterature(materials,{query,language:lang});
 const [note,setNote]=useState<{id:string;updated_at:string;source:string}|null>(null);
 const passageIndex=desk.passages.findIndex(p=>p.id===desk.position);
 function goToPassage(id:string){
  replace({...desk,position:id});
  setEditing(false);
  setMessage("");
 }
 function mark(v:boolean){setDirty(v);onDirty(v);}
 function clearAI(){generation.current.ai++;setPreview(null);setResult(null);}
 function replace(next:ReadingDesk){if(saveLock.current)return;setDesk(next);mark(true);clearAI();}
 function change(patch:Partial<Passage>){if(current)replace({...desk,passages:desk.passages.map(p=>p.id===current.id?{...p,...patch}:p)});}
 function begin(id:string){
  generation.current.desk++;
  generation.current.compare++;
  setLoaded(false);
  setBusy(enabled&&!!id);
  setDesk(emptyDesk());
  setRevision(0);
  setRights(false);
  setNote(null);
  setMessage("");
  setComparison(null);
  setCompareId("");
  setComparePos("");
  setCompareBusy(false);
  clearAI();
  setEditing(false);
  mark(false);
  if(id===workId)setReload(x=>x+1);
  else setWorkId(id);
 }
 useEffect(()=>{
  if(!enabled||!workId)return;
  const requests=generation.current;
  const ticket=++requests.desk,controller=new AbortController();
  request<Snapshot>(url(workId),undefined,"GET",controller.signal).then(d=>{
   if(ticket!==requests.desk)return;
   const ready=d.desk||emptyDesk(),query=new URLSearchParams(location.search),requested=query.get("readerPassage");
   if(requested&&workId===query.get("work")){
    if(d.revision===Number(query.get("readerRevision"))&&ready.passages.some(p=>p.id===requested))
     ready.position=requested;
    else setMessage("研习记录已有新版本。旧选段内容仍可从原笔记核对。");
   }
   setDesk(ready);
   setRevision(d.revision);
   setLoaded(true);
  }).catch(e=>{
   if(!controller.signal.aborted&&ticket===requests.desk)setMessage(e.message);
  }).finally(()=>{if(ticket===requests.desk)setBusy(false);});
  return ()=>{controller.abort();requests.desk++;};
 },[workId,enabled,reload]);
 useEffect(()=>{if(!dirty)return;const warn=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue="";};window.addEventListener("beforeunload",warn);return()=>window.removeEventListener("beforeunload",warn);},[dirty]);
 const clearDirty=useEffectEvent(()=>onDirty(false));
 useEffect(()=>{
  const requests=generation.current;
  return ()=>{requests.ai++;requests.compare++;clearDirty();};
 },[]);
 useEffect(()=>{
  if(!focus)return;
  const exit=(event:KeyboardEvent)=>{
   if(event.key==="Escape"&&!event.defaultPrevented&&!document.querySelector("dialog[open]"))setFocus(false);
  };
  window.addEventListener("keydown",exit);
  return ()=>window.removeEventListener("keydown",exit);
 },[focus]);
 function choose(id:string){if(busy||saveLock.current||id===workId)return;if(dirty&&!window.confirm("切换作品将放弃未保存草稿。继续？"))return;begin(id);}
 async function save(){if(saveLock.current||!loaded||!work)return;const data=validateDesk(desk);if(!data){setMessage("请填写原文、译文各自的版本或页码来源，并检查段落数量及长度。");return;}if(data.passages.some(p=>p.original.trim()||p.translation.trim())&&!rights){setMessage("请先确认有权使用这些文本。");return;}saveLock.current=true;setBusy(true);const ticket=generation.current.desk;try{const r=await request<{revision:number}>(url(workId),{desk:data,revision,rightsConfirmed:rights},"PUT");if(ticket===generation.current.desk){setRevision(r.revision);mark(false);setMessage("已保存云端研习记录与阅读位置。");}}catch(e){if(ticket===generation.current.desk)setMessage(e instanceof Error?e.message:"保存失败");}finally{saveLock.current=false;if(ticket===generation.current.desk)setBusy(false);}}
 async function compare(){if(!compareId||compareId===workId||compareBusy)return;clearAI();setComparison(null);const ticket=++generation.current.compare,w=generation.current.desk,id=compareId;setCompareBusy(true);try{const r=await request<Snapshot>(url(id));if(ticket===generation.current.compare&&w===generation.current.desk){const d=r.desk||emptyDesk();setComparison({work:id,desk:d});setComparePos(d.position||d.passages[0]?.id||"");}}catch(e){if(ticket===generation.current.compare&&w===generation.current.desk)setMessage(e instanceof Error?e.message:"读取失败");}finally{if(ticket===generation.current.compare)setCompareBusy(false);}}
 async function prepareAI(){if(aiLock.current||!work||!current||!question.trim()||!rights)return;const excerpt=[citationText(work.title,{...current,annotation:"",anchor:""}),other&&otherPassage?citationText(other.title,{...otherPassage,annotation:"",anchor:""}):""].filter(Boolean).join("\n\n----\n\n");if(excerpt.length>4500){setMessage("拟发送内容超过4500字符，请缩短选段或关闭比较。");return;}clearAI();const ticket=generation.current.ai,body={scope:"private",task:"literature",question:question.trim(),language:"中文",excerpt};aiLock.current=true;setAiBusy(true);try{const data=await request<Preview>("/api/literature/research-ai",{action:"excerpt-preview",...body});if(ticket===generation.current.ai)setPreview({body,data});}catch(e){if(ticket===generation.current.ai)setMessage(e instanceof Error?e.message:"预览失败");}finally{aiLock.current=false;setAiBusy(false);}}
 async function analyze(){if(aiLock.current||!preview||!rights)return;const {body,data}=preview;setPreview(null);const ticket=generation.current.ai;aiLock.current=true;setAiBusy(true);try{const r=await request<{result:ResearchResult}>("/api/literature/research-ai",{action:"excerpt-analyze",...body,nonce:data.nonce,fingerprint:data.fingerprint,confirm:true});if(ticket===generation.current.ai)setResult(r.result);}catch(e){if(ticket===generation.current.ai)setMessage((e instanceof Error?e.message:"分析失败")+" 不会自动重试。");}finally{aiLock.current=false;setAiBusy(false);}}
 const pane=(p:Passage)=><div className={"reader-panes reader-"+mode}>{mode!=="translation"&&<section><h4>原文</h4><p className="reader-source">{p.originalSource||"来源待填写"}</p><div dir="auto" className="reader-text">{p.original||"尚未录入"}</div></section>}{mode!=="original"&&<section><h4>译文</h4><p className="reader-source">{p.translationSource||"来源待填写"}</p><div dir="auto" className="reader-text">{p.translation||"尚未录入"}</div></section>}</div>;
 async function createExcerptNote(){
  if(!work||!current||!revision||dirty||busy||!current.original.trim())return;
  const ticket=generation.current.desk;
  const source=work.id+":"+current.id+":"+revision;
  setBusy(true);
  try{
   const id="note_"+crypto.randomUUID();
   const written=await request<{entry:{id:string;updated_at:string}}>("/api/literature/entries",{
    id,title:(work.title+" · "+current.id).slice(0,200),workId:work.id,status:"在读",
    locator:("研习 v"+revision+" · "+current.id+" · "+current.originalSource).slice(0,300),
    sourceLanguage:languageName(metadataFor(work).languageId),content:current.original
   },"PUT");
   if(ticket!==generation.current.desk)return;
   setNote({...written.entry,source});setMessage("已保存选段笔记。");
  }catch(e){if(ticket===generation.current.desk)setMessage((e as Error).message);}finally{if(ticket===generation.current.desk)setBusy(false);}
 }
 return <section className={"reading-workbench"+(focus?" reader-focus":"")} aria-label="文学研习工作台">
 <header className="section-heading"><div><h2>专业研习工作台</h2><p>原译对读、段落批注与跨作品比较。仅保存主动录入且有权使用的选段；站内导读并非作品全文。</p></div><button type="button" onClick={()=>setFocus(!focus)} aria-pressed={focus}>{focus?"退出沉浸阅读":"沉浸阅读"}</button></header>
 {!enabled?<p>登录并加载资料后使用私人研习记录。</p>:<><div className="reader-tools"><label>语种<select value={lang} onChange={e=>setLang(e.target.value)}><option value="">全部语种</option>{literatureLanguages.map(l=><option key={l.id} value={l.id}>{l.label}</option>)}</select></label><label>作品 / 作者<input value={query} maxLength={200} onChange={e=>setQuery(e.target.value)} placeholder="原文书名、作者或主题"/></label><label>打开作品<select aria-label="研习作品" value={workId} disabled={busy} onChange={e=>choose(e.target.value)}><option value="">请选择</option>{work&&!matches.some(w=>w.id===work.id)&&<option value={work.id}>{work.title}（当前）</option>}{matches.map(w=><option value={w.id} key={w.id}>{languageName(metadataFor(w).languageId)} · {w.title} · {w.author}</option>)}</select></label></div>
 {work&&<div className="reader-work"><h3>{work.title} · {work.author}</h3>{current?.original.trim()&&<div className="reader-tools"><button type="button" disabled={!revision||dirty||busy||note?.source===work.id+":"+current.id+":"+revision} onClick={()=>void createExcerptNote()}>将已保存原文选段记为笔记</button>{note?.source===work.id+":"+current.id+":"+revision&&<><a href={"/reading-notes#note/"+encodeURIComponent(note.id)}>打开选段笔记</a><a href={"/humanities?"+new URLSearchParams({note:note.id})}>分析选段</a><a href={trainingHref("private",note.id,note.updated_at)}>用于训练</a></>}</div>}{identityForMaterial(work.id)&&<a href={entityHref(identityForMaterial(work.id)!.id)}>查看作品、作者与关联出处</a>}{oralLinks.filter(t=>t.works.includes(work.id)).length>0&&<details><summary>围绕此作品练习口试</summary><p>当前阅读位置会在保存后保留；跳转不会自动携带私人选段或笔记。</p>{oralLinks.filter(t=>t.works.includes(work.id)).map(t=><p key={t.id}><a href={"/?readingPractice=ja&readingWork="+encodeURIComponent(work.id)+"&readingTask="+encodeURIComponent(t.id)+"#task/pku/"+t.id} onClick={e=>{if(dirty&&!window.confirm("研习记录尚未保存，跳转会放弃当前草稿。继续？"))e.preventDefault();}}>{t.title} →</a></p>)}</details>}<p dir="auto">{metadataFor(work).originalTitle} {metadataFor(work).originalAuthor}</p>{work.source&&<a href={work.source} rel="noreferrer" target="_blank">{work.sourceName||"核对版本来源"}</a>}{!busy&&<button type="button" onClick={()=>{if(!dirty||window.confirm("重新读取将放弃当前草稿，继续？"))begin(workId);}}>重新读取云端</button>}{loaded&&<><div className="reader-tools"><button type="button" disabled={busy||desk.passages.length>=40} onClick={()=>{const p=blankPassage(crypto.randomUUID());replace({...desk,passages:[...desk.passages,p],position:p.id});setEditing(true);}}>新增对照段落</button><label>阅读位置<select aria-label="阅读位置" value={desk.position} disabled={busy} onChange={e=>goToPassage(e.target.value)}><option value="">请选择段落</option>{desk.passages.map((p,i)=><option key={p.id} value={p.id}>第 {i+1} 段 · {(p.originalSource||p.translationSource||"未标注").slice(0,40)}</option>)}</select></label><label>阅读方式<select value={mode} onChange={e=>setMode(e.target.value)}><option value="parallel">原译对照</option><option value="original">仅原文</option><option value="translation">仅译文</option></select></label></div>
 {loaded&&desk.passages.length>0&&<nav className="reader-pagination" aria-label="段落翻页">
 <button type="button" disabled={busy||passageIndex<=0} onClick={()=>goToPassage(desk.passages[passageIndex-1].id)}>上一段</button>
 <span aria-live="polite">{passageIndex<0?"尚未选择段落":`第 ${passageIndex+1} / ${desk.passages.length} 段`}</span>
 <button type="button" disabled={busy||passageIndex>=desk.passages.length-1} onClick={()=>goToPassage(desk.passages[passageIndex+1].id)}>下一段</button>
 </nav>}
 {current&&<><div className="reader-content"><div className="reader-main">{pane(current)}<button type="button" aria-expanded={editing} onClick={()=>setEditing(!editing)}>{editing?"收起段落编辑":"编辑当前段落与版本"}</button>{editing&&<fieldset disabled={busy} className="reader-edit"><div className="reader-panes"><label>原文来源（版本 / 章节 / 页码）<input data-reader-field="originalSource" maxLength={300} value={current.originalSource} onChange={e=>change({originalSource:e.target.value})}/></label><label>译文来源（译者 / 版本 / 页码）<input data-reader-field="translationSource" maxLength={300} value={current.translationSource} onChange={e=>change({translationSource:e.target.value})}/></label><label>原文片段<textarea data-reader-field="original" maxLength={4000} rows={6} dir="auto" value={current.original} onChange={e=>change({original:e.target.value})}/></label><label>译文片段<textarea data-reader-field="translation" maxLength={4000} rows={6} dir="auto" value={current.translation} onChange={e=>change({translation:e.target.value})}/></label></div><button type="button" onClick={()=>{if(window.confirm("删除当前段落及批注？保存后才生效。")){const passages=desk.passages.filter(p=>p.id!==current.id);replace({...desk,passages,position:passages[0]?.id||""});}}}>删除当前段落</button></fieldset>}
 </div><aside className="reader-annotation" aria-label="段落批注"><label>段落批注<textarea data-reader-field="annotation" rows={4} maxLength={2000} disabled={busy} value={current.annotation} onChange={e=>change({annotation:e.target.value,anchor:current.anchor||passageAnchor(current)})}/></label>{annotationStale(current)&&<p role="alert">文本或版本已变化，此批注对应旧选段。核对后才可重新关联。</p>}<button type="button" disabled={busy||!current.annotation} onClick={()=>change({anchor:passageAnchor(current)})}>确认批注对应当前版本</button></aside></div>
 <details className="reader-edit"><summary>比较另一部作品（仅已保存的私人选段）</summary><div className="reader-tools"><select aria-label="比较作品" value={compareId} onChange={e=>{generation.current.compare++;setCompareBusy(false);setCompareId(e.target.value);setComparison(null);clearAI();}}><option value="">选择另一作品</option>{materials.filter(w=>w.id!==workId).map(w=><option key={w.id} value={w.id}>{w.title} · {w.author}</option>)}</select><button type="button" disabled={!compareId||compareBusy} onClick={()=>void compare()}>读取比较作品</button>{comparison&&<button type="button" onClick={()=>{setComparison(null);clearAI();}}>关闭比较</button>}</div>{comparison&&<><h4>{other?.title}</h4><select aria-label="比较段落" value={comparePos} onChange={e=>{setComparePos(e.target.value);clearAI();}}><option value="">选择段落</option>{comparison.desk.passages.map((p,i)=><option value={p.id} key={p.id}>第 {i+1} 段</option>)}</select>{otherPassage?pane(otherPassage):<p>尚无已保存段落。</p>}</>}</details>
 <details className="reader-edit"><summary>AI 选段分析</summary><p>只发送预览中的原译选段与来源；不包含私人批注，不自动保存或公开结果。</p><label>研究问题<textarea data-reader-field="question" rows={3} maxLength={1000} value={question} onChange={e=>{setQuestion(e.target.value);clearAI();}}/></label><button type="button" disabled={aiBusy||!question.trim()||!rights} onClick={()=>void prepareAI()}>预览发送内容</button>{preview&&<div className="reader-preview"><p>{preview.data.destination.host} / {preview.data.destination.model}</p><p>{preview.data.question}</p>{preview.data.sources.map(s=><pre key={s.key}>{s.text}</pre>)}<button type="button" disabled={aiBusy} onClick={()=>void analyze()}>确认发送并分析（可能计费）</button></div>}{result&&<div className="reader-preview"><h4>待核验的研究草稿</h4>{result.findings.map((f,i)=><article key={i}><p>{f.statement}</p>{f.evidence.map((v,j)=><blockquote key={j}>{v.source}：{v.quote}</blockquote>)}</article>)}<h4>局限</h4>{result.limitations.map((x,i)=><p key={i}>{x}</p>)}<h4>后续问题</h4>{result.questions.map((x,i)=><p key={i}>{x}</p>)}</div>}</details></>}
 <WorkspaceContext kind="work" id={work.id}/><label className="reader-consent"><input type="checkbox" checked={rights} disabled={busy} onChange={e=>{setRights(e.target.checked);clearAI();}}/>我确认有权录入、保存所选原文与译文；AI 分析另需确认发送。</label><div className="reader-tools"><button type="button" className="primary" disabled={busy||!dirty} onClick={()=>void save()}>保存研习记录与位置</button><button type="button" onClick={()=>download("文学研习_"+work.id+".json",JSON.stringify({workId:work.id,desk},null,2))}>导出私人研习备份</button><button type="button" disabled={!current} onClick={()=>{if(current)download("选段引用_"+work.id+".txt",citationText(work.title,current));}}>导出选段与批注</button><span>{dirty?"有未保存修改":"无未保存修改"}</span></div></>}</div>}</>}
 <p role="status">{busy?"正在读取或保存…":message}</p></section>;
}
