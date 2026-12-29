"use client";
import { WorkspaceLink } from "../../components/workspace-links";
import {researchRequest} from "@/lib/research-session";
import {useState,useEffect,useRef} from "react";
import type {BankItem} from "../../lib/question-bank-contracts";
import {trainingHref} from "./atlas/integration-links";
import type {GroundSource} from "../../lib/grounded-question-contract";
type Hit={kind:GroundSource["kind"]|"reference";id:string;version:string;title:string;excerpt:string;language:string|null;notice?:string};
type Status={ready:boolean;subjects:{id:string;types:{id:string;label:string;counts:number[]}[]}[];message:string};
type Preview={fingerprint:string;sources:(GroundSource & {notice?:string})[];destination:{host:string;model:string}};
async function api<T>(url:string,body?:unknown):Promise<T>{const r=await researchRequest(url,{cache:"no-store",...(body?{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)}:{})});const data:unknown=await r.json();if(!r.ok){const error=data&&typeof data==="object"&&"error" in data?data.error:undefined;throw Error(typeof error==="string"&&error?error:"请求失败。");}return data as T;}
const key=(h:Hit)=>h.kind+":"+h.id;
function linkedTraining(){
 if(typeof window==="undefined"||location.hash!=="#training-source")return null;
 const q=new URLSearchParams(location.search);
 const kind=q.get("trainKind"),id=q.get("trainId"),version=q.get("trainVersion");
 return kind&&id&&version?new URLSearchParams({trainKind:kind,trainId:id,trainVersion:version}).toString():null;
}
export function GroundedQuestions({initialTopic,topicId}:{initialTopic:string;topicId?:string}){
 const [linked]=useState(linkedTraining);
 const [scope,setScope]=useState<"private"|"public">(linked?"private":"public"),[inTopic,setInTopic]=useState(!!topicId),[query,setQuery]=useState(initialTopic),[hits,setHits]=useState<Hit[]>([]),[selected,setSelected]=useState<string[]>([]);
 const [status,setStatus]=useState<Status|null>(null),[subject,setSubject]=useState("语文"),[type,setType]=useState("cn-subjective"),[count,setCount]=useState(1),[difficulty,setDifficulty]=useState("进阶"),[topic,setTopic]=useState(initialTopic.slice(0,60));
 const [preview,setPreview]=useState<Preview|null>(null),[confirm,setConfirm]=useState(false),[items,setItems]=useState<BankItem[]>([]),[busy,setBusy]=useState(!!linked),[error,setError]=useState(""),[notice,setNotice]=useState("");
 const lock=useRef(false),alive=useRef(true);
 useEffect(()=>{alive.current=true;api<Status>("/api/ai-questions").then(v=>{if(alive.current)setStatus(v);}).catch(e=>{if(alive.current)setError(e.message);});return()=>{alive.current=false;};},[]);
 useEffect(()=>{
   if(!linked)return;
   let active=true;
   api<Hit>("/api/humanities?"+linked).then(hit=>{
     if(active){setHits([hit]);setSelected([key(hit)]);setTopic(hit.title.slice(0,60));setNotice("已选用明确版本，请预览材料后确认。");}
   }).catch(e=>{if(active)setError(e.message);}).finally(()=>{if(active)setBusy(false);});
   return ()=>{active=false;};
 },[linked]);
 const types=status?.subjects.find(s=>s.id===subject)?.types||[];
 const counts=types.find(t=>t.id===type)?.counts||[];
 function reset(){setPreview(null);setConfirm(false);setItems([]);setNotice("");}
 function resetSearch(){setHits([]);setSelected([]);reset();}
 async function run(fn:()=>Promise<void>){if(lock.current)return;lock.current=true;setBusy(true);setError("");try{await fn();}catch(e){if(alive.current)setError(e instanceof Error?e.message:"操作失败。");}finally{lock.current=false;if(alive.current)setBusy(false);}}
 function payload(){return {subject,type,count,difficulty,topic,ground:{scope,sources:hits.filter(h=>selected.includes(key(h))).map(({kind,id,version})=>({kind,id,version}))}};}
 async function search(){resetSearch();await run(async()=>{const data=await api<{hits:Hit[]}>("/api/literature/research-ai",{action:"search",scope,terms:query.split(/[,，、\n]+/).map(s=>s.trim()).filter(Boolean).slice(0,8),...(scope==="public"&&inTopic&&topicId?{topicId}:{})});if(alive.current){setHits(data.hits.filter(h=>h.kind!=="reference"));setNotice("检索完成，请选择有正文的材料。");}});}
 async function makePreview(){reset();await run(async()=>{const p=await api<Preview>("/api/ai-questions",{...payload(),requestId:crypto.randomUUID(),action:"preview"});if(alive.current)setPreview(p);});}
 async function generate(){if(!preview||!confirm)return;await run(async()=>{setItems([]);const result=await api<{items:BankItem[]}>("/api/ai-questions",{...payload(),requestId:crypto.randomUUID(),fingerprint:preview.fingerprint,confirm:true});if(alive.current){setItems(result.items);setConfirm(false);setNotice("已生成待审核题目，请核对后保存。");}});}
 async function save(){await run(async()=>{await api("/api/question-bank",{items});if(alive.current)setNotice("已保存到个人题库，可在组卷工作台使用。");});}
 return <section className="community-panel" aria-label="资料驱动出题"><h3>资料驱动 AI 出题</h3><p>可从私人笔记、已保存的原文版本、归档报告或有权阅读的社区笔记带入 1–4 份材料；书目及检索入口不是原文。选择跨语言材料时，请分别核对作者、译本和资料口径。</p><fieldset className="research-assistant-fields" disabled={busy}><div className="community-controls"><label>资料范围<select value={scope} onChange={e=>{setScope(e.target.value==="private"?"private":"public");resetSearch();}}><option value="public">社区公开笔记</option><option value="private">我的私人资料</option></select></label>{scope==="public"&&topicId&&<label className="community-consent"><input type="checkbox" checked={inTopic} onChange={e=>{setInTopic(e.target.checked);resetSearch();}}/>仅当前议题</label>}<label>关键词（逗号分隔）<input value={query} maxLength={300} onChange={e=>{setQuery(e.target.value);resetSearch();}}/></label><button type="button" className="text-button" disabled={!query.trim()} onClick={()=>void search()}>检索材料</button></div>
 <div className="research-catalog-grid">{hits.map(h=><label className="community-panel" key={key(h)}><span className="community-consent"><input type="checkbox" checked={selected.includes(key(h))} disabled={!selected.includes(key(h))&&selected.length>=4} onChange={e=>{setSelected(old=>e.target.checked?[...old,key(h)]:old.filter(x=>x!==key(h)));reset();}}/>{h.title}</span><small>{h.language||"语种未标注"} · {h.version}</small>{h.notice&&<p role="note">{h.notice}</p>}<p className="community-excerpt">{h.excerpt}</p></label>)}</div>
 <p className="muted">已选 {selected.length}/4 份。不同权限范围不能在一次请求中混用；只显示可访问正文笔记。</p>
 <div className="community-controls"><label>科目<select value={subject} onChange={e=>{const s=e.target.value,t=status?.subjects.find(x=>x.id===s)?.types[0];setSubject(s);setType(t?.id||"");setCount(t?.counts[0]||1);reset();}}>{(status?.subjects||[]).filter(s=>s.id!=="日本国别").map(s=><option key={s.id}>{s.id}</option>)}</select></label><label>题型<select value={type} onChange={e=>{const t=types.find(x=>x.id===e.target.value);setType(e.target.value);setCount(t?.counts[0]||1);reset();}}>{types.map(t=><option value={t.id} key={t.id}>{t.label}</option>)}</select></label><label>题量<select value={count} onChange={e=>{setCount(Number(e.target.value));reset();}}>{counts.map(n=><option key={n}>{n}</option>)}</select></label><label>难度<select value={difficulty} onChange={e=>{setDifficulty(e.target.value);reset();}}>{["基础","进阶","挑战"].map(x=><option key={x}>{x}</option>)}</select></label><label>出题主题<input value={topic} maxLength={60} onChange={e=>{setTopic(e.target.value);reset();}}/></label></div>
 <button className="primary" type="button" disabled={!status?.ready||!selected.length||!topic.trim()||!counts.includes(count)} onClick={()=>void makePreview()}>预览实际发送材料</button>{status&&!status.ready&&<p role="status">{status.message}</p>}
 {preview&&<div className="community-preview"><h4>发送前确认</h4><p>模型：{preview.destination.model} · {preview.destination.host}。以下标题、语种、版本及正文片段将发送至已配置模型；不发送账户标识或未选资料。生成结果及短引文将保存在你的生成记录中。</p>{preview.sources.map(s=><details key={s.key} open><summary>{s.key} · {s.title} · {s.version}{s.truncated?"（已截断）":""}</summary>{s.notice&&<p role="note">{s.notice}</p>}{s.paragraphs.map(p=><p className="community-body" key={p.number}>第 {p.number} 段：{p.text}</p>)}</details>)}<label className="community-consent"><input type="checkbox" checked={confirm} onChange={e=>setConfirm(e.target.checked)}/>我确认有权使用所选材料，并同意发送上述内容生成题目。</label><button className="primary" type="button" disabled={!confirm} onClick={()=>void generate()}>确认并生成（计入 AI 出题额度）</button></div>}
 {items.length>0&&<div className="community-panel"><h4>生成结果 · 待人工审核</h4>{items.map(item=><article className="community-panel" key={item.id}><h4>{item.title}</h4>{item.text&&<p className="community-body">{item.text}</p>}{item.questions.map(q=><div key={q.id}><strong>{q.stem}</strong>{q.options.map((o,i)=><p key={i}>{"ABCDEFG"[i]}. {o}</p>)}<p>答案：{q.answer||q.accepted?.join(" / ")||q.reference}</p><p className="community-body">{q.analysis}</p>{q.reference&&<p className="community-body">{q.reference}</p>}{q.evidence?.map((e,i)=><p className="research-quote" key={i}>{e.title} · {e.version} · 第 {e.paragraph} 段：{e.quote}{e.kind==="text"&&<a href={"/humanities?"+new URLSearchParams({id:e.id,revision:e.version,passage:"p"+e.paragraph})}> 回到原文</a>}{e.kind==="report"&&<a href={trainingHref("report",e.id,e.version)}> 核对报告来源</a>}</p>)}</div>)}</article>)}<button type="button" className="primary" onClick={()=>void save()}>保存到我的题库</button><WorkspaceLink to="studio">前往组卷工作台</WorkspaceLink></div>}
 </fieldset>{busy&&<p role="status">正在处理请求…</p>}{error&&<p role="alert" className="form-error">{error}</p>}{notice&&<p role="status">{notice}</p>}<p className="muted">引文匹配仅证明该片段存在于所选笔记版本，不证明原文出处、事实或题目答案已由人工审核。保存的是私人题目快照，不会自动发布至研究社区。</p></section>;
}
