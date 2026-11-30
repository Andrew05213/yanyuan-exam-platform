type RecordRow={id:string;kind:string;updatedAt:string;createdAt?:string;payload:any};
const letters=(v:unknown)=>typeof v==='string'&&/^[A-D]{1,4}$/.test(v)&&new Set(v).size===v.length?[...v].sort().join(''):null;
const normalize=(v:unknown)=>String(v||'').trim().replace(/[‘’]/g,"'").replace(/\s+/g,' ').replace(/[.!?。！？，,;；]+$/g,'').toLowerCase();
function objective(q:any,answer:unknown,subject:string):boolean|null{
 if(typeof answer!=='string'||!answer.trim())return null;
 const k=q.kind||'mc';
 if(k==='mc')return /^[A-D]$/.test(q.answer)&&/^[A-D]$/.test(answer)?answer===q.answer:null;
 if(k==='multiple'||k==='indefinite'){const a=letters(answer),b=letters(q.answer);return a&&b?a===b:null;}
 if(k==='fill'||k==='order')return Array.isArray(q.accepted)&&q.accepted.length&&q.accepted.every((v:unknown)=>typeof v==='string')?q.accepted.some((a:string)=>subject==='数学'?a.trim()===answer.trim():normalize(a)===normalize(answer)):null;
 return null;
}
const time=(r:RecordRow)=>{const p=r.payload||{},v=r.kind==='error-set'?p.reportedAt:p.completedAt;return r.createdAt|| (typeof v==='string'&&/^\d{4}-\d{2}-\d{2}T/.test(v)?v:r.updatedAt);};
const questionKey=(q:any,p:any,b:any={})=>JSON.stringify([p.subject||'未标注科目',q.sourceId||[b.text||'',q.id],q.stem||'',q.answer||q.accepted||'']);
const validId=(v:unknown):v is string=>typeof v==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(v);
const bucket=()=>({answered:0,correct:0});
export function buildLearningReport(records:RecordRow[]){
 const ordered=[...new Map(records.map(r=>[r.id,r])).values()].sort((a,b)=>time(a).localeCompare(time(b))||a.id.localeCompare(b.id));
 const wrong=new Map<string,{tag:string;subject:string;observations:number;lastSeen:string;source:string;sources:{id:string;kind:string}[]}>(),answered=new Set<string>();
 const errorSets=new Map<string,any>(),firstSeen=new Set<string>(),byTag=new Map<string,{subject:string;tag:string;first:{answered:number;correct:number};repeat:{answered:number;correct:number}}>();
 const first=bucket(),repeat=bucket(),all=bucket();let objectiveObservations=0,correctObservations=0,manualErrorObservations=0,unanswered=0;
 const subjective={manual:{count:0,score:0,max:0},ai:{count:0,score:0,max:0},pending:0};
 const byKind:Record<string,{answered:number;correct:number}>=Object.create(null);
 const subject=(p:any)=>String(p.subject||'未标注科目').slice(0,40),tag=(q:any)=>String(q.tag||'未标注知识点').slice(0,120);
 const key=(q:any,p:any,b:any={})=>questionKey(q,p,b);
 const note=(q:any,p:any,occurred:string,r:RecordRow,b:any={})=>{
  const k=key(q,p,b),old=wrong.get(k),sources=old?.sources||[];
  if(validId(r.id)&&!sources.some(s=>s.id===r.id))sources.unshift({id:r.id,kind:r.kind});
  wrong.set(k,{tag:tag(q),subject:subject(p),observations:(old?.observations||0)+1,lastSeen:occurred>=(old?.lastSeen||'')?occurred:old!.lastSeen,source:r.id,sources:sources.slice(0,5)});
 };
 for(const r of ordered){const p=r.payload||{},occurred=time(r);
  if(r.kind==='error-set'&&Array.isArray(p.entries)){
   errorSets.set(r.id,p);for(const e of p.entries){if(!e?.question)continue;const a=letters(e.selected),b=letters(e.correct),kind=e.question.kind||'mc';if(!a||!b||a===b||(kind==='mc'&&(a.length!==1||b.length!==1))||!['mc','multiple','indefinite'].includes(kind))continue;manualErrorObservations++;note(e.question,p.packet||{},occurred,r,e.context||{});}
  }
  if(r.kind!=='written-attempt'||!p.packet||!p.answers||typeof p.answers!=='object')continue;
  for(const b of Array.isArray(p.packet.blocks)?p.packet.blocks:[])for(const q of Array.isArray(b?.questions)?b.questions:[]){
   if(!q)continue;const answer=p.answers[q.id],kind=q.kind||'mc';
   if(typeof answer!=='string'||!answer.trim()){unanswered++;continue;}
   if(['writing','translation'].includes(kind)){
    const max=q.points,g=p.aiGrades?.[q.id],m=p.manualScores?.[q.id];
    if(!Number.isFinite(max)||max<=0){subjective.pending++;continue;}
    if(g?.answer===answer&&g.questionIdentity===JSON.stringify({question:q,material:b.text||''})&&Number.isInteger(g.assessment?.score)&&g.assessment.score>=0&&g.assessment.score<=100){subjective.ai.count++;subjective.ai.max+=max;subjective.ai.score+=Math.round(g.assessment.score*max)/100;}
    else if(m!==''&&m!=null&&Number.isFinite(Number(m))&&Number(m)>=0&&Number(m)<=max){subjective.manual.count++;subjective.manual.max+=max;subjective.manual.score+=Number(m);}
    else subjective.pending++;continue;
   }
   const good=objective(q,answer,subject(p.packet));if(good===null)continue;
   const k=key(q,p.packet,b);const repeated=firstSeen.has(k);firstSeen.add(k);answered.add(k);
   const tkey=JSON.stringify([subject(p.packet),tag(q)]),t=byTag.get(tkey)||{subject:subject(p.packet),tag:tag(q),first:bucket(),repeat:bucket()};byTag.set(tkey,t);
   const breakdown=byKind[kind]??=bucket();for(const v of [all,repeated?repeat:first,repeated?t.repeat:t.first,breakdown]){v.answered++;if(good)v.correct++;}
   if(kind==='mc'){objectiveObservations++;if(good)correctObservations++;}
   if(!good)note(q,p.packet,occurred,r,b);
  }
 }
 const tags=new Map<string,{tag:string;subject:string;uniqueWrong:number;observations:number;lastSeen:string;sources:{id:string;kind:string}[]}>();
 for(const w of wrong.values()){const k=JSON.stringify([w.subject,w.tag]),t=tags.get(k)||{tag:w.tag,subject:w.subject,uniqueWrong:0,observations:0,lastSeen:'',sources:[]};t.uniqueWrong++;t.observations+=w.observations;if(w.lastSeen>t.lastSeen)t.lastSeen=w.lastSeen;t.sources=[...new Map([...w.sources,...t.sources].map(s=>[s.id,s])).values()].slice(0,5);tags.set(k,t);}
 const latestReviews=new Map<string,RecordRow>();for(const r of ordered)if(r.kind==='review-attempt'&&errorSets.has(r.payload?.parentId)){const old=latestReviews.get(r.payload.parentId);if(!old||r.updatedAt>old.updatedAt||r.updatedAt===old.updatedAt&&r.id>old.id)latestReviews.set(r.payload.parentId,r);}
 let reviewAnswered=0,reviewCorrect=0;for(const [id,r] of latestReviews){const p=errorSets.get(id);for(const e of p.entries){if(!e)continue;const a=letters(r.payload.answers?.[e.qid]),b=letters(e.correct),kind=e.question?.kind||'mc';if(!a||!b||(kind==='mc'&&(a.length!==1||b.length!==1)))continue;reviewAnswered++;if(a===b)reviewCorrect++;}}
 return {uniqueWrong:wrong.size,repeatWrong:[...wrong.values()].filter(w=>w.observations>1).length,objectiveObservations,correctObservations,uniqueAnswered:answered.size,reviewAnswered,reviewCorrect,reviewedSets:latestReviews.size,
  objective:{...all,first,repeat,byKind,unanswered},subjective,manualErrorObservations,
  tags:[...tags.values()].map(t=>({...t,...(byTag.get(JSON.stringify([t.subject,t.tag]))||{first:bucket(),repeat:bucket()})})).sort((a,b)=>b.uniqueWrong-a.uniqueWrong||b.observations-a.observations||a.tag.localeCompare(b.tag)).slice(0,30),
  evidence:'基于当前可读取的已保存作答与手动错题。首次指本次报告可见的最早一道题记录，并非保证历史首次；同题后续作答、错题复习、手动报错与人工/AI主观评分分别统计。未答不算错，缺失不推断；重复报错可能来自同一次练习。'};
}
