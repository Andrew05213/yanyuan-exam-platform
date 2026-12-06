import type {CatalogBatch} from "./catalog-import.ts";

// The catalog ID identifies the electronic edition. The translated text and
// original work remain separate nodes, with the translator explicitly credited.
const items=[
 {id:"2017",work:"work:pali-dhammapada",title:"法句经（巴利本）",original:"pi",alias:"Dhammapada",translator:"F. Max Müller",translated:"《法句经》Müller 英译",locator:"题名页 / Translated from Pali by F. Max Muller"},
 {id:"1974",work:"work:classical:poetics",title:"诗学",original:"grc",alias:"Poetics Περὶ ποιητικῆς",translator:"Samuel Henry Butcher",translated:"《诗学》Butcher 英译",locator:"About this eBook / Author, Translator, Uniform Title"},
 {id:"16659",work:"work:catalog:world_sa-shakuntala",title:"沙恭达罗",original:"sa",alias:"Shakuntala अभिज्ञानशाकुन्तलम्",translator:"Arthur W. Ryder",translated:"《沙恭达罗》Ryder 英译",locator:"About this eBook / Author, Translator, Contents"},
 {id:"73584",work:"work:classical:guide",title:"迷途指津",original:"jrb",alias:"Dalālat al-ḥāʾirīn Guide for the Perplexed",translator:"Michael Friedländer",translated:"《迷途指津》Friedländer 英译",locator:"About this eBook / Translator, Uniform Title, Edition"},
] as const;
export const classicalBatches:CatalogBatch[]=items.map(item=>{
 const source="classical:pg:"+item.id,translation="translation:classical:pg:"+item.id,edition="edition:classical:pg:"+item.id,translator="author:classical:"+item.id;
 return {id:source,mode:"bibliographic",nodes:[
  {id:item.work,kind:"work",name:item.title,language:item.original,aliases:[item.alias]},
  {id:translator,kind:"person",name:item.translator,aliases:[]},
  {id:translation,kind:"translation",name:item.translated,language:"en",aliases:[]},
  {id:edition,kind:"edition",name:item.translated+"（Gutenberg 电子版）",language:"en",aliases:[item.id]},
 ],sources:[{id:source,title:item.translated+" · Gutenberg "+item.id,publisher:"Project Gutenberg",
 url:"https://www.gutenberg.org/ebooks/"+item.id,locator:item.locator,version:"Gutenberg:"+item.id,
 license:"公开书目事实",licenseUrl:"https://www.gutenberg.org/ebooks/offline_catalogs.html"}],claims:[
  {from:translator,to:translation,predicate:"translates",source,locator:item.locator,evidence:"书目登记的译者。",origin:"catalog",review:"checked"},
  {from:translation,to:item.work,predicate:"translationOf",source,locator:item.locator,evidence:"书目登记的译作与原作对应关系。",origin:"catalog",review:"checked"},
  {from:edition,to:translation,predicate:"editionOf",source,locator:item.locator,evidence:"该电子版收录此译作。",origin:"catalog",review:"checked"},
 ]};
});
