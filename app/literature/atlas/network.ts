import {additions,documents,documented,documentedTypes} from "./documented-links.ts";
import {continuityEntities,continuityRelations,continuitySources} from "./reading-continuity.ts";
import {connectionEntities,connectionRelations,connectionSources} from "./reading-connections.ts";
import {regionalEntities,regionalRelations,regionalSources} from "./reading-regions.ts";
import {expansionEntities,expansionRelations,expansionSources} from "./reading-expansion.ts";
import {keatsPublication} from "./keats-publication.ts";
import {saritBatches} from "./sarit-batches.ts";
import {bilaraBatches} from "./bilara-batches.ts";
import {perseusBatches} from "./perseus-batches.ts";
import {locatedTranslationBatches} from "./located-translations.ts";
import {readingEntities,readingRelations,readingSources} from "./mainnet-reading.ts";
import {frenchEntities,frenchRelations,frenchSources} from "./french-currents.ts";
import {expandedLiteratureBatches} from "./expanded-literature-batches.ts";
import {classicalBatches} from "./classical-batches.ts";
import {primaryLanguageBatches} from "./primary-language-batches.ts";
import {eltecBatches} from "./eltec-batches.ts";
import {aozoraBatches} from "./aozora-batches.ts";
import {importCatalog} from "./catalog-import.ts";
import {editionBatches} from "./edition-batches.ts";
import {additionalTrailSources,languageTrails,readingThemes} from "./language-trails.ts";
import {movementEntities,movementRelations,movementSources} from "./movements.ts";
import {nobelLiteratureRecords} from "./nobel-literature-data.ts";
import {atlasAuthors,atlasPlaces,atlasEvents,atlasSources} from "./data.ts";
import {transmissionEntities,transmissionRelations,transmissionRoutes,transmissionSources,comparisonNotes} from "./transmission-data.ts";
import {catalogWorks,authorAliases,identityForMaterial,readerHref} from "./identity.ts";
export type Kind="译本"|"版本"|"作家"|"作品"|"人物"|"地点"|"思想"|"事件"|"流派"|"机构";
export type Entity={id:string;name:string;kind:Kind;alias:string;country:string;workId?:string;language?:string;genre?:string;region?:string;originalLanguage?:string;versionLanguage?:string;referenceOnly?:boolean};
export type Source={id:string;title:string;publisher:string;editor:string;year:string;language:string;url:string;locator:string;note:string;origin?:string;version?:string;accessedAt?:string|null;license?:string;licenseUrl?:string};
export type Relation={from:string;to:string;type:string;source:string;evidence:string;year?:number;status:string;locator?:string;referenceUrl?:string;review?:"source-checked"};
export const entities:Entity[]=[];
export const relations:Relation[]=[];
export const sources:Source[]=atlasSources.map(s=>({...s,locator:s.note,language:"见原资料",year:"未载",editor:s.publisher}));
export const definitions:Record<string,string>={底本出版:"书目登记的版本出版者",数字版发行:"书目登记的数字版本发行者",版本依据:"电子版本注明采用的纸本",出版地:"版次书目注明的出版地",译本版本:"出版目录定位到此作品的外语版本",结集收录:"单篇作品载在已有作品集",数字化底本:"电子版本录入所采用的具体印本",传统署名:"版本沿用的传统署名",译自:"该译本对应的原作",选译收录:"具名编选的译文选集收录这部原作的译文",主要参考译本:"出版说明明示该译本主要参考另一个译本",版本收录:"该版本收录的文本",创作:"作者创作作品",编纂:"书目确认的选编或编纂角色",翻译:"译者完成指定译本",改编:"以已有作品为基础创作新作",师承:"文献记载的直接教习",交往:"有记录的人际接触",论争:"针对明确议题的公开争论",思想影响:"有传播与接受证据的观念影响",文学影响:"有文献依据的文学接受",引用:"作品明确引用其他作品",参与:"参与事件或运动",发生地:"作品叙事空间",所属作品:"人物出现于作品",思想关联:"有来源的思想解读",经历地点:"作家在当地的经历",作序:"为指定版本撰写序言",出版:"机构出版指定版本",引入:"讲演或作品引述已有文本",回应:"后作明确回应前作",自述亲近:"作者明确表达思想或精神亲近",接受:"可查证的出版、阅读或传播记录",传承:"资料记载的思想或学派传承",反拨:"后起流派有依据地反对早期写作惯例",流派支系:"较广泛运动中的文学支系",承接与改造:"吸收并重新发展既有主张",翻译接受:"通过译作形成的文学接受",先驱:"文献辨认的先行者",流派关联:"资料支持的作家与流派关联",推动:"参与组织或发展某种文学实践",纲领文本:"公开提出流派主张的文本",举例:"资料用该作品说明流派特征",形式借鉴:"跨文本或传统的写作形式借鉴",文学接受:"有资料支持的阅读、致意或接受",审美对照:"资料所作的观念或表现对照",同代并行:"同时期并行活动的文学流派",导读节点:"和知 AI 所编语种阅读路线中的条目",主题对读:"面向阅读的主题对照",形式关联:"资料支持的作品与体裁关联",译本书目:"馆藏或出版目录记录的版本",获奖:"官方奖项档案记录的授予结果",目录署名:"站内文学目录所登记的署名",
 论争文本:"在公开论争中发表的文本",评论与推介:"评论者介绍作品或作家",赠阅:"有资料记录的赠书或赠阅",
 发文介入:"通过公开发表的文字介入事件",请求复审:"请愿直接要求复审案件",签署请愿:"档案列明的请愿署名",
 作品再现:"作品中可定位的历史事件再现",所属套书:"书目明确收录该卷的套书",
 人物再现:"同一具名虚构人物在不同作品中出现",题献:"原作卷首将作品献给具名对象",系列续篇:"有文献支持的叙事承接",系列次序:"有书目依据的系列阅读次序",阅读引介:"导言或编者为读者介绍原作",推介发表:"创作者明确回忆或记录的发表推荐",
 文学交往:"有公开文献记录的实际来往",指导阅读:"资料记载的赠书、阅读启发或写作鼓励",
};
function node(id:string,name:string,kind:Kind,alias="",country=""){entities.push({id,name,kind,alias,country});}
function edge(from:string,to:string,type:string,source:string,evidence:string,year?:number,status="有资料支持，待复核"){relations.push({from,to,type,source,evidence,year,status});}
for(const p of atlasPlaces)node("place:"+p.id,p.name,"地点",p.localName,p.country);
for(const a of atlasAuthors){
 const id="author:"+a.id;node(id,a.name,"作家",a.originalName,atlasPlaces.find(p=>p.id===a.birthPlaceId)?.country);
 for(const l of a.locations)edge(id,"place:"+l.placeId,"经历地点",l.sourceId,l.role+" · "+l.note,l.startYear);
}
for(const e of atlasEvents){
 const author="author:"+e.authorId;node("event:"+e.id,e.title,"事件");
 edge(author,"event:"+e.id,"参与",e.sourceId,e.description,e.year);
 const work=e.kind==="work"&&!/创办|剧团/.test(e.title)&&e.title.match(/《([^》]+)》/);
 if(work){const id="work:"+e.authorId+":"+work[1];if(!entities.some(n=>n.id===id))node(id,work[1],"作品");edge(author,id,"创作",e.sourceId,e.title+" · "+e.description,e.year);}
}
sources.push({id:"song-offerings",title:"Gitanjali (Song Offerings)",publisher:"Macmillan",editor:"Rabindranath Tagore；序 W. B. Yeats",year:"1913",language:"en",url:"https://en.wikisource.org/wiki/Gitanjali",note:"题名页与前版说明",locator:"Title page / edition notice"});
node("author:tagore","泰戈尔","作家","Rabindranath Tagore","印度");node("author:yeats","叶芝","作家","W. B. Yeats","爱尔兰");
node("work:song-offerings","吉檀迦利（英语选译本）","作品","Gitanjali Song Offerings");
node("org:india-society","印度学会","机构","India Society","英国");
edge("author:tagore","work:song-offerings","翻译","song-offerings","made by the author",1912,"题名页证实");
edge("author:yeats","work:song-offerings","作序","song-offerings","with an introduction by W. B. Yeats",1912,"题名页证实");
edge("org:india-society","work:song-offerings","出版","song-offerings","Formerly issued (1912) in a limited Edition by the India Society",1912,"版本说明证实");
entities.push(...transmissionEntities);
relations.push(...transmissionRelations);
sources.push(...transmissionSources);
const byId=new Map(entities.map(n=>[n.id,n]));
function mergeCatalogEntity(entity:Entity){
 const known=byId.get(entity.id);
 if(!known){byId.set(entity.id,entity);entities.push(entity);return;}
 const aliases=new Set([known.alias,entity.alias,entity.name].filter(name=>name&&name!==known.name));
 known.alias=Array.from(aliases).join(" · ");
 known.workId??=entity.workId;
 known.language??=entity.language;
 known.originalLanguage??=entity.originalLanguage;
 known.versionLanguage??=entity.versionLanguage;
 known.genre??=entity.genre;
 known.region??=entity.region;
}
for(const {work,id,authorId} of catalogWorks){
 mergeCatalogEntity({id,name:work.title,alias:work.originalTitle??"",kind:"作品",country:"",workId:work.id,language:work.languageId});
 if(!authorId)continue;
 mergeCatalogEntity({id:authorId,name:work.author,alias:[work.originalAuthor,authorAliases[authorId]].filter(Boolean).join(" · "),kind:"作家",country:"",language:work.languageId});
 if(relations.some(edge=>edge.from===authorId&&edge.to===id&&edge.type==="创作"))continue;
 const sourceId="catalog:"+work.id;
 sources.push({id:sourceId,title:work.title+" · 和知 AI 研习资料",publisher:"和知 AI",editor:work.author,year:"未记录",language:work.languageId??"und",url:readerHref(work.id),locator:"条目署名",note:work.sourceName,origin:work.source,version:"catalog:"+work.id,accessedAt:null});
 edge(authorId,id,"目录署名",sourceId,work.author+" · "+work.title,undefined,"目录元数据，待对照原始出处");
}
for(const entity of movementEntities)mergeCatalogEntity(entity);
relations.push(...movementRelations);
sources.push(...movementSources,...frenchSources);
for(const entity of frenchEntities)mergeCatalogEntity(entity);
relations.push(...frenchRelations);
const knownNobelAuthors: Record<string,string> = {
 "583":"author:tagore", "593":"author:yeats", "602":"author:catalog:world_de-buddenbrooks",
 "620":"author:faulkner", "628":"author:catalog:world_fr-etranger",
 "639":"author:catalog:world_he-agnon", "642":"author:kawabata",
 "659":"author:garcia-marquez", "671":"author:oe", "880":"author:mo-yan",
};
const nobelYears=new Set<number>();
for(const [year,laureateId,officialName] of nobelLiteratureRecords){
 const authorId=knownNobelAuthors[laureateId]??"author:nobel:"+laureateId;
 const eventId="event:nobel-literature:"+year;
 const sourceId="nobel-literature:"+year;
 mergeCatalogEntity({id:authorId,name:officialName,kind:"作家",alias:officialName,country:""});
 if(!nobelYears.has(year)){
  nobelYears.add(year);
  mergeCatalogEntity({id:eventId,name:year+" 年诺贝尔文学奖",kind:"事件",alias:"Nobel Prize in Literature "+year,country:""});
  sources.push({id:sourceId,title:year+" 年诺贝尔文学奖",publisher:"Nobel Prize Outreach",editor:"Nobel Prize Outreach",year:String(year),language:"en",url:"https://www.nobelprize.org/prizes/literature/"+year+"/summary/",locator:"该年度奖项汇总页，获奖者名单",note:"同年共同获奖者连接到同一个年度事件。"});
 }
 const detail=laureateId==="637"?"萨特拒绝领奖。":laureateId==="629"?"帕斯捷尔纳克最初接受，后来拒绝领奖。":"";
 edge(authorId,eventId,"获奖",sourceId,"诺贝尔奖官方档案将 "+officialName+" 列为该年度文学奖获奖者。"+detail,year,"官方奖项档案");
}
for(const [id,name,alias,kind,language] of [
 ["work:cairo-trilogy","开罗三部曲","Cairo Trilogy", "作品","ar"],
 ["thought:pansori","盘索里（韩语说唱）","판소리 Pansori","思想","ko"],
 ["work:pali-dhammapada","法句经（巴利本）","Dhammapada","作品","pi"],
 ["work:soz-e-watan","祖国之痛（Soz-e-Watan）","Soz-e-Watan","作品","ur"],
 ["work:nights-english-2021","《一千零一夜》英语注释本（2021）","The Annotated Arabian Nights","作品","en"],
 ["work:han-vegetarian","素食者","채식주의자 The Vegetarian","作品","ko"],
] as const)mergeCatalogEntity({id,name,alias,kind,language,country:""});
for(const [id,title,publisher,url,locator] of additionalTrailSources)
 sources.push({id:"trail-source:"+id,title,publisher,url,locator,editor:publisher,language:"见原资料",year:"未载",note:"语种导读使用的出处。"});
