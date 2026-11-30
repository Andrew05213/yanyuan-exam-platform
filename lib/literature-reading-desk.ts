export type Passage={id:string;original:string;translation:string;originalSource:string;translationSource:string;annotation:string;anchor:string};
export type ReadingDesk={schema:1;position:string;passages:Passage[]};
export const readingId=(v:unknown):v is string=>typeof v==="string"&&/^[a-zA-Z0-9_-]{1,100}$/.test(v);
export const emptyDesk=():ReadingDesk=>({schema:1,position:"",passages:[]});
export const blankPassage=(id:string):Passage=>({id,original:"",translation:"",originalSource:"",translationSource:"",annotation:"",anchor:""});
export const passageAnchor=(p:Passage)=>JSON.stringify([p.original,p.translation,p.originalSource,p.translationSource]);
export const annotationStale=(p:Passage)=>!!p.annotation&&p.anchor!==passageAnchor(p);
const bounded=(v:unknown,n:number):v is string=>typeof v==="string"&&v.length<=n;
export function validateDesk(input:unknown):ReadingDesk|null{
 if(!input||typeof input!=="object")return null;
 const d=input as ReadingDesk;
 if(d.schema!==1||!Array.isArray(d.passages)||d.passages.length>40||typeof d.position!=="string")return null;
 const passages:Passage[]=[];
 for(const p of d.passages){
  if(!p||!readingId(p.id)||!bounded(p.original,4000)||!bounded(p.translation,4000)||!bounded(p.originalSource,300)||!bounded(p.translationSource,300)||!bounded(p.annotation,2000)||!bounded(p.anchor,55000))return null;
  if(p.original.trim()&&!p.originalSource.trim()||p.translation.trim()&&!p.translationSource.trim()||p.annotation.trim()&&!p.anchor)return null;
  if(p.anchor){try{const a=JSON.parse(p.anchor);if(!Array.isArray(a)||a.length!==4||!a.every((s:unknown,i:number)=>bounded(s,i<2?4000:300)))return null;}catch{return null;}}
  passages.push({id:p.id,original:p.original,translation:p.translation,originalSource:p.originalSource,translationSource:p.translationSource,annotation:p.annotation,anchor:p.anchor});
 }
 if(new Set(passages.map(p=>p.id)).size!==passages.length||d.position&&!passages.some(p=>p.id===d.position))return null;
 const result:ReadingDesk={schema:1,position:d.position,passages};
 return new TextEncoder().encode(JSON.stringify(result)).length<=450000?result:null;
}
export function citationText(title:string,p:Passage){
 return [title,p.original&&"原文来源（本人填写）："+p.originalSource,p.translation&&"译文来源（本人填写）："+p.translationSource,p.original&&"原文：\n"+p.original,p.translation&&"译文：\n"+p.translation,p.annotation&&"批注"+(annotationStale(p)?"（对应旧选段版本，待复核）":"")+"：\n"+p.annotation].filter(Boolean).join("\n\n");
}
