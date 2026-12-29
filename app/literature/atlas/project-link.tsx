"use client";
import {researchRequest} from "@/lib/research-session";
import {useRef,useState} from "react";
import {domainEntity} from "./network";
import {graphLink} from "../../humanities/links";
export function ProjectLink({entity,records,source}:{entity:{id:string;name:string};source?:{kind:"analysis"|"text";id:string;revision?:number;passage?:string};records:{evidence:string;citation:{url:string;title:string;locator?:string}}[]}){
 const pending=useRef(new Map<string,string>())
 const [created,setCreated]=useState("");
 const [projects,setProjects]=useState<{id:string;title:string;revision:number}[]>([]),[notice,setNotice]=useState(""),[busy,setBusy]=useState(false),[note,setNote]=useState("");
 async function task(fn:()=>Promise<void>){setBusy(true);try{await fn();}catch(e){setNotice((e as Error).message);}finally{setBusy(false);}}
 async function api(path:string,method="GET",payload?:unknown){
 const key=path==="/api/research-projects"&&method==="POST"&&payload?JSON.stringify(payload):""
 if(key){
   if(!pending.current.has(key))pending.current.set(key,crypto.randomUUID())
   payload={...(payload as object),requestId:pending.current.get(key)}
 }
 const r=await researchRequest(path,{method,cache:"no-store",headers:payload?{"Content-Type":"application/json"}:undefined,body:payload?JSON.stringify(payload):undefined});const d=await r.json<any>();if(!r.ok)throw Error(d.error||"读取失败");if(key)pending.current.delete(key);return d;}
 return <fieldset disabled={busy}><legend>私人研究项目</legend><button onClick={()=>task(async()=>{const d=await api("/api/research-projects");setProjects(d.projects.filter((p:any)=>p.status==="active"&&p.role==="owner"));setNotice(d.projects.length?"请选择项目":"暂无项目");})}>选择我的项目</button>{projects.map(p=><button key={p.id} onClick={()=>task(async()=>{if(source){await api("/api/research-projects","POST",{action:"bench-attach-source",id:p.id,revision:p.revision,source});setProjects([]);setNotice("已关联资料。");return;}if(domainEntity(entity.id)){await api("/api/research-projects","POST",{action:"bench-attach-entity",id:p.id,revision:p.revision,entity:entity.id});setProjects([]);setNotice("已关联。");return;}let n=note;if(!n){n="note_"+crypto.randomUUID();await api("/api/literature/entries","PUT",{id:n,title:entity.name,content:[entity.id,...records.map(r=>r.evidence+" · "+r.citation.title+" · "+(r.citation.locator??"")+" "+r.citation.url)].join("\n"),status:"在读"});setNote(n);}await api("/api/research-projects","POST",{action:"link",id:p.id,revision:p.revision,noteId:n});setProjects([]);setNotice("已将所示关系及来源保存到项目。");})}>{p.title}</button>)}{source&&(created?<p><a href={"/?openProject="+encodeURIComponent(created)+"#projects"}>打开新研究项目</a></p>:<details>
 <summary>用这份资料新建研究项目</summary>
 <label>项目名称<input defaultValue={entity.name.slice(0,120)} maxLength={120}/></label>
 <label>研究问题<textarea placeholder="例如：这个意象在不同段落中如何变化？" maxLength={1000}/></label>
 <button type="button" onClick={e=>{
  const section=e.currentTarget.closest("details")!;
  const title=section.querySelector("input")!.value.trim(),question=section.querySelector("textarea")!.value.trim();
  if(!title||!question){setNotice("请填写项目名称和研究问题。");return;}
  void task(async()=>{const p=await api("/api/research-projects","POST",{action:"create",title,question,source});setCreated(p.id);setNotice("已创建研究项目并关联资料。");});
 }}>创建并关联资料</button></details>)}{note&&<p><a href={graphLink("note",note)}>在私人知识图谱中查看笔记</a></p>}<p role="status">{notice}</p></fieldset>;
}
