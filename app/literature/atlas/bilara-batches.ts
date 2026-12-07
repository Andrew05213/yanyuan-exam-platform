import collections from "./bilara-pali.json" with {type:"json"};
import type {CatalogBatch,Claim,CatalogNode,CatalogSource} from "./catalog-import.ts";

const rev="7a22a3a7a610be631b2e4fed1caf08867138c74d";
const base="https://github.com/suttacentral/bilara-data/blob/"+rev+"/";
const titleAliases:Record<string,string>={
 dn:"长部",mn:"中部",sn:"相应部",ud:"自说经",iti:"如是语经",snp:"经集",
 dn1:"梵网经",dn16:"大般涅槃经",mn10:"念处经",mn118:"入出息念经", "sn22.59":"无我相经", "sn56.11":"转法轮经",
};
type Translation={id:string;author:string;authorId:string;language:string;path:string};
function source(id:string,title:string,path:string,locator:string):CatalogSource{
 return {id,title,publisher:"SuttaCentral · Bilara",url:base+path,locator,version:rev,
  license:"CC0 · 仅采用题名、编目号与具名翻译事实",licenseUrl:"https://creativecommons.org/publicdomain/zero/1.0/"};
}
const translationId=(t:Translation,uid:string)=>"translation:bilara:"+t.id+":"+uid;
export const bilaraBatches:CatalogBatch[]=collections.flatMap(collection=>{
 const book="work:bilara:"+collection.id;
 return collection.readings.map((item):CatalogBatch=>{
  const work="work:bilara:"+item.id;
  const src="bilara:root:"+item.id;
  const genre=collection.id==="snp"||collection.id==="ud"?"巴利诗偈与经文":"巴利经文";
  const nodes:CatalogNode[]=[
   {id:book,kind:"work",name:collection.title,aliases:[collection.englishTitle,titleAliases[collection.id]],language:"pi",genre:"巴利经集"},
   {id:work,kind:"work",name:item.title,aliases:[item.id,...titleAliases[item.id]?[titleAliases[item.id]]:[]],language:"pi",genre},
  ];
  const sources=[source(src,item.title,item.path,"Mahāsaṅgīti 根本经文 / 标题段 "+item.id+":0.x")];
  const claims:Claim[]=[];
  function claim(from:string,to:string,predicate:Claim["predicate"],sourceId:string,locator:string,evidence:string,referenceUrl?:string){
   claims.push({from,to,predicate,source:sourceId,locator,evidence,referenceUrl,origin:"catalog",review:"checked"});
  }
  claim(work,book,"collectedIn",src,"根本经文 / 经题及目录路径",item.id+" 收在 "+collection.title+"。");
  function translate(t:Translation,basis:string|null){
   const author="author:bilara:"+t.authorId, translation=translationId(t,item.id), id="bilara:"+t.id+":"+item.id;
   const locator="Bilara _publication.json / "+t.id+" / author_name, translation_process";
   sources.push(source(id,item.title+" · "+t.author,t.path,locator));
   nodes.push({id:author,kind:"person",name:t.author,aliases:[]},
    {id:translation,kind:"translation",name:item.title+"（"+t.author+" 译）",aliases:[item.id],language:t.language});
   claim(author,translation,"translates",id,locator,"具名译者 "+t.author+"。",base+"_publication.json");
   claim(translation,basis??work,basis?"translationBasis":"translationOf",id,locator,
    basis?"出版说明列巴利底本，同时说明译作主要依据 Sujato 英译。":"出版说明明示译自巴利语根本。",base+"_publication.json");
  }
  translate(item.english,null);
  if("german" in item&&item.german)translate(item.german,translationId(item.english,item.id));
  return {id:src,mode:"bibliographic",nodes,sources,claims};
 });
});
