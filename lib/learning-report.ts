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
type TrendPoint={id:string;date:string;type:string;language:string;reviewer:string;score:number|null;latest:number|null;reviewDate:string|null};
const validScore=(v:unknown):v is number=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=100;
const short=(v:unknown,fallback:string)=>typeof v==='string'&&v.trim()?v.trim().slice(0,100):fallback;
function oralRating(p:any):number|null{
 const max=[30,25,20,15,10];if(!Array.isArray(p.ratings)||p.ratings.length!==max.length)return null;
 const values=p.ratings.map((v:any,i:number)=>typeof v==='number'||typeof v==='string'&&/^\d{1,3}$/.test(v)?Number(v):NaN);
 if(values.some((v:number,i:number)=>!Number.isInteger(v)||v<0||v>max[i]))return null;
 const total=values.reduce((n:number,v:number)=>n+v,0);return p.total===total?total:null;
}
function essayRating(review:any,confirmed:boolean):number|null{
 if(!confirmed||!review||!validScore(review.total)||review.provisional===true||!Array.isArray(review.dimensions)||review.dimensions.length!==6)return null;
 const max=[20,25,15,20,15,5];
 if(review.dimensions.some((d:any,i:number)=>d?.max!==max[i]||typeof d.score!=='number'||!Number.isFinite(d.score)||d.score<0||d.score>d.max))return null;
 return review.dimensions.reduce((n:number,d:any)=>n+d.score,0)===review.total?review.total:null;
}
function performanceTrends(ordered:RecordRow[]){
 const oral:TrendPoint[]=[],oralAI:TrendPoint[]=[],essay:TrendPoint[]=[];
 let oralRecords=0,essayRecords=0;
 for(const r of ordered){if(!validId(r.id))continue;const p=r.payload||{},date=time(r);
  if(r.kind==='oral-attempt'){oralRecords++;
   const base={id:r.id,date,type:short(p.item?.type,'未标注题型'),language:short(p.item?.language,'未标注语种'),reviewDate:null};
   const score=oralRating(p);
   oral.push({...base,reviewer:short(p.reviewer,'来源未标注'),score,latest:null});
   const g=p.aiAssessment;const ai=typeof p.answer==='string'&&p.answer.trim()&&g?.answer===p.answer&&validScore(g.assessment?.score)?g.assessment.score:null;
   oralAI.push({...base,reviewer:'文字转写 AI',score:ai,latest:null});
  }else if(r.kind==='essay'){essayRecords++;
   const first=essayRating(p.firstReview,p.textConfirmed===true),latest=essayRating(p.latestReview,p.textConfirmed===true);
   essay.push({id:r.id,date,type:short(p.type||p.kind,'作文'),language:short(p.language,'未标注语种'),reviewer:short(p.firstReview?.reviewer,'来源未标注'),score:first,latest,reviewDate:typeof p.latestReview?.reviewedAt==='string'?p.latestReview.reviewedAt:null});
  }
 }
 return {oralRecords,essayRecords,oralRated:oral.filter(x=>x.score!==null).length,oralAIRated:oralAI.filter(x=>x.score!==null).length,essayRated:essay.filter(x=>x.score!==null).length,
 oral:oral.slice(-30),oralAI:oralAI.slice(-30),essay:essay.slice(-30),limit:30,
 note:'每份档案仅计一次。口试为当前保存的评分（可能覆盖此前评分），文字 AI 不评价发音；作文首次完整评分和同稿最新复评分列，暂评不补分。不跨语种、题型、评分人合并为能力趋势。'};
}