for(const [from,to,type,source,evidence] of [
 ["author:nobel:665","work:cairo-trilogy","创作","cairo","档案将《开罗三部曲》列为马哈福兹作品，并讨论它的家庭与城市背景。"],
 ["thought:pansori","work:catalog:world_ko-chunhyang","形式关联","chunhyang","韩国学中央研究院在盘索里曲目中介绍春香歌。图谱关联的是这一故事传统。"],
 ["author:catalog:world_hi-godan","work:soz-e-watan","创作","soz","所录乌尔都语短篇集署名普列姆昌德。"],
 ["author:catalog:world_hi-godan","work:catalog:world_hi-godan","创作","premchand","作者介绍讨论普列姆昌德在印地语和乌尔都语中的写作，以及《戈丹》的乡村题材。"],
 ["work:catalog:world_ar-nights","work:nights-english-2021","译本书目","nights","馆藏目录登记了 2021 年出版的英语注释译本。"],
 ["author:nobel:1042","work:han-vegetarian","创作","han","官方书目记录韩江的韩文原作和英语译本。"],
] as const)edge(from,to,type,"trail-source:"+source,evidence,undefined,"书目或机构资料支持");

function addReadingHub(id:string,title:string,origin:string){
 mergeCatalogEntity({id,name:title,alias:"",country:"",kind:"思想"});
 sources.push({id,title,publisher:"和知 AI",editor:"导读编目",year:"未载",language:"zh",url:"/literature?"+new URLSearchParams({entity:id})+"#relations",locator:"语种脉络与主题导读",note:origin});
}
for(const trail of languageTrails){
 const id="guide:language:"+trail.language;
 addReadingHub(id,trail.label+"文学脉络","按所选作家、作品与流派编排的导读。");
 for(const [work,context] of trail.stops){
  const source=work==="work:pali-dhammapada"?"trail-source:pali":work==="thought:pansori"?"trail-source:pansori":id;
  edge(id,work,"导读节点",source,context,undefined,"编目导读");
 }
}
for(const [id,label,items] of readingThemes){
 const key="guide:theme:"+id;
 addReadingHub(key,label,"主题对读依据体裁或文本议题建立。");
 for(const work of items)edge(key,work,"主题对读",key,"可与本主题中的其他语种或体裁并读。",undefined,"编辑对读");
}

