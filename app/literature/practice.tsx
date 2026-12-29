"use client";
import {researchActive,researchRequest} from "@/lib/research-session";
import {useEffect,useRef,useState} from "react";
import {Dictation} from "./dictation";
import type {Material} from "./materials";
import type {Entry} from "./notes";
import {newRound,recoverRound,repairRound,retireRound,roundContent,type Round} from "./practice-draft";

export function Practice({work,save,enabled,previous,owner}:{
  owner:string;previous:Entry[];work:Material;save:(note:Entry)=>Promise<Entry|null>;enabled:boolean;
}){
  const key="hezhi:oral:"+owner+":"+work.id;
  const [initial]=useState(()=>recoverRound(
    ()=>owner&&researchActive()?localStorage.getItem(key):null,work,previous
  ));
  const [round,setRound]=useState(initial.round);
  const [notice,setNotice]=useState(initial.notice),[busy,setBusy]=useState(false);
  const latest=useRef(initial.round);
  const {evidence,answer,feedback,revision}=round;
  const lastSaved=previous.find(note=>(note.folder??"active")==="active");

  useEffect(()=>{
    if(!initial.repair||!researchActive())return;
    try{repairRound(localStorage,key,initial.repair);}
    catch{/* The next edit retries storage and reports failures. */}
  },[initial,key]);

  function commit(next:Round){
    latest.current=next;
    setRound(next);
    if(!owner||!researchActive())return;
    try{
      if(next.evidence||next.answer||next.feedback||next.revision)
        localStorage.setItem(key,JSON.stringify({question:work.question,...next}));
      else if(JSON.parse(localStorage.getItem(key)||"null")?.id===next.id)localStorage.removeItem(key);
    }catch{setNotice("本机草稿写入失败，请保存到学习档案。");}
  }
  function edit(change:Partial<Omit<Round,"id">>){
    commit({...latest.current,...change});
  }

  async function review(){
    const submitted=round;
    setBusy(true);setNotice("");
    try{
      const response=await researchRequest("/api/literature/feedback",{
        method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({topic:work.title,question:work.question,evidence,answer})
      });
      const data=await response.json() as {error?:string;model:string;feedback:string};
      if(!response.ok)throw Error(data.error||"请求失败");
      if(!researchActive())return;
      if(latest.current!==submitted){setNotice("作答已变化，请重新请求点评。");return;}
      edit({feedback:data.model+"\n"+data.feedback});
    }catch(error){setNotice(error instanceof Error?error.message:"暂时无法获取反馈。");}
    finally{setBusy(false);}
  }

  async function archive(){
    setBusy(true);
    try{
      const submitted=round;
      const content=roundContent(work,submitted);
      const saved=await save({
        id:submitted.id,workId:work.id,title:"面试复练 · "+work.title,content,status:"在读",tags:"面试复练"
      });
      if(!saved||!researchActive())return;
      try{
        retireRound(localStorage,key,work,submitted);
      }catch{/* A saved attempt remains in the notebook if browser storage is unavailable. */}
      const next=newRound();
      if(latest.current===submitted){
        latest.current=next;
        setRound(next);
        setNotice("已保存到读书笔记。可以开始下一轮。");
      }else{
        setNotice("已保存提交的作答。后续输入已保留为新一轮草稿。");
        commit({...latest.current,id:next.id});
      }
    }finally{setBusy(false);}
  }

  function quoteSelection(){
    const body=document.getElementById("note-body") as HTMLTextAreaElement|null;
    const text=body?.value.slice(body.selectionStart,body.selectionEnd).trim();
    if(!text){setNotice("先在笔记正文中选中一段文字，再点此按钮。");return;}
    const next=evidence?evidence+"\n"+text:text;
    if(next.length>4000){setNotice("摘录超出 4000 字，请缩短选区。");return;}
    edit({evidence:next,feedback:""});
    setNotice("已加入选段。");
  }

  return <details className="practice">
    <summary>开始专题面试训练</summary>
    <fieldset disabled={busy}>
      {lastSaved&&<details><summary>对照上一次保存的回答</summary><p style={{whiteSpace:"pre-wrap"}}>{lastSaved.content}</p></details>}
      <button type="button" disabled={!enabled} onClick={quoteSelection}>引用笔记选段</button>
      <p>表达提纲：提出判断 → 引用选段 → 解释细节 → 说明解释的边界。</p>
      <label>摘录一句原文或一项数据，注明出处<textarea maxLength={4000} value={evidence} onChange={e=>edit({evidence:e.target.value,feedback:""})}/></label>
      <label>你的首次回答<textarea maxLength={4000} value={answer} onChange={e=>edit({answer:e.target.value,feedback:""})}/></label>
      <p>获取 AI 点评时会发送题目、选段和回答。通过校验的点评会保留在本人的 AI 使用记录中。</p>
      <button type="button" disabled={!enabled||!evidence.trim()||!answer.trim()} onClick={review}>获取 AI 点评和追问</button>
      <Dictation key={round.id} append={text=>edit({answer:(latest.current.answer+text).slice(0,4000),feedback:""})}/>
      {feedback&&<p style={{whiteSpace:"pre-wrap"}}>{feedback}</p>}
      <p>自评：你的结论由哪处细节支持？换一种解释还能说得通吗？</p>
      <label>根据反馈或自评，再答一次<textarea maxLength={4000} value={revision} onChange={e=>edit({revision:e.target.value})}/></label>
      <button type="button" disabled={!enabled||!answer.trim()} onClick={archive}>保存到学习档案</button>
    </fieldset>
    <p role="status">{busy?"正在处理…":notice}</p>
  </details>;
}
