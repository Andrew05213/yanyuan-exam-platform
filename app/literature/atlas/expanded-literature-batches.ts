import imprints from "./bibacme-imprints.json" with {type:"json"};
import sonnets from "./disco-sonnets.json" with {type:"json"};
import novels from "./primary-conha19.json" with {type:"json"};
import type {CatalogBatch,Claim} from "./catalog-import.ts";

const bibRevision="42eb0e5ad7fbfb0f6cc436aee151e6f1dc66a7fb";
const bibRoot="https://github.com/cligs/bibacme/blob/"+bibRevision;
const bibName="Bib-ACMé · Ulrike Henny-Krahmer 编";
const discoRevision="b626fefad22b2c8a0ecec8903cb6a465ebadb541";
const discoRoot="https://github.com/pruizf/disco/blob/"+discoRevision;
const discoName="DISCO · Ruiz Fabo、Bermúdez Sabel、Martínez Cantón 与 Calvo Tello 编";
const claim=(from:string,to:string,predicate:Claim["predicate"],source:string,locator:string,evidence:string):Claim=>
 ({from,to,predicate,source,locator,evidence,origin:"catalog",review:"checked"});

const imprintLabels=new Map(imprints.map(row=>["publisher:bibacme:"+row.publisherId,row.publisher]));
const placeLabels=new Map(imprints.map(row=>["place:bibacme:"+row.country+":"+row.city.toLowerCase(),row.city]));
const imprintBatches:CatalogBatch[]=imprints.map(row=>{
 const source="bibacme:imprint:"+row.id;
 const edition="edition:bibacme:"+row.id;
 const publisher="publisher:bibacme:"+row.publisherId;
 const place="place:bibacme:"+row.country+":"+row.city.toLowerCase();
 // Names may vary across imprints sharing an authority ID.
 const label=imprintLabels.get(publisher)!;
 const city=placeLabels.get(place)!;
 const locator="biblStruct #"+row.id+" / monogr / imprint";
 return {id:source,mode:"bibliographic",nodes:[
  {id:publisher,kind:"publisher",name:label,aliases:[row.publisher]},
  {id:place,kind:"place",name:city,aliases:[row.city]},
 ],sources:[{id:source,title:"Bib-ACMé · "+row.id,publisher:bibName,
  url:bibRoot+"/app/data/editions.xml#L"+row.line,locator,version:bibRevision,
  license:"此书目字段快照采用 CC BY-SA 4.0",licenseUrl:"https://creativecommons.org/licenses/by-sa/4.0/"}],
  claims:[
   claim(publisher,edition,"published",source,locator+" / publisher",row.publisher+" · "+row.year),
   claim(edition,place,"publishedAt",source,locator+" / pubPlace",row.city+" · "+row.country),
  ]};
});

const novelAuthors=new Map(novels.map(row=>[row.name,"author:bibacme:"+row.author]));
const poetIds=new Map([["Darío, Rubén","author:pg:Darío, Rubén"]]);
const sonnetCollection="edition:disco:5";
const sonnetBatches:CatalogBatch[]=sonnets.map(row=>{
 const source="disco:"+row.id;
 const work="work:"+source;
 const author=poetIds.get(row.author)??novelAuthors.get(row.author)??"author:viaf:"+row.viaf;
 return {id:source,mode:"bibliographic",nodes:[
  {id:author,kind:"person",name:row.author,aliases:["VIAF "+row.viaf]},
  {id:work,kind:"work",name:row.title,aliases:[],language:"es",genre:"十四行诗",region:"拉丁美洲 · "+row.region},
  {id:sonnetCollection,kind:"edition",name:"DISCO · 西语十四行诗数字语料库 v5.0",aliases:["Diachronic Spanish Sonnet Corpus"],language:"es"},
 ],sources:[{id:source,title:row.title+" · DISCO "+row.id,publisher:discoName,
  url:discoRoot+"/"+row.path,locator:"teiHeader / fileDesc / titleStmt & publicationStmt",
  version:"v5.0 / "+discoRevision,license:"CC BY 4.0（改编书目字段）",licenseUrl:"https://creativecommons.org/licenses/by/4.0/"}],
  claims:[
   claim(author,work,"authorship",source,"teiHeader / titleStmt / author",row.author),
   claim(sonnetCollection,work,"editionOf",source,"teiHeader / publicationStmt / idno","DISCO v5.0 收录的单篇十四行诗。"),
  ]};
});

export const expandedLiteratureBatches=[...imprintBatches,...sonnetBatches];