const catalog=importCatalog([...editionBatches,...aozoraBatches,...eltecBatches,...primaryLanguageBatches,...expandedLiteratureBatches,...classicalBatches,...locatedTranslationBatches,...perseusBatches,...bilaraBatches,...saritBatches,keatsPublication]);
for(const n of catalog.entities)mergeCatalogEntity(n);
relations.push(...catalog.relations);
sources.push(...catalog.sources);
// Preserve legacy public IDs and reader links when clarifying bibliographic level.
for(const [id,kind] of [["work:song-offerings","译本"],["work:nights-english-2021","版本"]] as const){
 const n=byId.get(id)!;n.kind=kind;n.versionLanguage="en";n.language="en";
}
const shakuntala=byId.get("work:catalog:world_sa-shakuntala");
if(shakuntala){shakuntala.language="sa";shakuntala.originalLanguage="sa";}
for(const n of [...readingEntities,...expansionEntities,...regionalEntities,...connectionEntities,...continuityEntities])mergeCatalogEntity(n);
relations.push(...readingRelations,...expansionRelations,...regionalRelations,...connectionRelations,...continuityRelations);
sources.push(...readingSources,...expansionSources,...regionalSources,...connectionSources,...continuitySources);
for(const n of additions)mergeCatalogEntity(n);
relations.push(...documented);
sources.push(...documents);
Object.assign(definitions,documentedTypes);
for(const n of entities)if(n.kind==="作品"&&n.language)n.originalLanguage??=n.language;

