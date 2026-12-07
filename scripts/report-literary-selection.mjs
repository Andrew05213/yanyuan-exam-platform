import {mainnetNodes,mainnetEdges} from "../app/literature/atlas/star-domain.ts";
import {entities,relations} from "../app/literature/atlas/network.ts";
import {readingSelection} from "../app/literature/atlas/reading-selection.ts";
import {measureSelectedWorks} from "../app/literature/atlas/selection-metrics.ts";
import {entryArticles,featureArticle,passageParts} from "../app/literature/atlas/star-articles.ts";
import {editorial} from "../app/literature/atlas/star-index.ts";

const data=measureSelectedWorks(mainnetNodes,mainnetEdges);
const byId=new Map(mainnetNodes.map(n=>[n.id,n]));
const works=[...data.owners.keys()].map(id=>byId.get(id));
const countBy=(values,key)=>Object.fromEntries(Array.from(Map.groupBy(values,key),([name,items])=>[name,items.length]).sort((a,b)=>b[1]-a[1]));
const ownersByLanguage=Map.groupBy(works,n=>n.originalLanguage??n.language??"未记");
const authorCountsByLanguage=Object.fromEntries([...ownersByLanguage].map(([language,originals])=>[
 language,new Set(originals.flatMap(n=>[...data.owners.get(n.id)])).size,
]).sort((a,b)=>b[1]-a[1]));
const translationTypes=new Set(["翻译","译自","主要参考译本","选译收录"]);
const connectionTypesByWork=[...data.owners.keys()].map(id=>[...data.literaryTypes.get(id)??[]]);
const translationCoverage={
 withTranslation:connectionTypesByWork.filter(types=>types.some(type=>translationTypes.has(type))).length,
 withOtherLiteraryConnection:connectionTypesByWork.filter(types=>types.some(type=>!translationTypes.has(type))).length,
 translationOnly:connectionTypesByWork.filter(types=>types.length>0&&types.every(type=>translationTypes.has(type))).length,
};
const articleLinks=entries=>new Set(entries.flatMap(p=>passageParts(p)).filter(part=>typeof part!=="string").map(part=>part.id)).size;
const era=work=>{
 const year=data.creditYears.get(work.id);
 if(year===undefined)return "署名关系未记年份";
 if(year<1800)return "1800 年前";
 if(year<1900)return "19 世纪";
 if(year<2000)return "20 世纪";
 return "21 世纪";
};
const neighbors=new Map(mainnetNodes.map(n=>[n.id,new Set()]));
for(const {from,to} of mainnetEdges){neighbors.get(from).add(to);neighbors.get(to).add(from);}
const visited=new Set();
const componentSizes=[];
for(const id of neighbors.keys()){
 if(visited.has(id))continue;
 const queue=[id];visited.add(id);
 for(const next of queue)for(const peer of neighbors.get(next)){if(!visited.has(peer)){visited.add(peer);queue.push(peer);}}
 componentSizes.push(queue.length);
}
const sourced=relations.filter(e=>!(editorial(e)||e.status.includes("待复核")||e.type==="目录署名"));
console.log(JSON.stringify({
 fullCatalog:{workRecords:entities.filter(n=>n.kind==="作品").length,thereofQuotaExcludedSeriesParts:mainnetNodes.filter(n=>n.kind==="作品"&&!data.selectedWorks.has(n.id)&&n.genre==="系列分部").length,
  evidencedFacts:new Set(sourced.map(e=>JSON.stringify([e.from,e.to,e.type]))).size},
 readingGraph:{nodes:mainnetNodes.length,edges:mainnetEdges.length,
  weakComponents:componentSizes.length,largestWeakComponent:Math.max(...componentSizes),
  byRelationType:countBy(mainnetEdges,edge=>edge.type)},
 selection:data.summary,
 translationCoverage,
 creditedWorksByLanguage:countBy(works,n=>n.originalLanguage??n.language??"未记"),
 creditedAuthorsByOriginalLanguage:authorCountsByLanguage,
 creditedWorksByGenre:countBy(works,n=>n.genre??"未记"),
 creditedWorksByRecordedCreditEra:countBy(works,era),
 creditedAuthorsByRecordedRegion:countBy([...data.creditedAuthors].map(id=>byId.get(id)),n=>n.country||n.region||"未记"),
 explicitReadingPicks:Object.fromEntries(Object.entries(readingSelection).map(([area,ids])=>[area,{
  worksInGraph:ids.filter(id=>data.selectedWorks.has(id)).length,
  creditedWorks:ids.filter(id=>data.owners.has(id)).length,
  withLiteraryConnection:ids.filter(id=>data.owners.has(id)&&data.neighbors.has(id)).length,
 }])),
 prose:{entries:Object.keys(entryArticles).length,
  directedParagraphLinks:Object.values(entryArticles).reduce((sum,paragraphs)=>sum+articleLinks(paragraphs),0),
  overviewLinks:articleLinks(featureArticle.flatMap(section=>section.paragraphs))},
},null,2));
