"use client";
import {researchRequest} from "@/lib/research-session";
import {useEffect,useMemo,useState} from "react";
import {passages,type Language} from "../../lib/humanities/statistics";
import {graphLink,sourceLink} from "./links";

type Choice={text_id:string;revision:number;metadata:string};
type Loaded={id:string;revision:number;digest:string;metadata:{title:string;author:string;source:string;language:Language};body:string};
type Align={sourcePassage:string;firstPassage:string|null;secondPassage?:string|null};
type Span={text:string;start:number;end:number};
type Report={id:string;kind:string;created_at:string;result:any};
type Props={
 id:string;revision:number;list:Choice[];record:Report|null;busy:boolean;
 act:(label:string,fn:()=>Promise<void>)=>void;
 onRecord:(record:Report|null)=>void|Promise<void>;
};
async function request(query="",payload?:object){
 const response=await researchRequest("/api/humanities"+query,payload?
  {method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)}:{cache:"no-store"});
 const data=await response.json<any>();
 if(!response.ok)throw Error(data.error||"请求失败。");
 return data;
}
function highlight(text:string,spans:Span[],className:string){
 const sorted=[...spans].sort((a,b)=>a.start-b.start),out:any[]=[];let at=0;
 for(const span of sorted){
  if(span.start<at||span.end>text.length)continue;
  out.push(text.slice(at,span.start),<mark className={className} key={span.start}>{text.slice(span.start,span.end)}</mark>);
  at=span.end;
 }
 out.push(text.slice(at));return out;
}
function exportMarkdown(result:any){
 const lines=["# "+result.workTitle,"","> 和知 AI · 数字人文比较报告","",
  "- 比较方式："+(result.mode==="cross-language"?"跨语言比较":"原文与双译本对照"),
  "- 生成时间："+result.createdAt];
 for(const d of result.documents){
  lines.push("","## "+d.title,"- 作者："+(d.author||"未填写"),"- 译者："+(d.translator||"未填写"),"- 来源："+d.source,
   "- 版本："+d.revision,"- 语言："+d.languageLabel,"- 有效词次："+d.totalWords,
   "- 段落数："+d.paragraphCount,"","关键词："+d.keywords.map((x:any)=>x.word).join("、"));
 }
 lines.push("","## 关键词频率");
 for(const d of result.documents){
  lines.push("","### "+d.title,"| 词语 | 次数 | 每千词 | 原文位置 |","|---|---:|---:|---|",
   ...d.topWords.map((w:any)=>"| "+w.word+" | "+w.count+" | "+w.perThousand+" | "+
    w.positions.map((p:any)=>p.passage+"@"+(p.start+1)).join("、")+" |"));
 }
 lines.push("","## 关键词对应");
 for(const m of result.keywordMappings){
  lines.push("- "+m.left+" ↔ "+m.right+(m.note?"："+m.note:""),
   "  - 左侧位置："+m.leftOccurrences.map((p:any)=>p.start+1).join("、"),
   "  - 右侧位置："+m.rightOccurrences.map((p:any)=>p.start+1).join("、"));
 }
 lines.push("","## 段落对照");
 for(const [i,row] of result.alignments.entries()){
  lines.push("","### 对照 "+(i+1)+" · "+row.source.id,"**原文：** "+row.source.text,
   row.first?"**对照文本一（"+row.first.id+"）：** "+row.first.text:"**对照文本一：** 未匹配",
   row.second?"**对照文本二（"+row.second.id+"）：** "+row.second.text:"");
  if(row.translationDiff)lines.push("**译本差异（删除 / 新增）：**",
   "- 删除："+(row.translationDiff.leftRemoved.map((s:any)=>s.text).join("")||"无"),
   "- 新增："+(row.translationDiff.rightAdded.map((s:any)=>s.text).join("")||"无"));
 }
 lines.push("","## 已确认的意象与主题");
 for(const group of result.findings??[]){
  lines.push("","### "+group.document.title);
  for(const item of group.items)lines.push("- "+(item.kind==="theme"?"主题":"意象")+"："+item.name+"——"+item.explanation,
   "  - 证据："+item.evidence.map((e:any)=>e.passage+"「"+e.quote+"」").join("；"));
 }
 lines.push("","## 我的比较笔记",result.note||"（未填写）","","## 方法与限制",
  ...Object.values(result.method).map((x:any)=>"- "+x),...result.limitations.map((x:string)=>"- "+x),"");
 return lines.join("\n");
}
export function ComparisonDesk({id,revision,list,record,busy,act,onRecord}:Props){
 const [mode,setMode]=useState<"cross-language"|"translation-versions">("cross-language");
 const [firstId,setFirstId]=useState(""),[secondId,setSecondId]=useState("");
 const [workTitle,setWorkTitle]=useState(""),[loaded,setLoaded]=useState<Loaded[]>([]);
 const [alignments,setAlignments]=useState<Align[]>([]);
 const [mappings,setMappings]=useState([{left:"",right:"",note:""}]),[note,setNote]=useState("");
 const [report,setReport]=useState<Report|null>(record?.kind==="comparison"?record:null);
 const choices=useMemo(()=>list.map(item=>{
  let metadata:any={};try{metadata=JSON.parse(item.metadata);}catch{}
  return {...item,title:metadata.title||item.text_id,language:metadata.language||"und"};
 }),[list]);
 useEffect(()=>{setReport(record?.kind==="comparison"?record:null);},[record]);
 async function load(){
  const selected=mode==="cross-language"?[id,firstId]:[id,firstId,secondId];
  const docs:Loaded[]=[];
  for(let index=0;index<selected.length;index++){
   const key=selected[index],choice=choices.find(c=>c.text_id===key);
   if(!choice)throw Error("请选择已经保存的文本。");
   const selectedRevision=index===0?revision:choice.revision;
   const data=await request("?"+new URLSearchParams({id:key,revision:String(selectedRevision)}));
   docs.push({...data.doc,id:key});
  }
  const source=passages(docs[0].body),first=passages(docs[1].body),second=docs[2]?passages(docs[2].body):[];
  const rows=source.slice(0,60).map((p,index)=>({
   sourcePassage:p.id,firstPassage:first[index]?.id??null,
   ...(docs[2]?{secondPassage:second[index]?.id??null}:{})
  }));
  if(!rows.length)throw Error("原文没有可用段落。");
  setLoaded(docs);setAlignments(rows);setReport(null);onRecord(null);
  setWorkTitle(workTitle||docs[0].metadata.title);
 }
 const updateAlignment=(index:number,key:"firstPassage"|"secondPassage",value:string)=>{
  setAlignments(rows=>rows.map((r,i)=>i===index?{...r,[key]:value||null}:r));
 };
 const addMapping=()=>{if(mappings.length<12)setMappings(rows=>[...rows,{left:"",right:"",note:""}]);};
 const removeMapping=(index:number)=>setMappings(rows=>rows.filter((_,i)=>i!==index));
 const exportReport=()=>{
  if(!report)return;
  const blob=new Blob([exportMarkdown(report.result)],{type:"text/markdown;charset=utf-8"});
  const url=URL.createObjectURL(blob),a=document.createElement("a");
  a.href=url;
  a.download=(report.result.workTitle||"humanities-comparison").replace(/[\\/:*?"<>|]/g,"-")+".md";
  a.click();URL.revokeObjectURL(url);
 };
 const save=async()=>{
  if(!loaded.length)throw Error("请先读取比较文本。");
  if(mappings.some(m=>(m.left.trim()&&!m.right.trim())||(!m.left.trim()&&m.right.trim()))){
   throw Error("关键词对应需要同时填写两侧词语，或将两侧都留空。");
  }
  const data=await request("",{
   action:"comparisonSave",id,revision,mode,workTitle,
   documents:loaded.map(d=>({id:d.id,revision:d.revision})),
   alignments,keywordMappings:mappings.filter(m=>m.left.trim()&&m.right.trim()),note
  });
  const saved=await request("?run="+encodeURIComponent(data.run));
  setReport(saved);await onRecord(saved);
 }
 const current=report?.result;
 const firstPassages=loaded[1]?passages(loaded[1].body):[];
 const secondPassages=loaded[2]?passages(loaded[2].body):[];
 const sourcePassages=loaded[0]?passages(loaded[0].body):[];
 return <section className="dh-compare">
  <h2>跨语言比较与译本对照</h2>
  <p>选择已保存的文本。系统计算各文本的词频、保留段落编号，并把需要判断的词语对应关系交给你确认。</p>
  <fieldset disabled={busy}>
   <legend>建立比较</legend>
   <label>比较方式<select value={mode} onChange={e=>{
    setMode(e.target.value as any);setFirstId("");setSecondId("");setLoaded([]);
    setAlignments([]);setReport(null);onRecord(null);
   }}>
    <option value="cross-language">两种语言的文本比较</option>
    <option value="translation-versions">原文 + 两个同语种译本</option>
   </select></label>
   <label>作品或比较主题<input value={workTitle} onChange={e=>setWorkTitle(e.target.value)}
    placeholder="例如：月光意象在不同译本中的表达"/></label>
   <p>当前原文：{choices.find(c=>c.text_id===id)?.title||"未命名"} ·
    {choices.find(c=>c.text_id===id)?.language||"语言待确认"} · v{revision}</p>
   <label>{mode==="cross-language"?"另一种语言的文本":"第一份译本"}
    <select value={firstId} onChange={e=>{setFirstId(e.target.value);setLoaded([]);setAlignments([]);setReport(null);}}>
     <option value="">请选择</option>
     {choices.filter(c=>c.text_id!==id).map(c=><option key={c.text_id} value={c.text_id}>
      {c.title} · {c.language} · v{c.revision}</option>)}
    </select>
   </label>
   {mode==="translation-versions"&&<label>第二份译本
    <select value={secondId} onChange={e=>{setSecondId(e.target.value);setLoaded([]);setAlignments([]);setReport(null);}}>
     <option value="">请选择</option>
     {choices.filter(c=>c.text_id!==id&&c.text_id!==firstId).map(c=><option key={c.text_id} value={c.text_id}>
      {c.title} · {c.language} · v{c.revision}</option>)}
    </select>
   </label>}
   <button disabled={!firstId||(mode==="translation-versions"&&!secondId)}
    onClick={()=>act("读取比较文本",load)}>读取文本并生成段落对应</button>
  </fieldset>
  {loaded.length>0&&<fieldset disabled={busy}>
   <legend>检查段落对应（最多 60 组）</legend>
   <p>系统按段落顺序给出初始建议。请核对后调整；留空表示该段没有对应内容。</p>
   {alignments.map((row,index)=><article className="dh-compare-row" key={row.sourcePassage}>
    <h3>原文 {row.sourcePassage}</h3>
    <p>{sourcePassages.find(p=>p.id===row.sourcePassage)?.text}</p>
    <label>{mode==="cross-language"?"对照段落":"译本一段落"}
     <select value={row.firstPassage??""} onChange={e=>updateAlignment(index,"firstPassage",e.target.value)}>
      <option value="">不对应</option>{firstPassages.map(p=><option key={p.id} value={p.id}>{p.id} · {p.text.slice(0,48)}</option>)}
     </select>
    </label>
    {loaded[2]&&<label>译本二段落
     <select value={row.secondPassage??""} onChange={e=>updateAlignment(index,"secondPassage",e.target.value)}>
      <option value="">不对应</option>{secondPassages.map(p=><option key={p.id} value={p.id}>{p.id} · {p.text.slice(0,48)}</option>)}
     </select>
    </label>}
   </article>)}
   <h3>关键词对应（可选）</h3>
   <p>填写的词语必须真实出现在相应文本中。它们是你的比较判断，不是系统自动认定的同义词。</p>
   {mappings.map((m,index)=><div className="dh-compare-map" key={index}>
    <label>{mode==="cross-language"?"原文词语":"译本一用词"}
     <input value={m.left} onChange={e=>setMappings(rows=>rows.map((r,i)=>i===index?{...r,left:e.target.value}:r))}/>
    </label>
    <label>{mode==="cross-language"?"另一语言表达":"译本二用词"}
     <input value={m.right} onChange={e=>setMappings(rows=>rows.map((r,i)=>i===index?{...r,right:e.target.value}:r))}/>
    </label>
    <label>我的说明<input value={m.note} onChange={e=>setMappings(rows=>rows.map((r,i)=>i===index?{...r,note:e.target.value}:r))}/></label>
    {mappings.length>1&&<button onClick={()=>removeMapping(index)}>移除</button>}
   </div>)}
   <button onClick={addMapping} disabled={mappings.length>=12}>增加一组对应词</button>
   <label>我的比较笔记<textarea rows={3} value={note} onChange={e=>setNote(e.target.value)}/></label>
   <button onClick={()=>act("生成比较报告",save)}>保存并生成报告</button>
  </fieldset>}
  {current&&<section>
   <h2>{current.workTitle} · 比较报告</h2>
   {report&&<p><a href={graphLink("dh_analysis",report.id)}>在私人图谱中查看并关联研究项目</a></p>}
   <p>生成时间：{current.createdAt} · 算法：{current.algorithm}</p>
   <h3>文本与词频</h3>
   {current.documents.map((d:any)=><article key={d.id+":"+d.revision}>
    <h4>{d.title} · {d.languageLabel} · v{d.revision}</h4>
    <p>{d.author&&"作者："+d.author+" · "}{d.translator&&"译者："+d.translator+" · "}{d.source} · {d.totalWords} 个有效词次 · {d.paragraphCount} 段</p>
    <p>关键词：{d.keywords.map((w:any)=>w.word).join("、")||"暂无"}</p>
    <ol>{d.topWords.slice(0,10).map((w:any)=><li key={w.word}>
     {w.word}：{w.count} 次（每千词 {w.perThousand}）
     {w.positions.map((p:any)=><small key={p.start}> · <a href={sourceLink(d.id,d.revision,p.passage)}>{p.passage}@{p.start+1}</a></small>)}
    </li>)}</ol>
   </article>)}
   <h3>关键词对应</h3>
   {current.keywordMappings.length?current.keywordMappings.map((m:any,index:number)=><p key={index}>
    <strong>{m.left} ↔ {m.right}</strong> · {m.note||"个人对应"} {report&&<a href={graphLink("dh_mapping",report.id,String(index))}>图谱对应节点</a>}
    <small>（原文位置 {m.leftOccurrences.map((p:any)=>p.start+1).join("、")}；
     对照位置 {m.rightOccurrences.map((p:any)=>p.start+1).join("、")}）</small>
   </p>):<p>尚未添加对应词。</p>}
   <h3>段落与译文差异</h3>
   {current.alignments.map((row:any,index:number)=><article className="dh-compare-row" key={index}>
    <h4>对照 {index+1} · {row.source.id}</h4>
    <p><strong>原文：</strong>{row.source.text} <a href={sourceLink(current.documents[0].id,current.documents[0].revision,row.source.id)}>查看原段</a></p>
    {row.first&&<p><strong>{current.documents[1].title}：</strong>{row.first.text} <a href={sourceLink(current.documents[1].id,current.documents[1].revision,row.first.id)}>查看原段</a></p>}
    {row.second&&<p><strong>{current.documents[2]?.title}：</strong>{row.second.text} <a href={sourceLink(current.documents[2].id,current.documents[2].revision,row.second.id)}>查看原段</a></p>}
    {row.translationDiff&&<div>
     <p><strong>译本一删除或改写：</strong>{highlight(row.first.text,row.translationDiff.leftRemoved,"dh-removed")}</p>
     <p><strong>译本二新增或改写：</strong>{highlight(row.second.text,row.translationDiff.rightAdded,"dh-added")}</p>
     {row.translationDiff.truncated&&<small>段落较长，差异算法仅处理前 180 个切分单元。</small>}
    </div>}
   </article>)}
   <h3>已确认的意象与主题</h3>
   {current.findings?.length?current.findings.map((group:any)=><article key={group.analysisId}>
    <h4>{group.document.title}</h4>
    {group.items.map((item:any,index:number)=><p key={index}>
     <strong>{item.kind==="theme"?"主题":"意象"} · {item.name}</strong>：{item.explanation}
     <small>{item.evidence.map((e:any)=>e.passage+"「"+e.quote+"」").join("；")}</small>
    </p>)}
   </article>):<p>尚无已确认的意象或主题。可先在当前文本的「意象与主题」中保存个人分析，再重新生成报告。</p>}
   <h3>我的比较笔记</h3><p>{current.note||"未填写"}</p>
   <details><summary>计算方法与使用限制</summary>
    <ul>{Object.values(current.method).map((x:any,index:number)=><li key={index}>{x}</li>)}
     {current.limitations.map((x:string,index:number)=><li key={"l"+index}>{x}</li>)}
    </ul>
   </details>
   <button disabled={busy} onClick={exportReport}>导出 Markdown 报告</button>
  </section>}
 </section>;
}