export const domainEntity=(id:string)=>byId.get(id);
export function queryNetwork(q:URLSearchParams){
 if(q.has("work")){const match=identityForMaterial(q.get("work")!);if(!match)throw Error("作品不存在");return {work:byId.get(match.id),author:match.authorId?byId.get(match.authorId):null};}
 if(q.has("transmission"))return queryTransmission(q);
 const lookup=q.get("search");
 if(lookup!==null){const needle=lookup.normalize("NFKC").toLowerCase(),hits=entities.filter(n=>(n.name+" "+n.alias).normalize("NFKC").toLowerCase().includes(needle)&&(!q.get("country")||n.country===q.get("country")));const page=Math.max(0,Number(q.get("page"))||0);return {nodes:hits.slice(page*30,page*30+30),total:hits.length};}
 const start=q.get("id")||"author:tagore",end=q.get("target");
 if(!byId.has(start)||end&&!byId.has(end))throw Error("实体不存在");
 if(["recordTo","recordType","recordSource","recordYear"].some(k=>q.has(k))){
   if(["id","recordTo","recordType","recordSource","recordYear"].some(k=>q.getAll(k).length!==1))throw Error("记录标识不完整")
   const found=relations.filter(e=>e.from===start&&e.to===q.get("recordTo")&&e.type===q.get("recordType")&&
     e.source===q.get("recordSource")&&String(e.year??"unknown")===q.get("recordYear"))
   if(found.length!==1)throw Error("记录不存在或无法唯一确认")
   return {focus:byId.get(start),total:1,edges:found.map(withEvidence)}
 }
 const type=q.get("type"),direction=q.get("direction")||"both"
 if(!["both","out","in"].includes(direction))throw Error("方向无效")
 const edges=relations.filter(e=>(!type||type===e.type)&&(!q.get("since")||e.year!==undefined&&e.year>=Number(q.get("since"))))
 const eligible=(e:Relation,id:string)=>direction!=="in"&&e.from===id||direction!=="out"&&e.to===id
 const found=end?[]:edges.filter(e=>eligible(e,start))
 let path:Relation[]=[]
 if(end){
   // Preserve catalogue order for equal-length paths, even when reversed.
   const adjacent=new Map<string,Relation[]>()
   function add(id:string,edge:Relation) {
     const list=adjacent.get(id)??[]
     list.push(edge)
     adjacent.set(id,list)
   }
   for(const edge of edges){
     if((edge.type==="主题对读"||edge.type==="导读节点")&&!start.startsWith("guide:")&&!end.startsWith("guide:")&&type!==edge.type)continue
     if(direction!=="in")add(edge.from,edge)
     if(direction!=="out")add(edge.to,edge)
   }
   const seen=new Set([start]),queue=[{id:start,path:[] as Relation[]}]
   for(let i=0;i<queue.length;i++){
     const cur=queue[i]
     if(cur.id===end){path=cur.path;break}
     if(cur.path.length>=6)continue
     for(const e of adjacent.get(cur.id)??[]){
       const next=e.from===cur.id?e.to:e.from
       if(!seen.has(next)){seen.add(next);queue.push({id:next,path:[...cur.path,e]})}
     }
   }
 }
 const offset=Math.max(0,Number(q.get("page"))||0)*20;
 const selected=end?path:found.slice(offset,offset+20);
 return {focus:byId.get(start),...(end?{destination:byId.get(end)}:{}),total:end?path.length:found.length,edges:selected.map(withEvidence)};
}

