import catalog from "../../public/schools.json";
import {studyReferences} from "../study-references";
import {studyDiagnostics,diagnosticOptions} from "./diagnostics";
import {chiefSettings,settingsQuery} from "./settings";
import {loadTraining} from "./training";
import {studyEvidence,evidenceInput} from "./evidence";

export async function chiefHandoffs(db:D1Database,user:string){
 const settings=await chiefSettings(db,user);
 const [diagnosis,notes,training,archived]=await Promise.all([
  studyDiagnostics(db,user,diagnosticOptions(settingsQuery(settings.value))),
  studyEvidence(db,user,evidenceInput(new URLSearchParams({source:"notes",limit:"10"}))),
  studyEvidence(db,user,evidenceInput(new URLSearchParams({source:"training",limit:"20"}))),
  loadTraining(db,user),
 ]);
 const writing=archived.records.filter(record=>record.kind==="essay"&&record.payload?.textConfirmed===true).flatMap(record=>{
  const review=record.payload.latestReview??record.payload.firstReview;
  const sentences=Array.isArray(review?.sentences)?review.sentences:[];
  const errors=sentences.flatMap((row:{original?:unknown;languageIssue?:unknown})=>
   typeof row.original==="string"&&typeof row.languageIssue==="string"&&row.languageIssue.trim()&&
   typeof record.payload.originalText==="string"&&record.payload.originalText.includes(row.original)
   ?[{original:row.original.slice(0,180),issue:row.languageIssue.slice(0,180)}]:[]).slice(0,3);
  return errors.length?[{id:record.id,href:"/#essay/"+encodeURIComponent(record.id),errors}]:[];
 }).slice(0,3);
 const vocabulary=archived.records.filter(record=>record.kind==="written-attempt"&&record.payload?.packet?.subject==="英语").flatMap(record=>{
  const blocks=record.payload.packet.blocks;
  if(!Array.isArray(blocks))return [];
  const candidates=new Map<string,string>();
  for(const block of blocks){
   if(typeof block?.text!=="string"||!Array.isArray(block.questions)||!block.questions.some((q:{id?:unknown})=>
     typeof q?.id!=="undefined"&&!!record.payload.answers?.[String(q.id)]))continue;
   const sentences=block.text.slice(0,18000).split(/(?<=[.!?])\s+|\n+/u);
   for(const sentence of sentences){
    const word=sentence.match(/\b[a-z][a-z'-]{9,24}\b/u)?.[0]?.toLowerCase();
    if(word&&!candidates.has(word))candidates.set(word,sentence.slice(0,200));
    if(candidates.size>=5)break;
   }
   if(candidates.size>=5)break;
  }
  return candidates.size?[{href:"/#attempt/"+encodeURIComponent(record.id),words:[...candidates].map(([word,source])=>({word,source}))}]:[];
 }).slice(0,2);
 const resources=studyReferences(diagnosis.priorities.map(item=>({
  tag:item.tag,subject:item.subject,uniqueWrong:item.uniqueWrong,sources:item.evidence.map(e=>({id:e.href.split("/").at(-1)??"",kind:e.kind})),
 })));
 const rows=[
  ...resources.flatMap(item=>item.materials.map(material=>({kind:"literature",title:material.title,href:material.href,evidence:material.href}))),
  ...diagnosis.priorities.map(item=>({kind:"wrong-question",title:item.subject+" · "+item.tag,href:"/?"+new URLSearchParams({reviewTag:item.tag,reviewSubject:item.subject})+"#report",evidence:item.evidence[0]?.href})),
  ...training.items.filter(item=>item.category==="oral-attempt"||item.category==="essay").map(item=>({
   kind:item.category,title:item.title,href:item.href,evidence:item.href,
  })),
  ...notes.items.filter(item=>item.due!==null).map(item=>({
   kind:"note-review",title:item.title,href:item.href,evidence:item.href,
  })),
 ].slice(0,15);
 // Questions are scaffolds anchored to actual excerpts, without sending private statements to a model.
 const statement=settings.value.statement;
 const excerpts=statement.split(/\n+|(?<=[。！？!?])\s*/u).map(text=>text.trim()).filter(text=>text.length>=8).slice(0,3);
 const selected=catalog.oralItems.find(item=>item.type==="personal"&&item.schoolIds.includes("pku"));
 const questions=excerpts.map((excerpt,index)=>({
  excerpt:excerpt.slice(0,180),index,
  question:["这段经历中你亲自完成了什么？请给出一个具体细节。","这段经历改变了你的哪项判断？请说明前后的变化。","如果再做一次，你会调整哪个决定？请解释理由。"][index],
 }));
 return {items:rows,writing,vocabulary,interview:{questions,revision:settings.revision,task:selected?.id??null}};
}
