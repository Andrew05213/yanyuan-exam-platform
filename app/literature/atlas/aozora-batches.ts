import cards from "./aozora-cards.json" with {type:"json"};
import type {CatalogBatch,Claim} from "./catalog-import.ts";

const licenseUrl="https://www.aozora.gr.jp/guide/kijyunn.html";
const authors:Record<number,[string,string]>={
  35:["catalog:research_5","太宰治"],38:["catalog:research_14","国木田独步"],50:["catalog:research_15","泉镜花"],81:["catalog:research_19","宫泽贤治"],
  94:["poe","埃德加·爱伦·坡"],129:["catalog:research_13","森鸥外"],315:["catalog:research_13","森鸥外"],
  148:["soseki","夏目漱石"],238:["okakura-kakuzo","冈仓觉三"],1347:["okakura-kakuzo","冈仓觉三"],
  879:["akutagawa","芥川龙之介"],1124:["lu-xun","鲁迅"],1383:["catalog:research_8","谷崎润一郎"],
  1235:["kafka","弗朗茨·卡夫卡"],1758:["catalog:world_de-buddenbrooks","托马斯·曼"],
};

// Shared claims use the lowest catalog card as the citation, so a book
// containing many short stories contributes one publisher-to-edition claim.
const printSources=new Map<string,number>();
const printContents=new Map<string,number>();
for(const card of cards){
 if(!card.print)continue;
 const key=card.print.key;
 const content=card.roles.some(([,role])=>role==="翻訳者")?"translation:aozora:"+card.card:card.work;
 printSources.set(key,Math.min(printSources.get(key)??Infinity,card.card));
 const member=JSON.stringify([key,content]);
 printContents.set(member,Math.min(printContents.get(member)??Infinity,card.card));
}
export const aozoraBatches:CatalogBatch[]=cards.map(card=>{
 const source="aozora:"+card.card,edition="edition:"+source,translation="translation:"+source;
 const batch:CatalogBatch={id:source,mode:"bibliographic",nodes:[
  {id:card.work,kind:"work",name:card.name,language:card.language,aliases:card.language==="ja"?[card.title,card.reading]:[card.workAlias??card.original]},
  {id:edition,kind:"edition",name:card.title+"（青空文库 "+card.card+"）",language:"ja",aliases:[card.reading]},
 ],claims:[],sources:[{
  id:source,title:card.title+" · 図書カード "+card.card,publisher:"青空文库（青空文庫）",
  url:card.url,locator:"作品データ・作家データ・底本データ",version:source+"@"+card.revised,
  license:"CC BY 4.0（书目卡元数据）",licenseUrl,
 }]};
 const roles=new Map<string,string>();
 for(const [value,role,native,roman] of card.roles){
  const key=Number(value);
  const [id,name]=authors[key]??["aozora-"+key,String(native)];
  const person="author:"+id;
  batch.nodes.push({id:person,kind:"person",name,aliases:[String(native),String(roman)]});
  roles.set(person, String(role));
 }
 const translationNames=[...roles].filter(([,role])=>role==="翻訳者").map(([id])=>batch.nodes.find(n=>n.id===id)!.name);
 const claim=(from:string,to:string,predicate:Claim["predicate"],locator:string,evidence:string)=>{
  batch.claims.push({from,to,predicate,source,locator,evidence,origin:"catalog",review:"checked"});
 };
 for(const [id,role] of roles){
  if(role==="著者")claim(id,card.work,"authorship","作家データ → 著者","青空文库书目卡登记的作者。");
  else claim(id,translation,"translates","作家データ → 翻訳者","青空文库书目卡登记的日语译者。");
 }
 if(translationNames.length){
  batch.nodes.push({id:translation,kind:"translation",name:card.title+"（"+translationNames.join("、")+" 日译）",language:"ja",aliases:[card.title,card.reading,card.workAlias??card.original]});
  claim(translation,card.work,"translationOf","作品名・原題（如目录所载）・作家データ","此日语译本所对应的原作。");
 }
 claim(edition,translationNames.length?translation:card.work,"editionOf","図書カード番号・底本データ","电子版录入底本："+card.baseTitle+" · "+card.basePublisher+"。");
 if(card.print){
  const print=card.print;
  const base="edition:aozora-print:"+print.key,publisher="publisher:aozora:"+print.publisher;
  const content=translationNames.length?translation:card.work;
  batch.nodes.push(
   {id:base,kind:"edition",name:card.baseTitle+"（"+print.statement+"）",language:"und",aliases:[card.basePublisher]},
   {id:publisher,kind:"publisher",name:print.publisher,aliases:[]},
  );
  claim(edition,base,"digitizedFrom","底本データ → 入力に使用",card.baseTitle+" · "+print.statement+"。");
  if(printContents.get(JSON.stringify([print.key,content]))===card.card){
   claim(base,content,"editionOf","作品名・底本データ → 底本／入力に使用","青空文库卡将该文字录入定位到此印本。");
  }
  if(printSources.get(print.key)===card.card){
   claim(publisher,base,"published","底本データ → 出版社／初版発行日／入力に使用",card.basePublisher+" · 底本初版 "+print.date+"。");
  }
 }
 return batch;
});

export const aozoraBridges=cards.filter(card=>card.language!=="ja").map(card=>
 ["ja",card.language,"translation:aozora:"+card.card,card.work,"译自"] as const);
