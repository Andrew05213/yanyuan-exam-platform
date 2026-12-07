import assert from "node:assert/strict";
import {entities,relations,sources} from "../app/literature/atlas/network.ts";
import {queryStars} from "../app/literature/atlas/star-domain.ts";
import {bridgePairs} from "../app/literature/atlas/star-index.ts";
const tally=values=>Object.fromEntries([...Map.groupBy(values,x=>x)].map(([k,v])=>[k,v.length]));
const authorshipIds=new Set(relations.filter(e=>e.type==="创作"||e.type==="传统署名").map(e=>e.from));
const translatorIds=new Set(relations.filter(e=>e.type==="翻译").map(e=>e.from));
const isEditorial=e=>["导读节点","主题对读"].includes(e.type);
const isPending=e=>e.type==="目录署名"||e.status.includes("待复核");
const eligible=relations.filter(e=>!isEditorial(e)&&!isPending(e));
const uniqueRelations=new Set(eligible.map(e=>JSON.stringify([e.from,e.to,e.type])));
const editions=new Set(["work:song-offerings","work:nights-english-2021"]);
console.log(JSON.stringify({
 entities:entities.length,authorNodesWithAuthorship:authorshipIds.size,translatorNodesWithCredit:translatorIds.size,
 dualRoles:[...authorshipIds].filter(id=>translatorIds.has(id)).length,
 eligibleRelations:uniqueRelations.size,additionalEvidenceRecords:eligible.length-uniqueRelations.size,
 editorialRelations:relations.filter(isEditorial).length,pendingRelations:relations.filter(isPending).length,
 byKind:tally(entities.map(n=>n.kind)),relations:relations.length,sources:sources.length,
 originalLanguage:tally(entities.filter(n=>n.kind==="作品"&&!editions.has(n.id)).map(n=>n.language??"und")),
 versionLanguages:tally(entities.filter(n=>n.kind==="译本"||n.kind==="版本").map(n=>n.versionLanguage??"und")),byEvidenceStatus:tally(relations.map(e=>e.status)),
 explicitlyIdentifiedBridges:bridgePairs.length
},null,2));
const query=p=>queryStars(new URLSearchParams(p));
const path=(id,target)=>query({stars:"path",id,target}).edges;
assert.deepEqual(path("author:tagore","author:yeats").map(e=>e.type),["翻译","作序"]);
assert.deepEqual(path("author:kawabata","work:everlasting-sorrow").map(e=>e.type),["自述亲近","文学影响"]);
assert.equal(query({stars:"search",q:"Soseki"}).nodes[0].id,"author:soseki");
assert.ok(query({stars:"search",lang:"ja",kind:"作品"}).nodes.length<=12);
assert.deepEqual(path("work:catalog:world_en-hamlet","work:catalog:world_sa-shakuntala"),[]);
assert.throws(()=>query({stars:"search",page:"Infinity"}));
for(const b of query({stars:"overview"}).bridges)assert.ok(b.edge.citation.locator&&b.edge.citation.url);


