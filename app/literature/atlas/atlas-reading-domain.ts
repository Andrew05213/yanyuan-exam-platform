import {mapAuthors} from "./atlas-coverage.ts";
import {measureSelectedWorks} from "./selection-metrics.ts";
import {entryArticles} from "./star-articles.ts";
import {mainnetEdges, mainnetNodes} from "./star-domain.ts";

export type AtlasReadingWork={id:string;name:string;hasArticle:boolean;workId?:string};
export type AtlasReadings={authorInStars:boolean;authorHasArticle:boolean;works:AtlasReadingWork[]};
const writers=new Set(mapAuthors.map(a=>"author:"+a.id));
const selection=measureSelectedWorks(mainnetNodes,mainnetEdges);
const byId=new Map(mainnetNodes.map(node=>[node.id,node]));

export function queryAtlasReadings(author:string):AtlasReadings {
 if(!writers.has(author))throw Error("地图作家不存在");
 const works=[...selection.owners].filter(([,authors])=>authors.has(author)).map(([id])=>{
  const work=byId.get(id)!;
  return {id,name:work.name,hasArticle:Object.hasOwn(entryArticles,id),workId:work.workId};
 });
 return {
  authorInStars:byId.has(author),
  authorHasArticle:Object.hasOwn(entryArticles,author),
  works:works.sort((a,b)=>Number(b.hasArticle)-Number(a.hasArticle)).slice(0,6),
 };
}
