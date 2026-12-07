import hungarian from "./eltec-hun.json" with {type:"json"};
import portuguese from "./eltec-por.json" with {type:"json"};
import romanian from "./eltec-rom.json" with {type:"json"};
import english from "./eltec-eng.json" with {type:"json"};
import german from "./eltec-deu.json" with {type:"json"};
import french from "./eltec-fra.json" with {type:"json"};
import frenchTranslations from "./eltec-fra-translations.json" with {type:"json"};
import type {CatalogBatch,Claim} from "./catalog-import.ts";

type Imprint={title:string;publisher:string;pubPlace:string;date:string;refs:string[]};
type Book=Omit<typeof french[number],"records"> & {records:Partial<Record<string,Imprint>>};
const project="COST Action Distant Reading for European Literary History · ELTeC";
const licenseUrl="https://creativecommons.org/licenses/by/4.0/";
const imprintKeys=["digitalSource","printSource","firstEdition"] as const;
const translations=Map.groupBy(frenchTranslations,row=>String(row[0]));
const books:Book[]=[...french,...german,...english,...portuguese,...romanian,...hungarian];
const legacyAuthors:Record<string,readonly [string,string]>={
 "viaf:29529595":["author:aozora-1850","バルザックオノレ・ド"],
 "viaf:29537765":["author:aozora-903","モーパッサンギ・ド"],
 "viaf:4925052":["author:aozora-338","フランスアナトール"],
 "viaf:9846192":["author:catalog:world_fr-madame","福楼拜"],
 "viaf:65283845":["author:aozora-9","ドイルアーサー・コナン"],
 "viaf:66462036":["author:aozora-1393","キャロルルイス"],
 "viaf:14767719":["author:aozora-1123","チェスタートンギルバート・キース"],
 "viaf:39385478":["author:catalog:world_en-room","弗吉尼亚·伍尔夫"],
};
const legacyWorks:Record<string,readonly [string,string]>={FRA01302:["work:catalog:world_fr-madame","包法利夫人"],
 ENG18652:["work:aozora-57320","ALICE IN WONDERLAND"]};
const authors=new Map(books.map(book=>[book.authority,book.author]));
const knownCities=new Map(Object.entries({Paris:"巴黎",London:"伦敦",Berlin:"柏林",Leipzig:"莱比锡",Wien:"维也纳",
 Frankfurt:"法兰克福",Stuttgart:"斯图加特",München:"慕尼黑",Hamburg:"汉堡",Dresden:"德累斯顿",Bruxelles:"布鲁塞尔",
 Genève:"日内瓦",Zürich:"苏黎世",Lisboa:"里斯本",Porto:"波尔图",Coimbra:"科英布拉",
 "Bucureşti":"布加勒斯特","București":"布加勒斯特","Iaşi":"雅西","Iași":"雅西",Budapest:"布达佩斯"}));
const languageNames=new Intl.DisplayNames(["zh"],{type:"language"});
const translationLanguages:Record<string,string>={eng:"en",deu:"de",jpn:"ja",chi:"zh",spa:"es",rus:"ru",kor:"ko",ara:"ar",heb:"he",por:"pt",ita:"it"};