const home=path("work:lu-xun-home","edition:aozora:59433");
assert.deepEqual(home.map(e=>e.type),["译自","版本收录"]);
assert.equal(home[0].left.id,"translation:aozora:59433");
assert.equal(home[0].citation.license,"CC BY 4.0（书目卡元数据）");
assert.equal(query({stars:"local",id:"work:lu-xun-home"}).edges.filter(e=>e.type==="译自").length,2);
assert.equal(query({stars:"local",id:"work:poe-rue-morgue"}).edges.filter(e=>e.type==="译自").length,2);
assert.equal(query({stars:"local",id:"author:catalog:research_13"}).edges.filter(e=>e.to==="translation:aozora:2076").length,1);
assert.equal(query({stars:"search",q:"岡倉天心"}).nodes[0].id,"author:okakura-kakuzo");
assert.equal(query({stars:"local",id:"work:catalog:research_17"}).focus.workId,"research_17");
const goldBug=path("work:poe-gold-bug","edition:aozora:2525");
assert.deepEqual(goldBug.map(e=>e.type),["译自","版本收录"]);
assert.equal(goldBug[0].right.originalLanguage,"en");
assert.equal(goldBug[0].left.versionLanguage,"ja");
assert.equal(goldBug[0].citation.url,"https://www.aozora.gr.jp/cards/000094/card2525.html");
assert.equal(query({stars:"search",q:"The Gold-Bug",kind:"作品"}).nodes[0].id,"work:poe-gold-bug");
assert.equal(query({stars:"search",q:"こがねむし",kind:"译本"}).nodes[0].id,"translation:aozora:2525");
assert.equal(query({stars:"local",id:"translation:aozora:2525",type:"翻译"}).edges[0].left.id,"author:aozora-95");
const goldDigital=query({stars:"local",id:"edition:aozora:2525",type:"数字化底本"}).edges;
assert.equal(goldDigital.length,1);
assert.match(goldDigital[0].right.name,/黒猫・黄金虫.*93刷/);
const printEdges=query({stars:"local",id:goldDigital[0].right.id}).edges;
assert.equal(printEdges.filter(e=>e.type==="底本出版").length,1);
assert.equal(printEdges.find(e=>e.type==="底本出版").left.name,"新潮社");
assert.ok(printEdges.some(e=>e.type==="版本收录"&&e.to==="translation:aozora:2525"));
for(const [id,card,language] of [
 ["work:aozora-43555",43555,"fr"],
 ["work:aozora-55891",55891,"de"],
]){
 const edges=path(id,"edition:aozora:"+card);
 assert.deepEqual(edges.map(e=>e.type),["译自","版本收录"]);
 assert.equal(edges[0].right.originalLanguage,language);
 assert.equal(edges[0].left.versionLanguage,"ja");
 assert.ok(edges[0].citation.url.endsWith("card"+card+".html"));
}
assert.equal(query({stars:"search",q:"Die Verwandlung",kind:"作品"}).nodes[0].id,"work:catalog:world_de-metamorphosis");
const bovary=path("work:catalog:world_fr-madame","edition:oclc:75417085");
assert.deepEqual(bovary.map(e=>e.type),["译本版本"]);
assert.equal(bovary[0].left.versionLanguage,"de");
assert.equal(bovary[0].referenceUrl,"https://search.worldcat.org/oclc/75417085");
assert.ok(bovary[0].citation.url.endsWith("/ELTeC-fra_translations.tsv"));
assert.equal(query({stars:"local",id:"work:catalog:world_fr-madame"}).focus.workId,"world_fr-madame");
const frenchPrint=query({stars:"local",id:"edition:eltec:FRA01501:printSource"}).edges;
assert.ok(frenchPrint.some(e=>e.type==="底本出版"&&e.left.name==="Calmann-Lévy"));
assert.ok(frenchPrint.some(e=>e.type==="出版地"&&e.right.name==="巴黎"));
assert.ok(entities.filter(n=>n.kind==="作品").length>=600,"B original work milestone");
assert.ok(uniqueRelations.size>=4500,"B evidenced relation milestone");
assert.ok(relations.every(e=>e.status!=="合成压测记录"),"production catalog excludes synthetic relations");
assert.equal(query({stars:"search",q:"Alice's Adventures in Wonderland",kind:"作品"}).nodes[0].id,"work:aozora-57320");
const english=query({stars:"local",id:"edition:eltec:ENG18630"}).edges;
assert.ok(english.some(e=>e.type==="数字化底本"&&e.referenceUrl?.includes("13461-h.htm")));
assert.ok(english.some(e=>e.type==="数字版发行"&&e.left.name==="Zenodo.org"));
const xun=path("work:pg:27166","edition:aozora:43019");
assert.deepEqual(xun.map(e=>e.type),["结集收录","译自","版本收录"]);
assert.ok(xun[1].left.name.includes("井上紅梅"));
const feather=path("work:quiroga:feather-pillow","edition:isbn:9780292715417");
assert.deepEqual(feather.map(e=>e.type),["译自","版本收录"]);
assert.ok(query({stars:"local",id:feather[0].left.id,type:"翻译"}).edges.some(e=>e.left.name==="Margaret Sayers Peden"));
assert.equal(query({stars:"search",q:"Lucía Jerez",kind:"作品"}).nodes[0].id,"work:pg:18166");
assert.equal(query({stars:"local",id:"work:catalog:world_zh-honglou"}).focus.workId,"world_zh-honglou");
assert.ok(query({stars:"search",q:"拉丁美洲 墨西哥 小说",lang:"es",kind:"作品"}).total>=30);

for(const [work,id,language] of [
 ["work:pali-dhammapada","2017","pi"],["work:classical:poetics","1974","grc"],
 ["work:catalog:world_sa-shakuntala","16659","sa"],["work:classical:guide","73584","jrb"],
 ["work:catalog:world_ar-nights","34206","ar"],["work:pg:1045","25694","en"],
]){
 const edges=path(work,"edition:classical:pg:"+id);
 assert.deepEqual(edges.map(e=>e.type),["译自","版本收录"]);
 assert.equal(edges[0].right.originalLanguage,language);
 assert.ok(edges[0].citation.url.endsWith("/"+id));
}
assert.deepEqual(path("edition:loc:2021667527","translation:guide:ibn-tibbon").map(e=>e.type),["版本收录","译自"]);
assert.equal(query({stars:"local",id:"translation:guide:ibn-tibbon"}).focus.versionLanguage,"he");
assert.equal(query({stars:"local",id:"work:catalog:world_sa-shakuntala"}).focus.workId,"world_sa-shakuntala");
for(const lang of ["sa","pi","sa-pi"])assert.ok(query({stars:"cluster",lang}).total>0);
for(const [id,author] of [
 ["romanticism","author:hugo"],["naturalism","author:zola"],["decadence","author:huysmans"],
 ["existentialism","author:nobel:637"],["modernism","author:apollinaire"],
]){
 const edges=path("school:french-"+id,author);
 assert.equal(edges.length,2);
 assert.ok(edges.some(e=>e.status==="具出处的文学史分类"&&e.locator));
}
assert.deepEqual(path("edition:pg:25352","work:genji").map(e=>e.type),["版本收录","文学影响"]);
const imprint=relations.find(e=>e.source==="bibacme:imprint:E3"&&e.type==="出版地");
assert.ok(imprint?.locator.includes("#E3"));
assert.ok(query({stars:"local",id:imprint.from}).edges.some(e=>e.type==="底本出版"&&e.citation.url.includes("editions.xml#L")));
assert.ok(query({stars:"search",q:"拉丁美洲 十四行诗",kind:"作品",lang:"es"}).total>=100);
assert.ok(uniqueRelations.size>=7500,"7,500 distinct sourced relations");

