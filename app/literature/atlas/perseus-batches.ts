import works from "./perseus-greek.json" with {type:"json"};
import type {CatalogBatch,CatalogNode,Claim} from "./catalog-import.ts";

const rev="cc8a039fd0cecbf2d03738b8bf013f0335595303";
const base="https://github.com/PerseusDL/canonical-greekLit/blob/"+rev+"/data/";
const publisher="Perseus Digital Library · Tufts University";
const licenseUrl="https://creativecommons.org/licenses/by-sa/4.0/";
const greekTitles:Record<string,string>={
 "tlg0012.tlg001":"伊利亚特","tlg0012.tlg002":"奥德赛","tlg0006.tlg003":"美狄亚",
 "tlg0003.tlg001":"伯罗奔尼撒战争史","tlg0086.tlg034":"诗学",
};
const existing:Record<string,string>={"tlg0086.tlg034":"work:classical:poetics"};
export const perseusBatches:CatalogBatch[]=works.map(row=>{
 const source="cts:greek:"+row.id, work=existing[row.id]??"work:"+source;
 const author="author:cts:"+row.authorId, edition="edition:cts:"+row.original.id;
 const title=greekTitles[row.id]??row.title;
 const authorNumber=row.authorId;
 const workNumber=row.id.split(".")[1];
 const url=base+authorNumber+"/"+workNumber+"/__cts__.xml";
 const nodes:CatalogNode[]=[
  {id:work,kind:"work",name:title,language:"grc",aliases:[row.title,row.original.label,row.id],genre:row.genre??undefined},
  {id:author,kind:"person",name:row.author,aliases:[authorNumber]},
  {id:edition,kind:"edition",name:row.original.label+"（Perseus 原文版本）",language:"grc",aliases:[row.original.id]},
 ];
 const claims:Claim[]=[];
 function claim(from:string,to:string,predicate:Claim["predicate"],locator:string,evidence:string,referenceUrl?:string){
  claims.push({from,to,predicate,source,locator,evidence,referenceUrl,origin:"catalog",review:"checked"});
 }
 claim(author,work,row.attributed?"attribution":"authorship","cts:work @groupUrn · "+row.id,
  "作品目录归入 "+row.author+" 名下。",base+authorNumber+"/__cts__.xml");
 claim(edition,work,"editionOf","cts:edition / description · "+row.original.id,row.original.citation);
 for(const version of row.translations){
  const translation="translation:cts:"+version.id;
  const translatedEdition="edition:cts:"+version.id;
  const locator="cts:translation / description · "+version.id;
  nodes.push(
   {id:translation,kind:"translation",name:version.label+"（"+version.translators.join("、")+" 译）",language:version.language,aliases:[]},
   {id:translatedEdition,kind:"edition",name:version.label+"（Perseus 译介版本）",language:version.language,aliases:[version.id]},
  );
  for(const name of version.translators){
   const translator="author:perseus:translator:"+name;
   nodes.push({id:translator,kind:"person",name,aliases:[]});
   claim(translator,translation,"translates",locator,version.citation);
  }
  claim(translation,work,"translationOf",locator,version.citation);
  claim(translatedEdition,translation,"editionOf",locator,version.citation);
 }
 return {id:source,mode:"bibliographic",nodes,claims,sources:[{id:source,title:row.title+" · "+row.id,publisher,url,
  locator:"CTS works and versions / "+row.id,license:"提取的 CTS 书目字段沿用 CC BY-SA 4.0",licenseUrl,version:rev}]};
});
