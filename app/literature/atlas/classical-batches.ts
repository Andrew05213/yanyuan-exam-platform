import type {CatalogBatch} from "./catalog-import.ts";

// The catalog ID identifies the electronic edition. The translated text and
// original work remain separate nodes, with the translator explicitly credited.
const items=[
 {id:"2017",work:"work:pali-dhammapada",title:"法句经（巴利本）",original:"pi",alias:"Dhammapada",translator:"F. Max Müller",translated:"《法句经》Müller 英译",locator:"题名页 / Translated from Pali by F. Max Muller"},
 {id:"1974",work:"work:classical:poetics",title:"诗学",original:"grc",alias:"Poetics Περὶ ποιητικῆς",translator:"Samuel Henry Butcher",translated:"《诗学》Butcher 英译",locator:"About this eBook / Author, Translator, Uniform Title"},
 {id:"16659",work:"work:catalog:world_sa-shakuntala",title:"沙恭达罗",original:"sa",alias:"Shakuntala अभिज्ञानशाकुन्तलम्",translator:"Arthur W. Ryder",translated:"《沙恭达罗》Ryder 英译",locator:"About this eBook / Author, Translator, Contents"},
 {id:"73584",work:"work:classical:guide",title:"迷途指津",original:"jrb",alias:"Dalālat al-ḥāʾirīn Guide for the Perplexed",translator:"Michael Friedländer",translated:"《迷途指津》Friedländer 英译",locator:"About this eBook / Translator, Uniform Title, Edition"},
 {id:"34206",work:"work:catalog:world_ar-nights",title:"一千零一夜",original:"ar",alias:"ألف ليلة وليلة Arabian Nights",translator:"Edward William Lane",translated:"《一千零一夜》Lane 英译第一卷",locator:"About this eBook / Translator and Title (Vol. I)"},
 {id:"25694",work:"work:pg:1045",title:"Venus and Adonis",original:"en",alias:"维纳斯与阿多尼斯",translator:"François Guizot",translated:"《维纳斯与阿多尼斯》Guizot 法译",locator:"About this eBook / Translator and Language；电子版扉页 / Didier, vol. 8, 1863"},
] as const;
export const classicalBatches:CatalogBatch[]=items.map(item=>{
 const source="classical:pg:"+item.id,translation="translation:classical:pg:"+item.id,edition="edition:classical:pg:"+item.id,translator="author:classical:"+item.id;
 const language=item.id==="25694"?"fr":"en";
 return {id:source,mode:"bibliographic",nodes:[
  {id:item.work,kind:"work",name:item.title,language:item.original,aliases:[item.alias]},
  {id:translator,kind:"person",name:item.translator,aliases:[]},
  {id:translation,kind:"translation",name:item.translated,language,aliases:[]},
  {id:edition,kind:"edition",name:item.translated+"（Gutenberg 电子版）",language,aliases:[item.id]},
 ],sources:[{id:source,title:item.translated+" · Gutenberg "+item.id,publisher:"Project Gutenberg",
 url:"https://www.gutenberg.org/ebooks/"+item.id,locator:item.locator,version:"Gutenberg:"+item.id,
 license:"公开书目事实",licenseUrl:"https://www.gutenberg.org/ebooks/offline_catalogs.html"}],claims:[
  {from:translator,to:translation,predicate:"translates",source,locator:item.locator,evidence:"书目登记的译者。",origin:"catalog",review:"checked"},
  {from:translation,to:item.work,predicate:"translationOf",source,locator:item.locator,evidence:"书目登记的译作与原作对应关系。",origin:"catalog",review:"checked"},
  {from:edition,to:translation,predicate:"editionOf",source,locator:item.locator,evidence:"该电子版收录此译作。",origin:"catalog",review:"checked"},
 ]};
});

const guide="work:classical:guide";
const guideSource="loc:2021667527";
const hebrewGuide="translation:guide:ibn-tibbon";
const author="author:maimonides", translator="author:samuel-ibn-tibbon";
const manuscript="edition:loc:2021667527";
classicalBatches.push({
 id:guideSource,mode:"bibliographic",
 nodes:[
  {id:author,kind:"person",name:"迈蒙尼德",aliases:["Moses Maimonides","Moses ben Maimon"]},
  {id:translator,kind:"person",name:"撒母耳·伊本·提本",aliases:["Samuel ibn Tibbon"]},
  {id:hebrewGuide,kind:"translation",name:"《迷途指津》伊本·提本希伯来语译本",language:"he",aliases:["Moreh Nevukhim","מורה נבוכים"]},
  {id:manuscript,kind:"edition",name:"《迷途指津》犹太阿拉伯语手稿",language:"jrb",aliases:["LCCN 2021667527"]},
 ],
 sources:[{id:guideSource,title:"The Guide to the Perplexed",publisher:"Library of Congress / National Library of Israel",
  url:"https://www.loc.gov/item/2021667527/",locator:"About this Item / Summary, Names, Notes, Language",
  version:"LCCN 2021667527",license:"公开馆藏书目事实",licenseUrl:"https://www.loc.gov/item/2021667527/#rights-and-access"}],
 claims:[
  {from:author,to:guide,predicate:"authorship",source:guideSource,locator:"Names",evidence:"馆藏目录将迈蒙尼德列为作者。",origin:"catalog",review:"checked"},
  {from:translator,to:hebrewGuide,predicate:"translates",source:guideSource,locator:"Summary / Samuel ibn Tibbon",evidence:"馆藏说明记载伊本·提本于 1204 年完成希伯来语译本。",origin:"catalog",review:"checked"},
  {from:hebrewGuide,to:guide,predicate:"translationOf",source:guideSource,locator:"Summary and Language",evidence:"馆藏说明记载原作与希伯来语译本的关系。",origin:"catalog",review:"checked"},
  {from:manuscript,to:guide,predicate:"editionOf",source:guideSource,locator:"Notes and Language",evidence:"页面登记以色列国家图书馆收藏的犹太阿拉伯语手稿。",origin:"catalog",review:"checked"},
 ],
});
