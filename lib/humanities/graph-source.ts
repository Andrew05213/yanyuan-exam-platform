import {storage} from "../../db/store";
const safe=(v:unknown):v is string=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,100}$/.test(v);
const label=(v:unknown,max=200)=>typeof v==="string"?v.trim().slice(0,max):"";
const parse=(v:string)=>{try{return JSON.parse(v);}catch{return null;}};
export type TextRef={id:string;revision:number};
export type HumanitiesInput={
 texts:{id:string;revision:number;title:string;author:string;translator:string;language:string;source:string;tags:string;digest:string;domainEntity:string}[];
 analyses:{id:string;textId:string;revision:number;kind:string;title:string;createdAt:string;documents:TextRef[]}[];
 findings:{run:string;id:string;name:string;kind:string;passage:string}[];
 mappings:{run:string;index:string;left:string;right:string;leftDoc:TextRef;rightDoc:TextRef}[];
};
const key=(r:TextRef)=>JSON.stringify([r.id,r.revision]);
export async function humanitiesGraph(db:ReturnType<typeof storage>,uid:string){
 const [versions,runs]=await Promise.all([
  db.prepare("SELECT text_id,revision,digest,metadata FROM dh_text_versions WHERE user_id=? ORDER BY created_at DESC,text_id,revision DESC LIMIT 301").bind(uid).all<{text_id:string;revision:number;digest:string;metadata:string}>(),
  db.prepare("SELECT a.id,a.text_id,a.revision,a.kind,a.created_at,v.metadata,CASE WHEN a.kind='comparison' THEN json_extract(a.result,'$.workTitle') END AS title,CASE WHEN a.kind='comparison' THEN (SELECT json_group_array(json_object('id',json_extract(j.value,'$.id'),'revision',json_extract(j.value,'$.revision'),'digest',json_extract(j.value,'$.digest'))) FROM json_each(a.result,'$.documents') j) END AS docs FROM dh_analyses a JOIN dh_text_versions v ON v.user_id=a.user_id AND v.text_id=a.text_id AND v.revision=a.revision WHERE a.user_id=? AND a.kind IN ('statistics','literary-review','comparison') ORDER BY a.created_at DESC,a.id LIMIT 101").bind(uid).all<{id:string;text_id:string;revision:number;kind:string;created_at:string;metadata:string;title:string|null;docs:string|null}>()
 ]);
 const texts:HumanitiesInput["texts"]=versions.results.slice(0,300).flatMap(v=>{const m=parse(v.metadata);if(!safe(v.text_id)||!m||!label(m.title))return [];return [{id:v.text_id,revision:v.revision,title:label(m.title),author:label(m.author),translator:label(m.translator),language:label(m.language,20),source:label(m.source,500),tags:label(m.tags,500),digest:v.digest,domainEntity:label(m.domainEntity)}];});
 const keys=new Set(texts.map(key)), digests=new Map(texts.map(t=>[key(t),t.digest])), names:Record<string,string>={statistics:"词频与关键词","literary-review":"个人文学解读",comparison:"跨语言比较"};
 const analyses:HumanitiesInput["analyses"]=runs.results.slice(0,100).flatMap(r=>{
  const primary={id:r.text_id,revision:r.revision},m=parse(r.metadata);
  if(!safe(r.id)||!keys.has(key(primary)))return [];
  const raw=r.kind==="comparison"?parse(r.docs??"[]"):[primary];
  if(!Array.isArray(raw)||raw.some(d=>!d||!safe(d.id)||!Number.isSafeInteger(d.revision)||!keys.has(key(d))||(r.kind==="comparison"&&digests.get(key(d))!==d.digest)))return [];
  const documents:TextRef[]=raw.map(d=>({id:d.id,revision:d.revision}));
  if(r.kind==="comparison"&&(![2,3].includes(documents.length)||key(documents[0])!==key(primary)))return [];
  return [{id:r.id,textId:r.text_id,revision:r.revision,kind:r.kind,title:label(r.title)||label(m?.title)+" · "+names[r.kind],createdAt:r.created_at,documents}];
 });
 const ids=JSON.stringify(analyses.map(a=>a.id));
 const [fr,mr]=await Promise.all([
  db.prepare("SELECT a.id AS run,json_extract(j.value,'$.id') AS id,json_extract(j.value,'$.name') AS name,json_extract(j.value,'$.kind') AS kind,json_extract(j.value,'$.evidence[0].passage') AS passage FROM dh_analyses a,json_each(a.result,'$.items') j WHERE a.user_id=? AND a.kind='literary-review' AND a.id IN (SELECT value FROM json_each(?)) AND json_extract(j.value,'$.status')='confirmed' AND json_array_length(j.value,'$.evidence')>0 ORDER BY a.created_at DESC,a.id,CAST(j.key AS INTEGER) LIMIT 201").bind(uid,ids).all<{run:string;id:string;name:string;kind:string;passage:string}>(),
  db.prepare("SELECT a.id AS run,CAST(j.key AS TEXT) AS idx,json_extract(j.value,'$.left') AS lhs,json_extract(j.value,'$.right') AS rhs,json_extract(j.value,'$.leftDocument.id') AS lid,json_extract(j.value,'$.leftDocument.revision') AS lrev,json_extract(j.value,'$.rightDocument.id') AS rid,json_extract(j.value,'$.rightDocument.revision') AS rrev FROM dh_analyses a,json_each(a.result,'$.keywordMappings') j WHERE a.user_id=? AND a.kind='comparison' AND a.id IN (SELECT value FROM json_each(?)) AND json_array_length(j.value,'$.leftOccurrences')>0 AND json_array_length(j.value,'$.rightOccurrences')>0 ORDER BY a.created_at DESC,a.id,CAST(j.key AS INTEGER) LIMIT 201").bind(uid,ids).all<{run:string;idx:string;lhs:string;rhs:string;lid:string;lrev:number;rid:string;rrev:number}>()
 ]);
 const findings=fr.results.slice(0,200).filter(x=>safe(x.id)&&label(x.name)&&["theme","imagery"].includes(x.kind)&&/^p[1-9]\d*$/.test(x.passage)).map(x=>({...x,name:label(x.name,120)}));
 const byId=new Map(analyses.map(a=>[a.id,a]));
 const mappings:HumanitiesInput["mappings"]=mr.results.slice(0,200).flatMap(x=>{const leftDoc={id:x.lid,revision:x.lrev},rightDoc={id:x.rid,revision:x.rrev},docs=byId.get(x.run)?.documents??[];if(!label(x.lhs)||!label(x.rhs)||!docs.some(d=>key(d)===key(leftDoc))||!docs.some(d=>key(d)===key(rightDoc)))return [];return [{run:x.run,index:x.idx,left:label(x.lhs,80),right:label(x.rhs,80),leftDoc,rightDoc}];});
 return {input:{texts,analyses,findings,mappings} satisfies HumanitiesInput,limited:versions.results.length>300||runs.results.length>100||fr.results.length>200||mr.results.length>200};
}
