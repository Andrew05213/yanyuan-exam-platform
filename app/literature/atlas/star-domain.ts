import {documented} from "./documented-links.ts";
import {exchangeIndex,relationKey} from "./exchange.ts";
import {continuityRelations} from "./reading-continuity.ts";
import {connectedSeriesParts,connectionRelations} from "./reading-connections.ts";
import {regionalEntities,regionalNames,regionalRelations} from "./reading-regions.ts";
import {entryArticles,featureArticle,passageParts} from "./star-articles.ts";
import {entities,relations,sources,sourcesById,withEvidence} from "./network.ts";
import {bridgePairs,createStarIndex,starPageSize} from "./star-index.ts";
import {languageTrails} from "./language-trails.ts";
import {expansionEntities,expansionRelations} from "./reading-expansion.ts";
import {measureSelectedWorks} from "./selection-metrics.ts";
import {readingSelection} from "./reading-selection.ts";
import {readingEntities,readingRelations} from "./mainnet-reading.ts";

// Seed the reading network from the authored language itineraries, documented
// cross-language routes, literature-history sections, and individual reading picks.
const priority = new Set([
 ...languageTrails.flatMap(trail=>trail.stops.map(([id])=>id)),
 ...readingEntities.map(n=>n.id),
 ...expansionEntities.map(n=>n.id),
 ...expansionRelations.flatMap(e=>[e.from,e.to]),
 ...regionalEntities.map(n=>n.id),
 ...regionalRelations.flatMap(e=>[e.from,e.to]),
 ...connectionRelations.flatMap(e=>[e.from,e.to]),
 ...continuityRelations.flatMap(e=>[e.from,e.to]),
 ...Object.values(readingSelection).flat(),
 ...Object.keys(entryArticles),
 ...[...Object.values(entryArticles).flat(),...featureArticle.flatMap(section=>section.paragraphs)]
  .flatMap(paragraph=>passageParts(paragraph).flatMap(part=>typeof part==="string"?[]:[part.id])),
 ...readingRelations.flatMap(e=>[e.from,e.to]),
 ...bridgePairs.slice(0,20).flatMap(([, ,from,to])=>[from,to]),
 "author:soseki","work:kusamakura","work:soseki:我是猫",
 "work:kawabata-lecture","work:tales-of-ise","work:kokinshu","work:dogen-seasons",
 "work:catalog:akutagawa","work:catalog:research_4","work:catalog:research_17","work:aozora-179",
 "work:catalog:research_8","translation:aozora:61341","work:poe-usher",
 "work:poe-gold-bug","work:poe-rue-morgue","work:book-of-tea",
 "work:pg:27166","work:lu-xun-home","translation:aozora:43019",
 "work:aozora-43555","work:aozora-55891","work:quiroga:feather-pillow",
 "work:gim-manjung:nine-cloud-dream","work:kim-sowol:azaleas","work:cts:greek:tlg0012.tlg001",
 "work:keats:nightingale","work:pg:18166","work:pg:1045",
 "work:lu-xun-aq","work:lu-xun-medicine","work:lu-xun-opera","work:pg:24042","work:pg:25242",
 "work:aozora-46343","work:aozora-49864","work:aozora-49865","work:aozora-782","work:aozora-794",
 "work:aozora-785","work:pg:24060",
]);

