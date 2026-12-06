import gutenberg from "./primary-gutenberg.json" with {type:"json"};
import conha from "./primary-conha19.json" with {type:"json"};
import type {CatalogBatch,Claim} from "./catalog-import.ts";

const pg="Project Gutenberg";
const cligs="CLiGS · conha19（Ulrike Henny-Krahmer 编）";
const relation=(from:string,to:string,predicate:Claim["predicate"],source:string,locator:string,evidence:string,referenceUrl?:string):Claim=>
 ({from,to,predicate,source,locator,evidence,referenceUrl,origin:"catalog",review:"checked"});
const aliases:Record<number,readonly [string,string]>={
 25352:["work:everlasting-sorrow","长恨歌"],
 23873:["work:catalog:world_zh-shijing","诗经"],24264:["work:catalog:world_zh-honglou","红楼梦"],
};
const personIds:Record<string,string>={"白居易":"author:bai-juyi","Shakespeare, William":"author:shakespeare","鲁迅":"author:lu-xun","李白":"author:li-bai","曹雪芹":"author:catalog:world_zh-honglou","Martí, José":"author:bibacme:A269"};
const collectedIn:Record<number,readonly [string,string][]>={
 27166:[["work:lu-xun-small-incident","一件小事"],["work:lu-xun-home","故乡"],["work:lu-xun:狂人日记","狂人日记"]],
};
const pgBatches:CatalogBatch[]=gutenberg.map(row=>{
 const [work,title]=aliases[row.id]??["work:pg:"+row.id,row.title];
 const edition="edition:pg:"+row.id, source="pg:"+row.id, publisher="publisher:pg";
 const name=row.language==="zh"?row.author:row.catalogAuthor.replace(/,\s*\d[^,]*$/,"");
 const batch:CatalogBatch={id:source,mode:"bibliographic",nodes:[
  {id:work,kind:"work",name:title,language:row.language,aliases:[row.catalogTitle],genre:row.genre,
   region:row.region?"拉丁美洲 · "+row.region:undefined},
  {id:edition,kind:"edition",name:row.catalogTitle+"（古登堡电子版）",language:row.language,aliases:[String(row.id)]},
  {id:publisher,kind:"publisher",name:pg,aliases:["古登堡计划"]},
 ],sources:[{id:source,title:row.catalogTitle+" · 古登堡书目 "+row.id,publisher:pg,
  url:"https://www.gutenberg.org/ebooks/"+row.id,locator:"About this eBook / Author · Title · Language · Release Date",
  version:"pg:"+row.id+"@"+row.issued,license:"Project Gutenberg 公开目录元数据（许可用于数据库及衍生工具）",
  licenseUrl:"https://www.gutenberg.org/ebooks/offline_catalogs.html"}],claims:[
  relation(edition,work,"editionOf",source,"About this eBook / Title and ebook number",row.catalogTitle),
  relation(publisher,edition,"distributed",source,"About this eBook / Release Date","古登堡电子版发行日期 "+row.issued+"。"),
 ]};
 if(name&&row.catalogAuthor){
  const id=personIds[name]??"author:pg:"+name;
  batch.nodes.push({id,kind:"person",name,aliases:[row.catalogAuthor]});
  batch.claims.push(relation(id,work,row.traditional?"attribution":"authorship",source,"About this eBook / Author",row.catalogAuthor));
 }
 if(row.id===9622){
  const coleridge="author:pg:Coleridge, Samuel Taylor";
  batch.nodes.push({id:coleridge,kind:"person",name:"Coleridge, Samuel Taylor",aliases:["Samuel Taylor Coleridge","柯勒律治"]});
  batch.claims.push(relation(coleridge,work,"authorship",source,"About this eBook / Author","该集由华兹华斯与柯勒律治合著。"));
 }
 for(const [id,name] of collectedIn[row.id]??[]){
  if(id==="work:lu-xun:狂人日记")batch.nodes.push({id,name,kind:"work",language:"zh",aliases:["狂人日記"]});
  batch.claims.push(relation(id,work,"collectedIn",source,"古登堡电子版《吶喊》· 篇名「"+name+"」",
   "古登堡电子版载有该篇。","https://www.gutenberg.org/cache/epub/27166/pg27166-images.html"));
 }
 return batch;
});
const conhaRevision="d5def0a3b5900fd37172714d1b8b91bfce0a267c";
const primaryEditions=new Map<string,string>();
const conhaBatches:CatalogBatch[]=conha.map(row=>{
 const source="conha19:"+row.id,work=row.id==="nh0119"?"work:pg:18166":"work:bibacme:"+row.work;
 const edition="edition:"+source,author="author:bibacme:"+row.author,publisher="publisher:conha19";
 const batch:CatalogBatch={id:source,mode:"bibliographic",nodes:[
  {id:work,kind:"work",name:row.title,language:"es",aliases:row.id==="nh0119"?["Lucía Jerez","不幸的友谊"]:[],
   genre:"小说",region:"拉丁美洲 · "+row.region},
  {id:author,kind:"person",name:row.name,aliases:[]},
  {id:edition,kind:"edition",name:row.title+"（conha19 数字版）",aliases:[row.id],language:"es"},
  {id:publisher,kind:"publisher",name:cligs,aliases:["Computational Literary Genres Stylistics"]},
 ],sources:[{id:source,title:row.title+" · conha19 "+row.id,publisher:cligs,url:row.url,
  locator:"TEI teiHeader / fileDesc / titleStmt, publicationStmt, sourceDesc",
  version:conhaRevision,license:"Public Domain Mark 1.0（公开 TEI）",licenseUrl:"https://creativecommons.org/publicdomain/mark/1.0/"}],claims:[
  relation(author,work,"authorship",source,"titleStmt / author / name, bibacme ID",row.name),
  relation(edition,work,"editionOf",source,"titleStmt / title and publicationStmt / idno",row.title+" 的 conha19 数字版。"),
  relation(publisher,edition,"published",source,"publicationStmt / publisher",cligs),
 ]};
 for(const witness of row.witnesses){
  const digital=witness.kind==="digital-source";
  const id=digital?"edition:conha19:source:"+row.id:"edition:bibacme:"+witness.id;
  const locator="sourceDesc / bibl #"+witness.field+"（"+witness.kind+"）";
  if(!primaryEditions.has(id)){
   primaryEditions.set(id,source);
   const role=digital?"数字来源":witness.kind==="edition-first"?"最早版次记录":"纸本书目";
   batch.nodes.push({id,kind:"edition",name:row.title+"（"+role+(witness.date?" · "+witness.date:"")+"）",aliases:[],language:"es"});
   batch.claims.push(relation(id,work,"editionOf",source,locator,witness.citation,witness.url||undefined));
  }
  if(digital||witness.kind==="print-source"){
   batch.claims.push(relation(edition,id,digital?"digitizedFrom":"printBasis",source,locator,witness.citation,witness.url||undefined));
  }
 }
 return batch;
});
const feather="work:quiroga:feather-pillow";
const peden="author:peden";
const featherTranslation="translation:quiroga:feather-pillow:peden";
const pedenEdition="edition:isbn:9780292715417";
const featherBridge:CatalogBatch={
 id:"latin-america:quiroga-peden",mode:"bibliographic",
 nodes:[
  {id:feather,kind:"work",name:"El almohadón de pluma",aliases:["El almohadón de plumas","羽毛枕"],language:"es",
   genre:"短篇小说",region:"拉丁美洲 · 乌拉圭"},
  {id:peden,kind:"person",name:"Margaret Sayers Peden",aliases:[]},
  {id:featherTranslation,kind:"translation",name:"The Feather Pillow（Peden 英译）",aliases:["The Feather Pillow"],language:"en"},
  {id:pedenEdition,kind:"edition",name:"The Decapitated Chicken and Other Stories（1976 纸本）",aliases:["ISBN 9780292715417"],language:"en"},
 ],
 sources:[{id:"utpress:9780292715417",title:"The Decapitated Chicken and Other Stories",publisher:"University of Texas Press",
  url:"https://utpress.utexas.edu/9780292715417/",locator:"Translated by · Print ISBN · Contents",
  version:"1976 / ISBN 9780292715417",license:"仅收录公开书目事实及题名",
  licenseUrl:"https://utpress.utexas.edu/9780292715417/"}],
 claims:[
  relation("author:pg:Quiroga, Horacio",feather,"authorship","pg:13507","扉页署名及目录 El almohadón de pluma","基罗加署名短篇。"),
  relation(feather,"work:pg:13507","collectedIn","pg:13507","Índice / El almohadón de pluma","西语短篇收入该集。",
   "https://www.gutenberg.org/cache/epub/13507/pg13507-images.html"),
  relation(peden,featherTranslation,"translates","utpress:9780292715417","Translated by + Contents","书目署名 Margaret Sayers Peden。"),
  relation(featherTranslation,feather,"translationOf","utpress:9780292715417","Contents / The Feather Pillow","该英译对应《羽毛枕》。"),
  relation(pedenEdition,featherTranslation,"editionOf","utpress:9780292715417","Print ISBN and Contents","1976 年纸本选集收载该译篇。"),
 ],
};
const kelmscott="edition:loc:49034238",kelmscottSource="loc:49034238",kelmscottPress="publisher:kelmscott-press";
const shakespearePrint:CatalogBatch={
 id:kelmscottSource,mode:"bibliographic",
 nodes:[
  {id:kelmscott,kind:"edition",name:"Shakespeare’s Poems（Kelmscott Press，1893）",aliases:["PR2841.A2 E4"],language:"en"},
  {id:kelmscottPress,kind:"publisher",name:"Kelmscott Press",aliases:[]},
 ],
 sources:[{id:kelmscottSource,title:"The poems of William Shakespeare",publisher:"Library of Congress",
  url:"https://www.loc.gov/item/49034238/",locator:"About this Item / Title, Created / Published, Notes",
  version:"LCCN 49034238",license:"公开馆藏书目事实",licenseUrl:"https://www.loc.gov/item/49034238/#rights-and-access"}],
 claims:[
  ...[1045,1505,1041].map(id=>relation(kelmscott,"work:pg:"+id,"editionOf",kelmscottSource,
   "About this Item / Title","1893 年纸本目录在合刊题名中列出该作。")),
  relation(kelmscottPress,kelmscott,"published",kelmscottSource,"Created / Published","Hammersmith · Kelmscott Press · 1893"),
 ],
};
export const primaryLanguageBatches=[...pgBatches,...conhaBatches,featherBridge,shakespearePrint];