export function buildLearningReport(records:RecordRow[]){
 const ordered=[...new Map(records.map(r=>[r.id,r])).values()].sort((a,b)=>time(a).localeCompare(time(b))||a.id.localeCompare(b.id));
 const visibleAttempts=new Set(ordered.filter(r=>r.kind==='written-attempt').map(r=>r.id));
 type EvidenceRef={kind:string;id:string;title:string;version:string;paragraph:number;quote:string};
 type SourceRef={id:string;kind:string;questionId:string;evidence:EvidenceRef[]};
 const wrong=new Map<string,{tag:string;subject:string;observations:number;lastSeen:string;source:string;sources:SourceRef[]}>(),answered=new Set<string>();
 const errorSets=new Map<string,any>(),firstSeen=new Set<string>(),byTag=new Map<string,{subject:string;tag:string;first:{answered:number;correct:number};repeat:{answered:number;correct:number}}>();
 const first=bucket(),repeat=bucket(),all=bucket();let objectiveObservations=0,correctObservations=0,manualErrorObservations=0,unanswered=0;
 const subjective={manual:{count:0,score:0,max:0},ai:{count:0,score:0,max:0},pending:0};
 const byKind:Record<string,{answered:number;correct:number}>=Object.create(null);
 const subject=(p:any)=>String(p.subject||'未标注科目').slice(0,40),tag=(q:any)=>String(q.tag||'未标注知识点').slice(0,120);
 const key=(q:any,p:any,b:any={})=>questionKey(q,p,b);
 const note=(q:any,p:any,occurred:string,r:RecordRow,b:any={},questionId:unknown=q?.id)=>{
  const k=key(q,p,b),old=wrong.get(k),sources=old?.sources||[],qid=typeof questionId==='string'||typeof questionId==='number'?String(questionId):'';
  const evidence:EvidenceRef[]=Array.isArray(q?.evidence)?q.evidence.slice(0,4).filter((x:any)=>x?.kind==='text'&&validId(x.id)&&typeof x.title==='string'&&x.title.length<=240&&typeof x.version==='string'&&/^[1-9]\d{0,8}$/.test(x.version)&&Number.isInteger(x.paragraph)&&x.paragraph>=1&&x.paragraph<=60&&typeof x.quote==='string'&&x.quote.length<=180).map((x:any)=>({kind:x.kind,id:x.id,title:x.title,version:x.version,paragraph:x.paragraph,quote:x.quote})):[];
  if(validId(r.id)&&qid&&!sources.some(s=>s.id===r.id&&s.questionId===qid))sources.unshift({id:r.id,kind:r.kind,questionId:qid,evidence});
  wrong.set(k,{tag:tag(q),subject:subject(p),observations:(old?.observations||0)+1,lastSeen:occurred>=(old?.lastSeen||'')?occurred:old!.lastSeen,source:r.id,sources:sources.slice(0,5)});
 };
 for(const r of ordered){const p=r.payload||{},occurred=time(r);
  if(r.kind==='error-set'&&Array.isArray(p.entries)){
   errorSets.set(r.id,p);if(typeof p.sourceAttemptId==='string'&&visibleAttempts.has(p.sourceAttemptId))continue;for(const e of p.entries){if(!e?.question)continue;const a=letters(e.selected),b=letters(e.correct),kind=e.question.kind||'mc';if(!a||!b||a===b||(kind==='mc'&&(a.length!==1||b.length!==1))||!['mc','multiple','indefinite'].includes(kind))continue;manualErrorObservations++;note(e.question,p.packet||{},occurred,r,e.context||{},e.qid??e.question.id);}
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
   if(!good)note(q,p.packet,occurred,r,b,q.id);
  }
 }
 const tags=new Map<string,{tag:string;subject:string;uniqueWrong:number;observations:number;lastSeen:string;sources:SourceRef[]}>();
 for(const w of wrong.values()){const k=JSON.stringify([w.subject,w.tag]),t=tags.get(k)||{tag:w.tag,subject:w.subject,uniqueWrong:0,observations:0,lastSeen:'',sources:[]};t.uniqueWrong++;t.observations+=w.observations;if(w.lastSeen>t.lastSeen)t.lastSeen=w.lastSeen;t.sources=[...new Map([...w.sources,...t.sources].map(s=>[s.id+':'+s.questionId,s])).values()].slice(0,5);tags.set(k,t);}
 const latestReviews=new Map<string,RecordRow>();for(const r of ordered)if(r.kind==='review-attempt'&&errorSets.has(r.payload?.parentId)){const old=latestReviews.get(r.payload.parentId);if(!old||r.updatedAt>old.updatedAt||r.updatedAt===old.updatedAt&&r.id>old.id)latestReviews.set(r.payload.parentId,r);}
 let reviewAnswered=0,reviewCorrect=0;for(const [id,r] of latestReviews){const p=errorSets.get(id);for(const e of p.entries){if(!e)continue;const a=letters(r.payload.answers?.[e.qid]),b=letters(e.correct),kind=e.question?.kind||'mc';if(!['mc','multiple','indefinite'].includes(kind)||!a||!b||(kind==='mc'&&(a.length!==1||b.length!==1)))continue;reviewAnswered++;if(a===b)reviewCorrect++;}}
 return {uniqueWrong:wrong.size,repeatWrong:[...wrong.values()].filter(w=>w.observations>1).length,objectiveObservations,correctObservations,uniqueAnswered:answered.size,reviewAnswered,reviewCorrect,reviewedSets:latestReviews.size,
  objective:{...all,first,repeat,byKind,unanswered},subjective,manualErrorObservations,performance:performanceTrends(ordered),
  tags:[...tags.values()].map(t=>({...t,...(byTag.get(JSON.stringify([t.subject,t.tag]))||{first:bucket(),repeat:bucket()})})).sort((a,b)=>b.uniqueWrong-a.uniqueWrong||b.observations-a.observations||a.tag.localeCompare(b.tag)).slice(0,30),
  evidence:'基于当前可读取的已保存作答与手动错题。首次指本次报告可见的最早一道题记录，并非保证历史首次；同题后续作答、错题复习、手动报错与人工/AI主观评分分别统计。未答不算错，缺失不推断；重复报错可能来自同一次练习。'};
}
