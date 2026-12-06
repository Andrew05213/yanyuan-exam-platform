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
] as const;
export function editorial(e:Relation){return e.type==="主题对读"||e.type==="导读节点";}
export const starPageSize=12;
export function createStarIndex(nodes:Entity[],edges:Relation[],sources:Source[],bridges:ReadonlyArray<readonly [string,string,string,string,string]>=bridgePairs){
 const byId=new Map(nodes.map(n=>[n.id,n])), citations=new Map(sources.map(s=>[s.id,s]));
 const adjacent=new Map<string,Relation[]>(), memberships=new Map<string,Set<string>>();
 const labels=new Map<string,string>(languageTrails.map(t=>[t.language,t.label]));
 labels.set("bn","孟加拉语");labels.set("pi","巴利语");labels.set("und","其他及语种待考");
 const add=(id:string,lang:string)=>{if(!memberships.has(id))memberships.set(id,new Set());memberships.get(id)!.add(lang);};
 for(const node of nodes){if(node.language)add(node.id,node.language);}
 for(const e of edges){
  for(const id of new Set([e.from,e.to])){if(!adjacent.has(id))adjacent.set(id,[]);adjacent.get(id)!.push(e);}
  if(e.type==="导读节点"&&e.from.startsWith("guide:language:"))add(e.to,e.from.slice(15));
 }
 const bridgeEdges=bridges.map(([left,right,from,to,type])=>{
  const edge=adjacent.get(from)?.find(e=>e.to===to&&e.type===type);
  if(!edge||!citations.get(edge.source)?.locator)throw Error("跨语种关系缺少出处 "+from);
  add(from,left);add(to,right);return {left,right,edge};
 });
 const groups=new Map<string,Entity[]>();
 for(const n of nodes)for(const lang of memberships.get(n.id)??["und"]){
  if(!groups.has(lang))groups.set(lang,[]);groups.get(lang)!.push(n);
 }
 const terms=new Map(nodes.map(n=>[n.id,normalizeSearch(n.name+" "+n.alias)]));
 const clusters=[...groups].map(([id,rows])=>({id,name:labels.get(id)??id,count:rows.length})).sort((a,b)=>b.count-a.count);
 const detail=(edge:Relation)=>({...edge,left:byId.get(edge.from)!,right:byId.get(edge.to)!,citation:citations.get(edge.source)!});
 const kinds=[...new Set(nodes.map(n=>n.kind))], types=[...new Set(edges.map(e=>e.type))];
 return (q:URLSearchParams)=>{
  const view=q.get("stars"),page=Number(q.get("page")??0),lang=q.get("lang"),kind=q.get("kind"),type=q.get("type");
  if(!Number.isSafeInteger(page)||page<0||page>100000)throw Error("页码无效");
  const skip=page*starPageSize;
  if(view==="overview")return {clusters,kinds,types,bridges:bridgeEdges.filter((_,i)=>[0,1,3,6].includes(i)).map(b=>({...b,edge:detail(b.edge)}))};
  if(view==="cluster"||view==="search"){
   const words=normalizeSearch(q.get("q")??"").split(/\s+/).filter(Boolean);
   const hits=(lang?groups.get(lang)??[]:nodes).filter(n=>(!kind||n.kind===kind)&&words.every(w=>terms.get(n.id)!.includes(w)));
   return {nodes:hits.slice(skip,skip+starPageSize),total:hits.length};
  }
  const start=q.get("id")??"",target=q.get("target")??"",focus=byId.get(start);
  if(!focus)throw Error("实体不存在");
  if(view==="local"){
   const found=(adjacent.get(start)??[]).filter(e=>!type||e.type===type);
   return {focus,total:found.length,edges:found.slice(skip,skip+starPageSize).map(detail)};
  }
  if(view!=="path"||!byId.has(target))throw Error("路径无效");
  const previous=new Map<string,Relation>(),queue=[{id:start,depth:0}],seen=new Set([start]);
  for(let i=0;i<queue.length&&!seen.has(target);i++){
   const {id,depth}=queue[i];if(depth>=6)continue;
   for(const e of adjacent.get(id)??[]){
    if(editorial(e)||type&&type!==e.type)continue;
    const next=e.from===id?e.to:e.from;if(seen.has(next))continue;
    previous.set(next,e);seen.add(next);queue.push({id:next,depth:depth+1});
   }
  }
  const path:Relation[]=[];let at=target;
  while(previous.has(at)){const e=previous.get(at)!;path.unshift(e);at=e.from===at?e.to:e.from;}
  return {focus,total:path.length,edges:path.map(detail)};
 };
}

