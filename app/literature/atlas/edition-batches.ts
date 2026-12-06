import type {CatalogBatch,CatalogNode,Claim,Predicate} from "./catalog-import.ts";

const licenseUrl="https://standardebooks.org/about/standard-ebooks-and-the-public-domain";
const books=[
 {key:"kusamakura",repo:"natsume-soseki_kusamakura_takahashi-kazutomo",rev:"e22e998d294b96d1c988b25baa40eecb15863910",title:"草枕",aliases:["Kusamakura","草枕"],language:"ja",author:["author:soseki","夏目漱石","Natsume Sōseki"],translator:["author:takahashi-kazutomo","Takahashi Kazutomo","Takahashi Kazutomo"],translation:"《草枕》高桥英译"},
 {key:"tao-te-ching",repo:"laozi_tao-te-ching_james-legge",rev:"ead51357eae472555c91d4627ae2b3d3f1f57b25",title:"道德经",aliases:["道德經","Tao Te Ching"],language:"zh",author:["author:laozi","老子","Laozi"],translator:["author:james-legge","理雅各","James Legge"],translation:"《道德经》理雅各英译"},
 {key:"book-of-tea",repo:"okakura-kakuzo_the-book-of-tea",rev:"3d853dee3569df3f9662ec00f48be4dbb5863df1",title:"茶之书",aliases:["The Book of Tea","茶之書"],language:"en",author:["author:okakura-kakuzo","冈仓觉三","Okakura Kakuzō"]},
] as const;
export const editionBatches:CatalogBatch[]=books.map(book=>{
 const from="work:"+book.key,edition="edition:se:"+book.key,source="se:"+book.key;
 const people=(p:readonly [string,string,string]):CatalogNode=>({id:p[0],kind:"person",name:p[1],aliases:[p[2]]});
 const nodes:CatalogNode[]=[people(book.author),{kind:"work",id:from,name:book.title,aliases:[...book.aliases],language:book.language},
 {kind:"edition",id:edition,name:book.title+"（Standard Ebooks 电子版）",language:"en",aliases:[book.repo]}];
 const claims:Claim[]=[];
 function claim(a:string,b:string,predicate:Predicate,locator:string,evidence:string){
  claims.push({from:a,to:b,predicate,source,locator,evidence,origin:"catalog",review:"checked"});
 }
 claim(book.author[0],from,book.key==="tao-te-ching"?"attribution":"authorship","package/metadata/dc:creator","电子版署名 "+book.author[2]+"。");
 if("translator" in book){
  const tr="translation:"+book.repo;
  nodes.push(people(book.translator),{kind:"translation",id:tr,name:book.translation,language:"en",aliases:[book.aliases[0]+" "+book.translator[2]]});
  claim(book.translator[0],tr,"translates","package/metadata · contributor + role trl","译者栏署名 "+book.translator[2]+"。");
  claim(tr,from,"translationOf","package/metadata · title, creator, contributor, language","此英译对应《"+book.title+"》。");
  claim(edition,tr,"editionOf","package/metadata · identifier, language, contributor","电子版收录此英译。");
 }else claim(edition,from,"editionOf","package/metadata · identifier, language, creator","电子版收录冈仓的英语原作。");
 return {id:source,mode:"bibliographic",nodes,claims,sources:[{id:source,title:book.title+" · 出版者书目元数据",publisher:"Standard Ebooks",url:"https://github.com/standardebooks/"+book.repo+"/blob/"+book.rev+"/src/epub/content.opf",locator:"EPUB package / metadata",version:book.rev,license:"CC0-1.0",licenseUrl}]};
});