export const sourcesById=new Map(sources.map(source=>[source.id,source]));
export function withEvidence(relation:Relation){
 return {...relation,left:byId.get(relation.from)!,right:byId.get(relation.to)!,definition:definitions[relation.type],citation:{...sourcesById.get(relation.source)!,version:sourcesById.get(relation.source)?.version??null,accessedAt:sourcesById.get(relation.source)?.accessedAt??null}};
}
function queryTransmission(q:URLSearchParams){
 const route=transmissionRoutes.find(r=>r.id===(q.get("transmission")||transmissionRoutes[0].id));
 if(!route)throw Error("传播路径不存在");
 const ids=q.getAll("compare");
 if(ids.length>3||new Set(ids).size!==ids.length||ids.some(id=>!Object.hasOwn(comparisonNotes,id)))throw Error("对照选项无效");
 const selected=ids.map(id=>({entity:byId.get(id)!,...comparisonNotes[id],citation:sourcesById.get(comparisonNotes[id].source)!}));
 return {
   catalog:transmissionRoutes.map(({id,title})=>({id,title})),
   route:{...route,steps:route.steps.map(step=>{
     const relation=relations.find(r=>r.from===step.from&&r.to===step.to);
     if(!relation)throw Error("传播记录缺少证据");
     return {...step,...withEvidence(relation)};
   })},
   options:Object.keys(comparisonNotes).map(id=>byId.get(id)!),
   selected,
   commonThemes:selected.length>=2?selected[0].themes.filter(theme=>selected.every(item=>item.themes.includes(theme))):[],
   documentedLinks:relations.filter(r=>ids.includes(r.from)&&ids.includes(r.to)).map(withEvidence),
 };
}