assert.ok(uniqueRelations.size>10000,"more than 10,000 unique sourced facts");
for(const [lang,expected] of [["zh",136],["es",394]]){
 assert.equal(entities.filter(n=>n.kind==="作品"&&n.originalLanguage===lang).length,expected,"paused original-language batch");
}
for(const [work,translation,edition,language] of [
 ["work:catalog:world_ru-onegin","translation:located:pg:23997","edition:located:pg:23997","ru"],
 ["work:kim-sowol:azaleas","translation:located:cup:9780231139724","edition:located:cup:9780231139724","ko"],
 ["work:catalog:world_ko-chunhyang","translation:located:koreajournal:2020-179","edition:located:koreajournal:2020-179","ko"],
 ["work:cts:greek:tlg0012.tlg001","translation:cts:tlg0012.tlg001.perseus-eng3","edition:cts:tlg0012.tlg001.perseus-eng3","grc"],
 ["work:sarit:asvaghosa-buddhacarita","translation:located:abtexts:buddhacarita","edition:located:abtexts:buddhacarita","sa"],
]){
 const way=path(work,edition);
 assert.deepEqual(way.map(x=>x.type),["译自","版本收录"]);
 assert.equal(way[0].from,translation);
 assert.equal(way[0].right.originalLanguage,language);
 assert.ok(way[0].locator&&way[0].citation.url.startsWith("https://"));
}
const bilara=path("work:bilara:dn1","translation:bilara:scpub12:dn1");
assert.deepEqual(bilara.map(e=>e.type),["译自","主要参考译本"]);
assert.equal(bilara[0].left.versionLanguage,"en");
assert.equal(bilara[1].left.versionLanguage,"de");
assert.match(bilara[1].referenceUrl,/_publication\.json$/);
assert.ok(!relations.some(r=>r.from==="translation:bilara:scpub12:dn1"&&r.to==="work:bilara:dn1"));
assert.equal(query({stars:"local",id:"work:catalog:world_ru-onegin"}).focus.workId,"world_ru-onegin");
assert.equal(query({stars:"local",id:"work:catalog:world_ko-chunhyang"}).focus.workId,"world_ko-chunhyang");
assert.ok(path("work:keats:nightingale","edition:pg:23684").some(r=>r.type==="数字化底本"));
assert.deepEqual(path("school:french-modernism","translation:located:wesleyan:9780819512284").map(e=>e.type),["诗歌革新","译自"]);

const nineCloud=path("work:gim-manjung:nine-cloud-dream","edition:located:ltikorea:414250");
assert.deepEqual(nineCloud.map(e=>e.type),["译自","版本收录"]);
assert.equal(nineCloud[0].right.originalLanguage,"und");
assert.equal(nineCloud[0].left.versionLanguage,"ru");
assert.match(nineCloud[0].evidence,/底稿语种为韩语/);
assert.equal(query({stars:"local",id:nineCloud[0].from,type:"翻译"}).total,2);
assert.equal(query({stars:"search",q:"구운몽",kind:"作品"}).total,1);

for(const [language,count] of [["ru",30],["ko",15]]){
 assert.equal(entities.filter(n=>n.kind==="作品"&&n.originalLanguage===language).length,count);
}
assert.ok(uniqueRelations.size>=10248,"retain the existing eligible baseline");
for(const [work,edition,language,source] of [
 ["work:pushkin:queen-of-spades","edition:located:pg:23058","ru","/23058"],
 ["work:korean:sim-cheong","edition:located:ltikorea:413121-sim","ko","/413121"],
]){
 const edges=path(work,edition);
 assert.deepEqual(edges.map(e=>e.type),["译自","版本收录"]);
 assert.equal(edges[0].right.originalLanguage,language);
 assert.ok(edges[0].citation.url.endsWith(source));
}
assert.equal(path("work:pushkin:prophet","edition:located:pg:54991-monument").length,2);