export const eltecBatches:CatalogBatch[]=books.map(book=>{
 const [author,authorName]=legacyAuthors[book.authority]??["author:eltec:"+book.authority,authors.get(book.authority)!];
 const [work,workName]=legacyWorks[book.id]??["work:eltec:"+book.id,book.title];
 const digital="edition:eltec:"+book.id, source="eltec:"+book.id;
 const batch:CatalogBatch={id:source,mode:"bibliographic",nodes:[
  {id:author,kind:"person",name:authorName,aliases:[book.author]},
  {id:work,kind:"work",name:workName,language:book.language,aliases:[book.title],genre:["pt","ro","hu"].includes(book.language)?"小说":undefined},
  {id:digital,kind:"edition",name:book.title+"（ELTeC 数字版）",language:book.language,aliases:[book.id]},
 ],sources:[{id:source,title:book.title+" · ELTeC "+book.id,publisher:project,url:book.url,
   locator:"TEI teiHeader · fileDesc",version:book.revision,license:"CC BY 4.0（TEI 书目头）",licenseUrl}],claims:[]};
 function claim(from:string,to:string,predicate:Claim["predicate"],locator:string,evidence:string,referenceUrl?:string,sourceId=source){
  batch.claims.push({from,to,predicate,source:sourceId,locator,evidence,referenceUrl,origin:"catalog",review:"checked"});
 }
 function agent(rawName:string,id:string,predicate:"published"|"distributed",edition:string,locator:string){
  if(!rawName)return;
  batch.nodes.push({id,kind:"publisher",name:rawName,aliases:[]});
  claim(id,edition,predicate,locator,rawName);
 }
 claim(author,work,"authorship","titleStmt / author",book.author);
 claim(digital,work,"editionOf","titleStmt / title","ELTeC 发布版本收录此原作。");
 agent(book.publisher,["pt","ro","hu"].includes(book.language)
  ?"publisher:eltec:"+book.publisher:"publisher:eltec:project","published",digital,"publicationStmt / publisher");
 agent(book.distributor,"publisher:eltec:zenodo","distributed",digital,"publicationStmt / distributor");

 const print=book.records.printSource;
 for(const kind of imprintKeys){
  const item=book.records[kind];if(!item)continue;
  const origin=kind==="digitalSource";
  // A first-edition description can repeat the print source. Keep one
  // edition unless dates clearly distinguish them.
  if(kind==="firstEdition"&&print&&(!print.date||!item.date||print.date.slice(0,4)===item.date.slice(0,4)))continue;
  if(origin?!item.refs.length:!item.date||!item.publisher&&!item.refs.length)continue;
  const edition="edition:eltec:"+book.id+":"+kind,locator="sourceDesc / bibl[@type='"+kind+"']";
  const label=origin?"数字来源":kind==="firstEdition"?"初版记录":"纸本来源";
  const citation=[item.title||book.title,item.pubPlace,item.publisher,item.date].filter(Boolean).join(" · ");
  batch.nodes.push({id:edition,kind:"edition",name:citation+"（"+label+"）",language:book.language,aliases:[]});
  claim(edition,work,"editionOf",locator,citation,item.refs[0]);
  if(kind!=="firstEdition")claim(digital,edition,origin?"digitizedFrom":"printBasis",locator,citation,item.refs[0]);
  if(item.publisher)agent(item.publisher,"publisher:eltec:imprint:"+item.publisher,"published",edition,locator+" / publisher");
  const cityName=knownCities.get(item.pubPlace);
  if(cityName){
   const city="place:eltec:"+item.pubPlace.replace("ş","ș");
   batch.nodes.push({id:city,kind:"place",name:cityName,aliases:[item.pubPlace]});
   claim(edition,city,"publishedAt",locator+" / pubPlace 或 publisher 中的地名",item.pubPlace);
  }
 }
 const indexed=translations.get(book.id)??[];
 if(indexed.length){
  const src=source+":translations";
  batch.sources.push({id:src,title:book.title+" · ELTeC 法语译介目录",publisher:project,
   url:"https://github.com/COST-ELTeC/ELTeC-fra/blob/"+book.revision+"/ELTeC-fra_translations.tsv",
   locator:"ELTeC-fra_translations.tsv / xmlid "+book.id,version:book.revision,license:"公开元数据（ELTeC-fra 未主张版权）",
   licenseUrl:"https://github.com/COST-ELTeC/ELTeC-fra/blob/"+book.revision+"/README.md#licence"});
  for(const [,oclc,code,year,line] of indexed){
   const language=translationLanguages[String(code)]??String(code);
   const id="edition:oclc:"+oclc;
   batch.nodes.push({id,kind:"edition",name:book.title+"（"+languageNames.of(language)+"译介版 · "+year+"）",language,aliases:["OCLC "+oclc]});
   claim(id,work,"translationEditionOf","ELTeC-fra_translations.tsv 第 "+line+" 行 · "+book.id,
    "ELTeC 记录的译介版本 · "+year+" · OCLC "+oclc+"。","https://search.worldcat.org/oclc/"+oclc,src);
  }
 }
 return batch;
});
