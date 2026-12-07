import type {CatalogBatch,CatalogNode,Claim} from "./catalog-import.ts";

const source="pg:23684:keats";
const author="author:pg:Keats, John";
const collection="work:keats:lamia-1820";
const printed="edition:keats:lamia-1820";
const reprint="edition:keats:lamia-1909";
const digital="edition:pg:23684";
const url="https://www.gutenberg.org/cache/epub/23684/pg23684-images.html";
const poems=[
 ["lamia","拉弥亚","Lamia","叙事诗",3],["isabella","伊莎贝拉","Isabella; or, The Pot of Basil","叙事诗",47],
 ["eve-of-st-agnes","圣艾格尼丝之夜","The Eve of St. Agnes","叙事诗",81],
 ["nightingale","夜莺颂","Ode to a Nightingale","颂诗",107],["grecian-urn","希腊古瓮颂","Ode on a Grecian Urn","颂诗",113],
 ["psyche","普赛克颂","Ode to Psyche","颂诗",117],["autumn","秋颂","To Autumn","颂诗",137],
 ["melancholy","忧郁颂","Ode on Melancholy","颂诗",140],
] as const;
const claim=(from:string,to:string,predicate:Claim["predicate"],locator:string,evidence:string):Claim=>
 ({from,to,predicate,source,locator,evidence,origin:"catalog",review:"checked"});
const nodes:CatalogNode[]=[
 {id:author,kind:"person",name:"Keats, John",aliases:["John Keats","约翰·济慈"]},
 {id:collection,kind:"work",name:"Lamia, Isabella, The Eve of St. Agnes, and Other Poems",language:"en",aliases:["济慈 1820 年诗集"],genre:"诗集"},
 {id:printed,kind:"edition",name:"济慈诗集（1820 年伦敦版）",language:"en",aliases:[]},
 {id:reprint,kind:"edition",name:"济慈诗集（1909 年 M. Robertson 校注版）",language:"en",aliases:[]},
 {id:digital,kind:"edition",name:"Keats: Poems Published in 1820（古登堡电子版）",language:"en",aliases:["23684"]},
];
const claims=[
 claim(author,collection,"authorship","1820 title page","扉页署名 John Keats。"),
 claim(printed,collection,"editionOf","1820 title page","Taylor and Hessey 版。"),
 claim(reprint,collection,"editionOf","1909 title page and Preface","M. Robertson 的校注版。"),
 claim(reprint,printed,"printBasis","1909 Preface","校注本前言指明以大英博物馆藏 1820 年版为书目底本。"),
 claim(digital,reprint,"digitizedFrom","Project Gutenberg ebook header / 1909 title page","电子版记录 1909 年编辑本扉页。"),
];
for(const [id,name,alias,genre,page] of poems){
 const poem="work:keats:"+id;
 nodes.push({id:poem,name,kind:"work",language:"en",genre,aliases:[alias]});
 claims.push(claim(author,poem,"authorship","1820 title page and contents p. "+page,alias),
  claim(poem,collection,"collectedIn","1909 Contents / p. "+page,"目录中保有独立篇名。"));
}
export const keatsPublication:CatalogBatch={id:source,mode:"bibliographic",nodes,claims,sources:[{
 id:source,title:"Keats: Poems Published in 1820",publisher:"Project Gutenberg",url,locator:"Title pages / Preface / Contents",
 version:"Gutenberg 23684 / Clarendon Press 1909",license:"仅用开放书目字段及题名",licenseUrl:"https://www.gutenberg.org/ebooks/offline_catalogs.html",
}]};
