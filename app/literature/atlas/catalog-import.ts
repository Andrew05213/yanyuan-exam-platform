import type {Entity,Kind,Relation,Source} from "./network.ts";

export type CatalogKind="person"|"work"|"translation"|"edition"|"publisher"|"place";
export type CatalogNode={id:string;kind:CatalogKind;name:string;aliases:string[];language?:string;genre?:string;region?:string};
export type CatalogSource={id:string;title:string;publisher:string;url:string;locator:string;version:string;license:string;licenseUrl:string};
const directions={
 authorship:["person","work"], compiles:["person","work"], attribution:["person","work"], translates:["person","translation"],
 translationOf:["translation","work"], translationBasis:["translation","translation"], editionOf:["edition","translation","work"],
 published:["publisher","edition"], digitizedFrom:["edition","edition"],
 distributed:["publisher","edition"], printBasis:["edition","edition"],
 publishedAt:["edition","place"], translationEditionOf:["edition","work"], collectedIn:["work","work"]
} as const;
export type Predicate=keyof typeof directions;
export type Claim={from:string;to:string;predicate:Predicate;source:string;locator:string;evidence:string;referenceUrl?:string;origin:"catalog"|"ai"|"unknown";review:"checked"|"pending"};
export type CatalogBatch={id:string;mode:"bibliographic"|"synthetic";nodes:CatalogNode[];sources:CatalogSource[];claims:Claim[]};
const kinds:Record<CatalogKind,Kind>={person:"作家",work:"作品",translation:"译本",edition:"版本",publisher:"机构",place:"地点"};
const labels:Record<Predicate,string>={authorship:"创作",compiles:"编纂",attribution:"传统署名",translates:"翻译",translationOf:"译自",translationBasis:"主要参考译本",editionOf:"版本收录",published:"底本出版",digitizedFrom:"数字化底本",distributed:"数字版发行",printBasis:"版本依据",publishedAt:"出版地",translationEditionOf:"译本版本",collectedIn:"结集收录"};
const prefixes:Record<CatalogKind,string>={person:"author:",work:"work:",translation:"translation:",edition:"edition:",publisher:"publisher:",place:"place:"};

function insertUnique<T>(map:Map<string,T>,id:string,value:T){
 const old=map.get(id);
 if(old&&JSON.stringify(old)!==JSON.stringify(value))throw Error("标识冲突 "+id);
 map.set(id,value);
}
function https(value:string){try{return new URL(value).protocol==="https:";}catch{return false;}}

// Compile an immutable snapshot. Batch order is irrelevant; conflicts abort
// before the caller can receive a partial projection. Synthetic is opt-in.
export function importCatalog(batches:CatalogBatch[],mode:CatalogBatch["mode"]="bibliographic"){
 const nodes=new Map<string,CatalogNode>(),sources=new Map<string,CatalogSource>(),claims=new Map<string,Claim>();
 for(const b of batches){
  if(b.mode!==mode)throw Error("资料模式不匹配");
  for(const n of b.nodes){
   if(!Object.hasOwn(kinds,n.kind)||!n.id.startsWith(prefixes[n.kind])||!n.name.trim()||!Array.isArray(n.aliases))throw Error("节点无效 "+n.id);
   if(n.kind==="person"||n.kind==="publisher"||n.kind==="place"?n.language!==undefined:!n.language||!/^[a-z]{2,3}(?:-[A-Za-z0-9]+)*$/.test(n.language))throw Error("语种字段无效 "+n.id);
   const prior=nodes.get(n.id),aliases=[...new Set([...(prior?.aliases??[]),...n.aliases].map(a=>a.trim()).filter(Boolean))].sort();
   const node={id:n.id,kind:n.kind,name:n.name.trim(),language:n.language,aliases,genre:n.genre??prior?.genre,region:n.region??prior?.region};
   if(prior&&(prior.kind!==node.kind||prior.name!==node.name||prior.language!==node.language))throw Error("实体身份冲突 "+n.id);
   nodes.set(n.id,node);
  }
  for(const s of b.sources){
   if(!s.id||!s.title||!s.publisher||!s.version||!s.locator||!https(s.url)||!https(s.licenseUrl)||!s.license)throw Error("来源、定位或许可缺失");
   insertUnique(sources,s.id,s);
  }
  for(const c of b.claims){
   const key=JSON.stringify([c.from,c.predicate,c.to,c.source]);
   insertUnique(claims,key,c);
  }
 }
 const edges:Relation[]=[],pending:Claim[]=[];
 for(const c of claims.values()){
  const left=nodes.get(c.from),right=nodes.get(c.to);
  const dir=directions[c.predicate] as readonly string[]|undefined;
  if(!left||!right||!dir||dir[0]!==left.kind||!dir.slice(1).includes(right.kind))throw Error("关系方向无效");
  if(c.origin!=="catalog"||c.review!=="checked"||!sources.has(c.source)||!c.locator.trim()||!c.evidence.trim()){pending.push(c);continue;}
  edges.push({from:c.from,to:c.to,type:labels[c.predicate],source:c.source,locator:c.locator,referenceUrl:c.referenceUrl&&https(c.referenceUrl)?c.referenceUrl:undefined,evidence:c.evidence,status:mode==="synthetic"?"合成压测记录":"书目字段已对照",review:"source-checked"});
 }
 const entities:Entity[]=[...nodes.values()].map(n=>({id:n.id,kind:kinds[n.kind],name:n.name,alias:n.aliases.join(" · "),country:"",language:n.language,genre:n.genre,region:n.region,
  ...(n.kind==="work"?{originalLanguage:n.language}:n.kind==="translation"||n.kind==="edition"?{versionLanguage:n.language}:{})}));
 const references:Source[]=[...sources.values()].map(s=>({...s,editor:s.publisher,year:"未载",language:"und",note:s.license}));
 return {entities,relations:edges,sources:references,pending};
}

