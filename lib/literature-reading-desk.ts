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

export function importCorpus(workId:string, desk:ReadingDesk, json:string):ReadingDesk {
 if(json.length>500000) throw Error("导入内容过大，请分批导入。");
 let input;
 try { input=JSON.parse(json); } catch { throw Error("请检查 JSON 格式。"); }
 if(input?.workId!==workId) throw Error("导入文件与当前作品不符。");
 let source=input.desk;
 if(Array.isArray(input.passages)&&source===undefined){
  if(input.passages.length>40) throw Error("每次最多导入 40 段。");
  const passages=input.passages.map((entry:Partial<Passage>|null)=>{
   if(!entry||!readingId(entry.id)) throw Error("每段需要唯一的段落编号。");
   const passage={...blankPassage(entry.id),...entry};
   if(!passage.original&&!passage.translation) throw Error("每段至少需要原文或译文。");
   if(passage.annotation&&!passage.anchor) passage.anchor=passageAnchor(passage);
   return passage;
  });
  source={schema:1,position:"",passages};
 }
 const incoming=validateDesk(source);
 if(!incoming?.passages.length) throw Error("请检查段落编号、文本长度及原译文来源。");
 const existing=new Map(desk.passages.map(p=>[p.id,p]));
 const added:Passage[]=[];
 for(const passage of incoming.passages){
  const previous=existing.get(passage.id);
  if(!previous) added.push(passage);
  else if(JSON.stringify(previous)!==JSON.stringify(passage)) throw Error("同编号段落已有不同内容："+passage.id);
 }
 if(!added.length) return desk;
 const merged=validateDesk({...desk,position:added[0].id,passages:[...desk.passages,...added]});
 if(!merged) throw Error("合并后超出容量或当前草稿缺少来源，请检查后重试。");
 return merged;
}

export function findPassages(desk:ReadingDesk, query:string){
 const fold=(s:string)=>s.normalize("NFKC").toLowerCase();
 const term=fold(query.trim());
 return term?desk.passages.filter(p=>[p.id,p.original,p.translation,p.originalSource,p.translationSource,p.annotation].some(s=>fold(s).includes(term))):[];
}