// Relationship selection is semantic. A source's URL may be a catalogue
// notice, while the resulting edge can still attest authorship or translation.
const readingTypes = new Set([
 "创作","传统署名","翻译","译自","选译收录","主要参考译本","作序","编纂","结集收录",
 "人物再现","题献","改编","引用","回应","赠阅","系列续篇","系列次序","阅读引介","推介发表","文学交往","指导阅读","论争文本","评论与推介","发文介入","请求复审","签署请愿","作品再现","所属套书",
 "自述亲近","引入","文学影响","接受","文学接受","翻译接受","文学史归类",
 "传承","先驱","流派关联","反拨","流派支系","承接与改造","推动","纲领文本",
 "举例","形式借鉴","审美对照","同代并行","小说举例","理论阐述","诗歌革新","小说革新","形式关联",
]);
const genreStars = new Set(["thought:haiku","thought:pansori"]);
const curatedEvents = new Set(readingEntities.filter(n=>n.kind==="事件").map(n=>n.id));
const nodeById = new Map(entities.map(n=>[n.id,n]));
const available = (id:string) => {
 const kind = nodeById.get(id)?.kind;
 return kind==="作品"||kind==="译本"||kind==="作家"||kind==="流派"&&id!=="school:caodong"||
  genreStars.has(id)||curatedEvents.has(id);
};
// Keep the original reading sample fixed. Additional primary texts,
// anthologies and translations must not implicitly enroll more works.
const supplement = new Set(documented);
const substantive = relations.filter(e=>{
 if(supplement.has(e))return false;
 const citation = sourcesById.get(e.source);
 return available(e.from)&&available(e.to)&&
  (readingTypes.has(e.type)||e.type==="参与"&&(curatedEvents.has(e.to)||e.source.startsWith("movement:")))&&
  !e.status.includes("待复核")&&e.evidence.trim()&&citation?.url.startsWith("https://")&&(e.locator||citation.locator);
});

