import assert from "node:assert/strict";
import {atlasAuthors,atlasEvents,atlasLanguages,atlasPlaces,atlasSources,atlasDataNotes} from "../app/literature/atlas/data.ts";
const unique=(rows,label)=>{const ids=rows.map(x=>x.id);assert.equal(new Set(ids).size,ids.length,label+" IDs unique");return new Set(ids);};
const authorIds=unique(atlasAuthors,"author"),placeIds=unique(atlasPlaces,"place"),sourceIds=unique(atlasSources,"source");unique(atlasEvents,"event");
assert.equal(atlasLanguages.length,7);
for(const language of atlasLanguages)assert.ok(atlasAuthors.filter(a=>a.language===language.id).length>=2,"each core language has at least two writers: "+language.id);
for(const p of atlasPlaces){assert.ok(Number.isFinite(p.lat)&&p.lat>=-90&&p.lat<=90);assert.ok(Number.isFinite(p.lon)&&p.lon>=-180&&p.lon<=180);assert.ok(p.note.length>0);}
for(const a of atlasAuthors){assert.ok(placeIds.has(a.birthPlaceId),a.id+" birth place");assert.ok(a.sourceIds.length>0&&a.sourceIds.every(id=>sourceIds.has(id)),a.id+" source refs");assert.ok(a.locations.length>0,a.id+" location history");for(const l of a.locations){assert.ok(placeIds.has(l.placeId),a.id+" place "+l.placeId);assert.ok(sourceIds.has(l.sourceId),a.id+" location source");if(l.startYear!==undefined&&l.endYear!==undefined)assert.ok(l.startYear<=l.endYear);}}
for(const e of atlasEvents){assert.ok(authorIds.has(e.authorId),e.id+" author");assert.ok(sourceIds.has(e.sourceId),e.id+" source");if(e.placeId)assert.ok(placeIds.has(e.placeId),e.id+" place");assert.ok(Number.isInteger(e.year)&&e.year>=1500&&e.year<=2026);if(e.endYear)assert.ok(e.endYear>=e.year);}
for(const s of atlasSources){assert.ok(s.url.startsWith("https://"));assert.ok(s.publisher&&s.title&&s.note);}
assert.ok(atlasEvents.some(e=>e.approximate),"approximate dates explicitly marked");
assert.ok(atlasEvents.some(e=>e.endYear),"creation intervals represented");
assert.ok(atlasDataNotes.some(n=>n.includes("代表坐标")));
console.log("PASS literary atlas: seven-language starter set, unique entities, valid coordinates, source-backed author/place/event references, approximate dates and creation intervals.");
const {queryNetwork,relations,entities,sources}=await import('../app/literature/atlas/network.ts');
assert.equal(new Set(entities.map(e=>e.id)).size,entities.length);
for(const e of relations){assert.ok(entities.some(n=>n.id===e.from)&&entities.some(n=>n.id===e.to)&&sources.some(s=>s.id===e.source));}
assert.equal(queryNetwork(new URLSearchParams({id:'author:yeats',target:'author:tagore'})).edges.length,2);
assert.equal(queryNetwork(new URLSearchParams({search:'Yeats'})).nodes[0].name,'叶芝');
for(const id of ["tang-heian","zen-literature","bengali-english"]){
 const {route}=queryNetwork(new URLSearchParams({transmission:id}));
 assert.ok(route.steps.length>=2);
 route.steps.forEach((step,i)=>{
   assert.ok(step.citation.locator&&step.language&&step.where&&step.evidence&&step.status);
   if(i)assert.equal(route.steps[i-1].to,step.from);
 });
}
const pair=new URLSearchParams({transmission:"tang-heian"});
pair.append("compare","work:everlasting-sorrow");
pair.append("compare","work:genji");
const compared=queryNetwork(pair);
assert.deepEqual(compared.commonThemes,["宫廷","记忆与失落"]);
assert.equal(compared.documentedLinks[0].type,"文学影响");
pair.set("compare","work:kawabata-lecture");
pair.append("compare","work:song-offerings");
assert.equal(queryNetwork(pair).documentedLinks.length,0);
assert.throws(()=>queryNetwork(new URLSearchParams({transmission:"missing"})));

const canonical=(work)=>queryNetwork(new URLSearchParams({work}));
assert.equal(canonical("research_12").work.id,"work:soseki:我是猫");
assert.equal(canonical("kokoro").author.id,canonical("research_12").author.id);
assert.equal(canonical("research_3").work.id,"work:kawabata:雪国");
assert.equal(canonical("world_en-pride").author.id,"author:austen");
assert.equal(entities.filter(e=>e.name==="我是猫").length,1);
assert.match(canonical("research_12").author.alias,/Natsume Sōseki/);

const heian=queryNetwork(new URLSearchParams({transmission:"heian-kawabata-oe"})).route;
assert.deepEqual(heian.steps.map(step=>step.citation.id),["kawabata-heian","oe-lecture"]);
assert.deepEqual(
 relations.filter(edge=>edge.to==="author:mo-yan"&&edge.type!=="导读节点").map(edge=>[edge.from,edge.type]),
 [["author:faulkner","文学影响"],["author:garcia-marquez","文学影响"],["author:kafka","接受"]]
);

const awardEdges=relations.filter(edge=>edge.type==="获奖");
assert.equal(awardEdges.length,91);
assert.equal(new Set(awardEdges.map(edge=>edge.from)).size,91);
assert.equal(canonical("makura").work.id,"work:pillow-book");
assert.equal(canonical("world_es-soledad").author.id,"author:garcia-marquez");
const agnon=queryNetwork(new URLSearchParams({id:"event:nobel-literature:1966"}));
assert.equal(agnon.edges.length,2);
assert.ok(agnon.edges.every(edge=>edge.citation.url.endsWith("/1966/summary/")));
assert.ok(queryNetwork(new URLSearchParams({id:"author:mo-yan"})).edges.some(edge=>edge.year===2012&&edge.type==="获奖"));

