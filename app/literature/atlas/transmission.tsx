"use client";
import {researchRequest} from "@/lib/research-session";
import {useEffect,useState} from "react";
import type {Entity,Relation,Source} from "./network";
import {ProjectLink} from "./project-link";
import {PathReview,RelationEvidence} from "./relation-view";

type Edge = Relation & {left:Entity;right:Entity;citation:Source};
type Snapshot = {
 catalog:{id:string;title:string}[];
 route:{id:string;title:string;description:string;steps:(Edge & {method:string;where:string;language:string;when:string})[]};
 options:Entity[];
 selected:{entity:Entity;background:string;form:string;themes:string[];citation:Source}[];
 commonThemes:string[];
 documentedLinks:Edge[];
};

const entityHref=(entity:Entity)=>"/literature?"+new URLSearchParams({entity:entity.id})+"#relations";
function Citation({source}:{source:Source}){
 return <a href={source.url} target="_blank" rel="noreferrer">{source.editor} · {source.title} · {source.year} · {source.locator}</a>;
}
function currentRoute(){
 if(typeof window==="undefined"||location.hash!=="#transmission")return "tang-heian";
 return new URLSearchParams(location.search).get("route")||"tang-heian";
}
export function Transmission(){
 const [id,setId]=useState(currentRoute);
 useEffect(()=>{
   const sync=()=>{if(location.hash==="#transmission")setId(currentRoute());};
   window.addEventListener("popstate",sync);
   return ()=>window.removeEventListener("popstate",sync);
 },[]);
 function move(next:string){
   history.pushState(null,"","/literature?"+new URLSearchParams({route:next})+"#transmission");
   setId(next);
 }
 const [selected,setSelected]=useState(["work:everlasting-sorrow","work:genji"]);
 const params=new URLSearchParams({transmission:id});
 selected.filter(Boolean).forEach(key=>params.append("compare",key));
 const query=params.toString();
 const [response,accept]=useState<{query:string;data?:Snapshot;error?:string}>();
 // Keep the selector options available, but show evidence only for the requested route.
 const data=response?.data;
 const loading=response?.query!==query;
 const error=response?.query===query?response.error:"";
 useEffect(()=>{
   const ctrl=new AbortController();
   researchRequest("/api/literature/domain?"+query,{signal:ctrl.signal}).then(async response=>{
     if(!response.ok)throw Error("读取传播资料失败。");
     const payload=await response.json<Snapshot>();
     if(!ctrl.signal.aborted)accept({query,data:payload});
   }).catch(e=>{
     if(!ctrl.signal.aborted)accept(previous=>({query,error:e.message,data:previous?.data}));
   });
   return ()=>ctrl.abort();
 },[query]);
 return <section className="atlas-detail-panel domain-transmission" aria-busy={loading}>
   <h2>思想传播与跨文化比较</h2>
   <p role="status">{error||(loading?"读取资料…":"")}</p>
   {error&&<a href="/literature#transmission">返回默认路径</a>}
   {data&&<>
    <label>传播路径<select value={id} onChange={e=>move(e.target.value)}>{data.catalog.map(r=><option key={r.id} value={r.id}>{r.title}</option>)}</select></label>
    {!loading&&!error&&<section aria-label="传播路径">
      <h3>{data.route.title}</h3>
      <p>{data.route.description}</p>
      <ol>{data.route.steps.map(step=><li key={step.from+step.to}>
        <article>
          <h4><a href={entityHref(step.left)}>{step.left.name}</a> → <a href={entityHref(step.right)}>{step.right.name}</a></h4>
          <p>{step.when} · {step.where} · {step.language}</p>
          <details><summary>{step.method} · {step.status}</summary><RelationEvidence edge={step}/></details>
        </article>
      </li>)}</ol>
      <PathReview start={data.route.steps[0].from} end={data.route.steps[data.route.steps.length-1].to} edges={data.route.steps}/>
      <ProjectLink key={data.route.id} entity={{id:data.route.id,name:data.route.title}} records={data.route.steps}/>
    </section>}
    <section aria-label="跨文化对照">
      <h3>对照阅读</h3>
      <div className="domain-columns">{[0,1,2].map(i=><label key={i}>对照对象 {i+1}<select value={selected[i]??""} onChange={e=>setSelected(Array.from({length:3},(_,k)=>k===i?e.target.value:selected[k]??""))}>
        <option value="">请选择</option>{data.options.filter(o=>o.id===selected[i]||!selected.includes(o.id)).map(o=><option key={o.id} value={o.id}>{o.kind} · {o.name}</option>)}
      </select></label>)}</div>
      {!loading&&!error&&data.selected.length>=2&&<>
        <div className="domain-columns">{data.selected.map(item=><article key={item.entity.id}><h4><a href={entityHref(item.entity)}>{item.entity.name}</a></h4>
         <p>{item.background}</p><p>{item.form}</p><Citation source={item.citation}/></article>)}</div>
        <h4>可比较的主题</h4><p>{data.commonThemes.join("、")||"目前未编目共同主题。"}</p>
        <h4>具备文献依据的联系</h4>{data.documentedLinks.length?data.documentedLinks.map(e=><article key={e.from+e.to+e.type}><p>{e.left.name} → {e.right.name} · {e.type} · {e.status}</p><RelationEvidence edge={e}/></article>):<p>当前目录没有收录所选作品之间的直接联系。</p>}
      </>}
    </section>
   </>}
 </section>;
}