for(const e of substantive){
 if(e.source.startsWith("french-current:")||e.source.startsWith("movement:")){
  priority.add(e.from);
  priority.add(e.to);
 }
 // Include the short work inside a selected collection when it connects to an explicitly chosen translation.
 if(e.type==="译自"&&priority.has(e.from))priority.add(e.to);
}
// Follow reading-relevant translations of the selected originals, and bring in
// their credited people. Do not expand from people into their full catalogue.
for(const e of substantive){
 if(e.type==="译自"&&priority.has(e.to))priority.add(e.from);
}
for(const e of substantive){
 if(["创作","传统署名","翻译","编纂"].includes(e.type)&&priority.has(e.to))priority.add(e.from);
}
const related = new Map<string,typeof relations[number]>();
for(const e of substantive){
 if(!priority.has(e.from)||!priority.has(e.to))continue;
 const key=JSON.stringify([e.from,e.to,e.type]);
 const previous=related.get(key);
 // Prefer the hand-written explanation over a repeated generic catalogue credit.
 if(!previous||previous.review!=="source-checked"&&e.review==="source-checked")related.set(key,e);
}
const originalStars = new Set([...related.values()].flatMap(e=>[e.from,e.to]));
// Add only the specific records supported by the new documents. Do not
// follow an additional author into the rest of their catalogue.
for(const e of documented){
 const citation=sourcesById.get(e.source);
 const key=relationKey(e);
 if(e.review!=="source-checked" || !e.locator?.trim() || !e.evidence.trim() ||
    !citation?.url.startsWith("https://") || !nodeById.has(e.from) || !nodeById.has(e.to) ||
    e.from===e.to || related.has(key)) throw Error("增补关系缺失依据或与既有关系重复 "+key);
 related.set(key,e);
}
export const mainnetEdges=[...related.values()];
const connected=new Set(mainnetEdges.flatMap(e=>[e.from,e.to]));
const displayNames=new Map([
 ...regionalNames,
 ["author:aozora-1850","巴尔扎克"],["work:aozora-57353","高老头"],["author:aozora-1066","安布罗斯·比尔斯"],
 ["work:aozora-57340","奇卡莫加"],
 ["author:pg:Darío, Rubén","鲁文·达里奥"],["author:bibacme:A101","埃米利奥·拉瓦萨"],
 ["work:pg:50341","生命与希望之歌"],["work:bibacme:W223","暴动"],["work:bibacme:W224","大学问"],
 ["work:bibacme:W225","第四权力"],["work:bibacme:W226","假币"],
 ["author:aozora-119","中岛敦"],["author:aozora-64","樋口一叶"],["author:aozora-9","阿瑟·柯南·道尔"],
 ["author:bibacme:A370","赫特鲁迪斯·戈麦斯·德·阿韦亚内达"],["work:bibacme:W936","萨布"],
 ["work:aozora-43760","鹿舞的由来"],["work:aozora-43753","狼森、笊森和盗森"],
 ["work:aozora-466","奥茨贝尔与象"],["work:aozora-462","风之又三郎"],["work:aozora-470","大提琴手高修"],
 ["author:aozora-332","奥斯卡·王尔德"],["work:aozora-2232","快乐王子"],["work:aozora-2233","自私的巨人"],["author:nobel:645","巴勃罗·聂鲁达"],["author:nobel:615","加夫列拉·米斯特拉尔"],
]);
export const mainnetNodes=entities.filter(n=>connected.has(n.id)).map(n=>{
 if(n.kind==="作品"&&!originalStars.has(n.id))return {...n,referenceOnly:true};
 const name=displayNames.get(n.id);
 const metadata=name?{...n,name,alias:[n.name,n.alias].filter(Boolean).join(" · ")}:n;
 return connectedSeriesParts.has(n.id)?{...metadata,genre:"系列分部"}:metadata;
});
export const mainnetSelection=measureSelectedWorks(mainnetNodes,mainnetEdges).summary;
const mainnetBridges=bridgePairs.filter(([, ,from,to,type])=>related.has(JSON.stringify([from,to,type])));
const exchange=exchangeIndex(mainnetNodes,mainnetEdges,mainnetBridges,sources);
const languageMemberships = [
 ...languageTrails.flatMap(trail=>trail.stops.map(([id])=>[id,trail.language] as const)),
 ...mainnetEdges.flatMap(e=>{
  if(supplement.has(e)&&!["创作","传统署名","翻译"].includes(e.type))return [];
  const right = nodeById.get(e.to);
  const language = right?.originalLanguage??right?.versionLanguage??right?.language;
  return language&&language!=="und"&&nodeById.get(e.from)?.kind==="作家"?[[e.from,language] as const]:[];
 }),
];
export const queryCatalogStars=createStarIndex(entities,relations,sources);
const queryMainnet=createStarIndex(mainnetNodes,mainnetEdges,sources,mainnetBridges,languageMemberships);
const hiddenEvidence=new Map<string,typeof relations>();
const primaryRecords=new Set(mainnetEdges);
const bookTypes=new Set(["版本收录","译本版本","数字化底本","版本依据","底本出版","出版","数字版发行","出版地","获奖"]);
for(const edge of relations){
 if(primaryRecords.has(edge)||!bookTypes.has(edge.type))continue;
 for(const id of new Set([edge.from,edge.to])){
  if(!connected.has(id))continue;
  const records=hiddenEvidence.get(id)??[];
  records.push(edge);
  hiddenEvidence.set(id,records);
 }
}
export function queryStars(q:URLSearchParams){
 if(q.get("scope")==="catalog")return queryCatalogStars(q);
 if(q.get("stars")==="exchange"){
  const {total,records,exchangeTypes}=exchange.query(q,starPageSize);
  return {total,exchangeTypes,edges:records.map(({edge,from})=>({...withEvidence(edge),fromLanguage:from}))};
 }
 if(q.get("stars")==="evidence"){
  const id=q.get("id")??"";
  if(!connected.has(id))throw Error("主网实体不存在");
  const page=Number(q.get("page")??0);
  if(!Number.isSafeInteger(page)||page<0||page>100000)throw Error("页码无效");
  const records=hiddenEvidence.get(id)??[];
  return {total:records.length,edges:records.slice(page*12,page*12+12).map(withEvidence)};
 }
 const result=queryMainnet(q);
 const mode=q.get("stars");
 const paragraphs=mode==="overview"?featureArticle.flatMap(section=>section.paragraphs):
  mode==="local"?entryArticles[q.get("id")??""]:undefined;
 if(!paragraphs)return result;
 const ids=new Set(paragraphs.flatMap(paragraph=>paragraph.sources));
 const articleSources=Object.fromEntries([...ids].map(id=>[id,sourcesById.get(id)!]));
 return {...result,articleSources,...(mode==="overview"?{selection:mainnetSelection,exchangeTotal:exchange.total,exchangeTypes:exchange.exchangeTypes}:{})};
}