const traced=queryNetwork(new URLSearchParams({transmission:"tang-haiku-imagism"})).route;
assert.deepEqual(traced.steps.map(step=>step.type),["文学接受","推动","形式借鉴","流派支系"]);
const branching=queryNetwork(new URLSearchParams({id:"school:romanticism"})).edges;
assert.ok(branching.some(edge=>edge.to==="school:symbolism"&&edge.type==="传承"));
assert.ok(branching.some(edge=>edge.to==="school:imagism"&&edge.type==="反拨"));
const naturalism=queryNetwork(new URLSearchParams({id:"school:japan-naturalism"})).edges;
assert.ok(naturalism.some(edge=>edge.to==="school:shirakaba"&&edge.type==="审美对照"));
assert.equal(new Set(relations.map(edge=>JSON.stringify([edge.from,edge.to,edge.type]))).size,
  new Set(relations.filter(edge=>!edge.source.startsWith("movement:")).map(edge=>JSON.stringify([edge.from,edge.to,edge.type]))).size+40);


const {literatureLanguages}=await import("../app/literature/world-literature.ts");
const {languageTrails,readingThemes}=await import("../app/literature/atlas/language-trails.ts");
assert.deepEqual(languageTrails.map(t=>t.language),literatureLanguages.filter(l=>!["other","unknown"].includes(l.id)).map(l=>l.id));
for(const trail of languageTrails){
 const graph=queryNetwork(new URLSearchParams({id:"guide:language:"+trail.language}));
 assert.equal(graph.edges.length,trail.stops.length);
 assert.deepEqual(graph.edges.map(edge=>edge.to),trail.stops.map(([id])=>id));
 assert.ok(graph.edges.every(edge=>edge.right&&edge.citation.locator));
}
for(const [key,,items] of readingThemes){
 const graph=queryNetwork(new URLSearchParams({id:"guide:theme:"+key}));
 assert.deepEqual(graph.edges.map(edge=>edge.to),[...items]);
 assert.ok(graph.edges.every(edge=>edge.type==="主题对读"));
}
const godan=queryNetwork(new URLSearchParams({id:"work:catalog:world_hi-godan",target:"work:soz-e-watan"}));
assert.deepEqual(godan.edges.map(edge=>edge.type),["目录署名","创作"]);
const withoutGuideShortcut=queryNetwork(new URLSearchParams({id:"work:catalog:world_en-hamlet",target:"work:catalog:world_sa-shakuntala"}));
assert.equal(withoutGuideShortcut.edges.length,0);

const {atlasBirthEra,mapAuthors,mapPlaces,mapSources,mapEvents,unmappedReadings}=await import("../app/literature/atlas/atlas-coverage.ts");
const {domainResponse}=await import("../app/literature/atlas/domain-response.ts");
const {mainnetSelection,mainnetNodes}=await import("../app/literature/atlas/star-domain.ts");
assert.equal(atlasBirthEra(undefined),"unknown");
assert.equal(atlasBirthEra(1799),"early");
assert.equal(atlasBirthEra(1800),"nineteenth");
assert.equal(atlasBirthEra(1900),"modern");
const mappedWriters=unique(mapAuthors,"map author"),mappedPlaces=unique(mapPlaces,"map place"),mapSourceIds=unique(mapSources,"map source");
unique(mapEvents,"map event");
for(const author of mapAuthors){
 assert.ok(mappedPlaces.has(author.birthPlaceId));
 for(const l of author.locations)assert.ok(mappedPlaces.has(l.placeId)&&mapSourceIds.has(l.sourceId));
}
for(const event of mapEvents)assert.ok(mappedWriters.has(event.authorId)&&mapSourceIds.has(event.sourceId)&&(!event.placeId||mappedPlaces.has(event.placeId)));
assert.equal(mapPlaces.find(p=>p.id===mapAuthors.find(a=>a.id==="cortazar")?.birthPlaceId)?.country,"比利时");
assert.ok(mapAuthors.find(a=>a.id==="cortazar").locations.some(l=>l.placeId==="buenos-aires"));
assert.equal(mapEvents.find(e=>e.id==="atlas-marquez-solitude")?.placeId,undefined);
const starIds=new Set(mainnetNodes.map(n=>n.id));
for(const row of unmappedReadings){
 assert.ok(starIds.has(row.author)&&starIds.has(row.work));
 assert.ok(!mappedWriters.has(row.author.slice("author:".length)));
}
const readAtlas=author=>domainResponse(new Request("https://wachi.test/api/literature/domain?"+new URLSearchParams({atlasAuthor:author})));
for(const [author,work] of [
 ["author:garcia-marquez","work:catalog:world_es-soledad"],
 ["author:cortazar","work:cortazar:hopscotch"],
 ["author:kawabata","work:kawabata:雪国"],
 ["author:hugo","work:catalog:world_fr-miserables"],
]){
 const response=readAtlas(author);
 assert.equal(response.status,200);
 const payload=await response.json();
 assert.ok(payload.authorInStars&&payload.works.length<=6);
 assert.ok(payload.works.some(entry=>entry.id===work&&entry.hasArticle));
 assert.ok(payload.works.every(entry=>entry.id.startsWith("work:")));
}
assert.equal(readAtlas("author:unknown").status,400);
assert.equal(mainnetSelection.authors,200);
assert.equal(mainnetSelection.creditedWorks,600);
console.log("PASS map-linked selected originals, independent geography/language, source-only places, and unchanged star selection.");
