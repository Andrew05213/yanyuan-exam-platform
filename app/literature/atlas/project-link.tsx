"use client";
import {useState} from "react";
import {domainEntity} from "./network";
import {graphLink} from "../../humanities/links";
export function ProjectLink({entity,records}:{entity:{id:string;name:string};records:{evidence:string;citation:{url:string;title:string;locator?:string}}[]}){
 const [projects,setProjects]=useState<{id:string;title:string;revision:number}[]>([]),[notice,setNotice]=useState(""),[busy,setBusy]=useState(false),[note,setNote]=useState("");
 async function task(fn:()=>Promise<void>){setBusy(true);try{await fn();}catch(e){setNotice((e as Error).message);}finally{setBusy(false);}}
 async function api(path:string,method="GET",payload?:unknown){const r=await fetch(path,{method,cache:"no-store",headers:payload?{"Content-Type":"application/json"}:undefined,body:payload?JSON.stringify(payload):undefined});const d=await r.json<any>();if(!r.ok)throw Error(d.error||"读取失败");return d;}
 return <fieldset disabled={busy}><legend>私人研究项目</legend><button onClick={()=>task(async()=>{const d=await api("/api/research-projects");setProjects(d.projects.filter((p:any)=>p.status==="active"&&p.role==="owner"));setNotice(d.projects.length?"请选择项目":"暂无项目");})}>选择我的项目</button>{projects.map(p=><button key={p.id} onClick={()=>task(async()=>{if(domainEntity(entity.id)){await api("/api/research-projects","POST",{action:"bench-attach-entity",id:p.id,revision:p.revision,entity:entity.id});setProjects([]);setNotice("已关联。");return;}let n=note;if(!n){n="note_"+crypto.randomUUID();await api("/api/literature/entries","PUT",{id:n,title:entity.name,content:[entity.id,...records.map(r=>r.evidence+" · "+r.citation.title+" · "+(r.citation.locator??"")+" "+r.citation.url)].join("\n"),status:"在读"});setNote(n);}await api("/api/research-projects","POST",{action:"link",id:p.id,revision:p.revision,noteId:n});setProjects([]);setNotice("已将所示关系及来源保存到项目。");})}>{p.title}</button>)}{note&&<p><a href={graphLink("note",note)}>在私人知识图谱中查看笔记</a></p>}<p role="status">{notice}</p></fieldset>;
}
