"use client";
import {useState} from "react";
import {categories,type Finding} from "../../lib/humanities/interpretation";
import {passages} from "../../lib/humanities/statistics";
import {graphLink} from "./links";
export type LiteratureRun={id:string;kind:string;result:{items:Finding[];model?:string;sourceRun?:string}};
type Preview={destination:{host:string;model:string};nonce:string;fingerprint:string};
type Submit={
  (action:"literaryPreview"):Promise<Preview>;
  (action:"literaryAI"|"literaryReview",extra:object):Promise<{run:string}>;
};
type Props={body:string;record:LiteratureRun|null;busy:boolean;submit:Submit;show:(key:string)=>Promise<void>;act:(label:string,fn:()=>Promise<void>)=>void};
export function Literary({body,record,busy,submit,show,act}:Props){
  const [items,setItems]=useState<Finding[]>(record?.result.items??[]),[preview,setPreview]=useState<Preview|null>(null),[focus,setFocus]=useState<{id:string;quote:string}|null>(null);
  const ps=passages(body),p=ps.find(p=>p.id===focus?.id);
  function update(id:string,delta:Partial<Finding>){setItems(items.map(i=>i.id===id?{...i,...delta,status:delta.status??"candidate"}:i));}
  function add(kind:Finding["kind"]){
    setItems([...items,{id:crypto.randomUUID(),kind,name:"",explanation:"",category:"",keywords:[],evidence:[{passage:ps[0].id,quote:"",chapter:"",start:0,end:0}],links:[],note:"",status:"candidate"}]);
  }
  const sections=new Map<string,Set<string>>();
  for(const item of items)for(const e of item.evidence){const source=ps.find(p=>p.id===e.passage);if(source){const set=sections.get(source.chapter)??new Set();set.add(item.name);sections.set(source.chapter,set);}}
  return <section><h2>意象与主题</h2><p>可以自己提出解读，也可以将当前版本全文交给 AI 建议。每条解读至少保留一处逐字引文。</p><fieldset disabled={busy}><legend>阅读分析</legend>
    <button onClick={()=>act("预览发送范围",async()=>setPreview(await submit("literaryPreview")))}>预览 AI 分析</button>
    {preview&&<div><p>将当前全文（{body.length} 字符）发送至 {preview.destination.host} · {preview.destination.model}。此次调用计入现有模型用量。</p><button onClick={()=>act("获取 AI 候选",async()=>{const r=await submit("literaryAI",{...preview,confirm:true});await show(r.run);})}>确认发送全文</button></div>}
    <button onClick={()=>add("imagery")}>添加意象</button><button onClick={()=>add("theme")}>添加主题</button>
    <datalist id="image-categories">{categories.map(c=><option key={c}>{c}</option>)}</datalist>
    <p>{record?.kind==="literary-ai"?"AI 候选 · "+record.result.model:record?"个人修订版":"个人草稿"}</p>
    {items.map((item,index)=><article key={item.id}><h3>{item.kind==="theme"?"主题":"意象"} · {item.name||"新条目"}</h3>
    {record?.kind==="literary-review"&&record.result.items.some(x=>x.id===item.id&&x.status==="confirmed")&&<p><a href={graphLink("dh_finding",record.id,item.id)}>在图谱中查看已保存的解读</a></p>}
    <label>名称<input value={item.name} onChange={e=>update(item.id,{name:e.target.value})}/></label>
    {item.kind==="imagery"&&<label>分类（可新建）<input list="image-categories" value={item.category} onChange={e=>update(item.id,{category:e.target.value})}/></label>}
    <label>解读<textarea value={item.explanation} onChange={e=>update(item.id,{explanation:e.target.value})}/></label>
    <label>相关关键词<input value={item.keywords.join("、")} onChange={e=>update(item.id,{keywords:e.target.value.split("、")})}/></label>
    {item.evidence.map((ev,n)=>{
      function edit(delta:Partial<typeof ev>){update(item.id,{evidence:item.evidence.map((v,k)=>k===n?{...v,...delta}:v)});}
      return <div key={n}><label>证据段落<select value={ev.passage} onChange={e=>edit({passage:e.target.value,quote:""})}>{ps.map(p=><option key={p.id} value={p.id}>{p.chapter} · {p.id} · {p.text.slice(0,35)}</option>)}</select></label>
      <label>逐字引文<textarea value={ev.quote} onChange={e=>edit({quote:e.target.value})}/></label>
      <button onClick={()=>{setFocus({id:ev.passage,quote:ev.quote});requestAnimationFrame(()=>document.getElementById("dh-evidence")?.scrollIntoView({block:"center"}));}}>核对原文</button>
      <button onClick={()=>update(item.id,{evidence:item.evidence.filter((_,k)=>n!==k)})}>移除此证据</button></div>;})}
    <button onClick={()=>update(item.id,{evidence:[...item.evidence,{passage:ps[0].id,quote:"",start:0,end:0,chapter:""}]})}>补充证据</button>
    <label>我的观点<textarea value={item.note} onChange={e=>update(item.id,{note:e.target.value})}/></label>
    <label><input type="checkbox" checked={item.status==="confirmed"} onChange={e=>update(item.id,{status:e.target.checked?"confirmed":"candidate"})}/>我认可这项解读</label>
    <button onClick={()=>setItems(items.filter((_,k)=>k!==index).map(i=>({...i,links:i.links.filter(l=>l.target!==item.id)})))}>删除条目</button></article>)}
    <button onClick={()=>act("保存个人分析",async()=>{const r=await submit("literaryReview",{items,parent:record?.id});await show(r.run);})}>保存个人分析版本</button></fieldset>
    {p&&focus&&<aside id="dh-evidence"><h3>{p.chapter} · {p.id}</h3>{p.text.includes(focus.quote)&&focus.quote?<p>{p.text.slice(0,p.text.indexOf(focus.quote))}<mark>{focus.quote}</mark>{p.text.slice(p.text.indexOf(focus.quote)+focus.quote.length)}</p>:<p>{p.text}</p>}</aside>}
    {items.length>0&&<details open><summary>章节分布与关系</summary>{Array.from(sections,([section,names])=><p key={section}>{section} · {Array.from(names).join("、")}</p>)}
    {items.flatMap((a,i)=>items.slice(i+1).flatMap(b=>{const ids=[...new Set(a.evidence.filter(e=>b.evidence.some(f=>f.passage===e.passage)).map(e=>e.passage))];return ids.length?[<p key={a.id+b.id}>引文同段：{a.name}、{b.name}（{ids.join("、")}）</p>]:[];}))}
    {items.flatMap(a=>a.links.map((l,i)=><p key={a.id+i}>解读建议：{a.name} → {items.find(b=>b.id===l.target)?.name} · {l.reason}</p>))}</details>}
  </section>;
}
