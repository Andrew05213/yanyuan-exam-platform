import {crossings} from "./documented-links.ts";
import {aozoraBridges} from "./aozora-batches.ts";
import type {Entity,Relation,Source} from "./network.ts";
import {normalizeSearch} from "../world-literature.ts";
import {languageTrails} from "./language-trails.ts";

// Each entry identifies one existing documented relation, with the language
// contexts named in its source. Countries and citation languages are never used.
export const bridgePairs = [
 ["bn","en","author:tagore","work:song-offerings","翻译"],
 ["zh","ja","work:everlasting-sorrow","work:genji","文学影响"],
 ["en","ja","author:yeats","work:oe-lecture","自述亲近"],
 ["en","zh","author:faulkner","author:mo-yan","文学影响"],
 ["es","zh","author:garcia-marquez","author:mo-yan","文学影响"],
 ["de","zh","author:kafka","author:mo-yan","接受"],
 ["ja","en","thought:haiku","school:imagism","形式借鉴"],
 ["ja","en","thought:haiku","work:metro","形式借鉴"],
 ["zh","ja","author:li-bai","author:catalog:research_2","文学接受"],
 ["en","fr","author:poe","school:symbolism","翻译接受"],
 ["ar","en","work:catalog:world_ar-nights","work:nights-english-2021","译本书目"],
 ["en","ja","translation:natsume-soseki_kusamakura_takahashi-kazutomo","work:kusamakura","译自"],
 ["en","zh","translation:laozi_tao-te-ching_james-legge","work:tao-te-ching","译自"],
 ["en","ar","translation:classical:pg:34206","work:catalog:world_ar-nights","译自"],
 ["en","grc","translation:classical:pg:1974","work:classical:poetics","译自"],
 ["en","sa","translation:classical:pg:16659","work:catalog:world_sa-shakuntala","译自"],
 ["en","pi","translation:classical:pg:2017","work:pali-dhammapada","译自"],
 ["en","jrb","translation:classical:pg:73584","work:classical:guide","译自"],
 ["he","jrb","translation:guide:ibn-tibbon","work:classical:guide","译自"],
 ["fr","en","translation:classical:pg:25694","work:pg:1045","译自"],
 ...aozoraBridges,
 ...crossings,
] as const;
export function editorial(e:Relation){return e.type==="主题对读"||e.type==="导读节点";}
export const starPageSize=12;
export function createStarIndex(nodes:Entity[],edges:Relation[],sources:Source[],bridges:ReadonlyArray<readonly [string,string,string,string,string]>=bridgePairs,languageMemberships:ReadonlyArray<readonly [string,string]>=[]){
 const byId=new Map(nodes.map(n=>[n.id,n])), citations=new Map(sources.map(s=>[s.id,s]));
 const adjacent=new Map<string,Relation[]>(), memberships=new Map<string,Set<string>>();
 const labels=new Map<string,string>(languageTrails.map(t=>[t.language,t.label]));
 for(const [code,label] of [
  ["bn","孟加拉语"],["grc","古希腊语"],["jrb","犹太阿拉伯语"],
  ["sa","梵语"],["pi","巴利语"],["sa-pi","梵语与巴利语（旧导读）"],["und","其他及语种待考"],
 ])labels.set(code,label);
 const add=(id:string,lang:string)=>{if(!memberships.has(id))memberships.set(id,new Set());memberships.get(id)!.add(lang);};
 for(const node of nodes){if(node.language)add(node.id,node.language);}
 for(const [id,language] of languageMemberships)add(id,language);
 for(const e of edges){
  for(const id of new Set([e.from,e.to])){if(!adjacent.has(id))adjacent.set(id,[]);adjacent.get(id)!.push(e);}
  if(e.type==="导读节点"&&e.from.startsWith("guide:language:"))add(e.to,e.from.slice(15));
 }
 const bridgeEdges=bridges.map(([left,right,from,to,type])=>{
  const edge=adjacent.get(from)?.find(e=>e.to===to&&e.type===type);
  if(!edge||!citations.get(edge.source)?.locator)throw Error("跨语种关系缺少出处 "+from);
  add(from,left);add(to,right);return {left,right,edge};
 });
 // One documented route per sector pair keeps the same SVG segment from
 // covering another clickable route. Local/path views keep all citations.
 const classicalRoutes=edges.flatMap(edge=>{
  if(edge.type!=="译自"||!edge.source.startsWith("classical:pg:")&&edge.source!=="loc:2021667527")return [];
  const left=byId.get(edge.from)?.versionLanguage,right=byId.get(edge.to)?.originalLanguage;
  return left&&right&&left!==right&&citations.get(edge.source)?.locator?[{left,right,edge}]:[];
 });
 const galaxyBridges=[...bridgeEdges.slice(0,13),...classicalRoutes];
 const seenPairs=new Set<string>();
 const sectorRoutes=galaxyBridges.filter(({left,right})=>{
  const pair=[left,right].sort().join("/");
  if(seenPairs.has(pair))return false;
  seenPairs.add(pair);
  return true;
 });
 const groups=new Map<string,Entity[]>();
 for(const n of nodes)for(const lang of memberships.get(n.id)??["und"]){
  if(!groups.has(lang))groups.set(lang,[]);groups.get(lang)!.push(n);
 }
 const terms=new Map(nodes.map(n=>[n.id,normalizeSearch([n.name,n.alias,n.genre,n.region].filter(Boolean).join(" "))]));
 const postings=new Map<string,Entity[]>(),byKind=new Map<string,Entity[]>();
 const groupSet=new Map([...groups].map(([id,items])=>[id,new Set(items.map(n=>n.id))]));
 for(const n of nodes){
  if(!byKind.has(n.kind))byKind.set(n.kind,[]);byKind.get(n.kind)!.push(n);
  const term=terms.get(n.id)!,unique=new Set<string>();
  for(let i=0;i+3<=term.length;i++)unique.add(term.slice(i,i+3));
  for(const key of unique){if(!postings.has(key))postings.set(key,[]);postings.get(key)!.push(n);}
 }
 const typedGroups=new Map<string,Entity[]>();
 for(const [group,items] of groups)for(const n of items){
  const key=group+"|"+n.kind;if(!typedGroups.has(key))typedGroups.set(key,[]);typedGroups.get(key)!.push(n);
 }
 const clusters=[...groups].map(([id,rows])=>({id,name:labels.get(id)??new Intl.DisplayNames(["zh"],{type:"language",fallback:"code"}).of(id)??id,count:rows.length})).sort((a,b)=>b.count-a.count);
 const detail=(edge:Relation)=>({...edge,left:byId.get(edge.from)!,right:byId.get(edge.to)!,citation:citations.get(edge.source)!});
 const kinds=[...new Set(nodes.map(n=>n.kind))], types=[...new Set(edges.map(e=>e.type))];
 return (q:URLSearchParams)=>{
  const view=q.get("stars"),page=Number(q.get("page")??0),lang=q.get("lang"),kind=q.get("kind"),type=q.get("type");
  if(!Number.isSafeInteger(page)||page<0||page>100000)throw Error("页码无效");
  const skip=page*starPageSize;
  if(view==="overview"){
   const describe=(b:typeof bridgeEdges[number])=>({...b,edge:detail(b.edge)});
   const overviewBridges=bridgeEdges.filter((_,i)=>[0,1,3,6].includes(i));
   return {clusters,kinds,types,nodeCount:nodes.length,edgeCount:edges.length,bridges:overviewBridges.map(describe),galaxyBridges:sectorRoutes.map(describe)};
  }
  if(view==="cluster"||view==="search"){
   const words=normalizeSearch(q.get("q")??"").split(/\s+/).filter(Boolean);
   let pool=lang&&kind?typedGroups.get(lang+"|"+kind)??[]:lang?groups.get(lang)??[]:kind?byKind.get(kind)??[]:nodes;
   if(!words.length)return {nodes:pool.slice(skip,skip+starPageSize),total:pool.length};
   if(kind){const list=byKind.get(kind)??[];if(list.length<pool.length)pool=list;}
   for(const word of words)for(let i=0;i+3<=word.length;i++){
    const list=postings.get(word.slice(i,i+3))??[];if(list.length<pool.length)pool=list;
   }
   // A posting narrows candidates; the final substring check preserves semantics.
   const hits=pool.filter(n=>(!lang||groupSet.get(lang)?.has(n.id))&&(!kind||n.kind===kind)&&words.every(w=>terms.get(n.id)!.includes(w)));
   return {nodes:hits.slice(skip,skip+starPageSize),total:hits.length};
  }
  const start=q.get("id")??"",target=q.get("target")??"",focus=byId.get(start);
  if(!focus)throw Error("实体不存在");
  if(view==="local"){
   const neighbors=adjacent.get(start)??[];
   const found=type?neighbors.filter(e=>e.type===type):neighbors;
   return {focus,total:found.length,edges:found.slice(skip,skip+starPageSize).map(detail)};
  }
  if(view!=="path"||!byId.has(target))throw Error("路径无效");
  const visited=[new Map<string,Relation|null>([[start,null]]),new Map<string,Relation|null>([[target,null]])];
  const frontier=[[start],[target]];
  let meeting=start===target?start:"";
  for(let depth=0;depth<6&&!meeting&&frontier[0].length&&frontier[1].length;depth++){
   const side=frontier[0].length<=frontier[1].length?0:1,nextLayer:string[]=[];
   for(const id of frontier[side]){
    for(const e of adjacent.get(id)??[]){
     if(editorial(e)||type&&type!==e.type)continue;
     const next=e.from===id?e.to:e.from;
     if(visited[side].has(next))continue;
     visited[side].set(next,e);
     if(visited[1-side].has(next)){meeting=next;break;}
     nextLayer.push(next);
    }
    if(meeting)break;
   }
   frontier[side]=nextLayer;
  }
  function trace(side:number){
   const records:Relation[]=[];let at=meeting,edge=visited[side].get(at);
   while(edge){records.push(edge);at=edge.from===at?edge.to:edge.from;edge=visited[side].get(at);}
   return records;
  }
  const path=[...trace(0).reverse(),...trace(1)];
  return {focus,total:path.length,edges:path.map(detail)};
 };
}
