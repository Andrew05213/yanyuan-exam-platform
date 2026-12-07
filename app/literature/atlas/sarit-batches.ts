import works from "./sarit-sanskrit.json" with {type:"json"};
import type {CatalogBatch,CatalogNode,Claim} from "./catalog-import.ts";

const rev="1eac9ee0b055c8d11147edac4a75c76008ccc363";
export const saritBatches:CatalogBatch[]=works.map(row=>{
 const id="sarit:"+row.id, work="work:"+id, edition="edition:"+id;
 const author="author:sarit:"+row.author;
 const nodes:CatalogNode[]=[
  {id:work,kind:"work",name:row.title,language:"sa",genre:row.genre,aliases:[row.id]},
  {id:edition,kind:"edition",name:row.title+"（SARIT 电子版本）",language:"sa",aliases:[]},
  {id:author,kind:"person",name:row.author,aliases:[]},
 ];
 const claim=(from:string,to:string,predicate:Claim["predicate"],locator:string,evidence:string):Claim=>
  ({from,to,predicate,source:id,locator,evidence,origin:"catalog",review:"checked"});
 return {id,mode:"bibliographic",nodes,sources:[{
  id,title:row.title+" · SARIT",publisher:"SARIT · Search and Retrieval of Indic Texts",
  url:"https://github.com/sarit/SARIT-corpus/blob/"+rev+"/"+row.id+".xml",
  locator:"TEI titleStmt / title, author；text @xml:lang",version:rev,
  license:"提取的 TEI 书目字段沿用 CC BY-SA "+row.license,licenseUrl:"https://creativecommons.org/licenses/by-sa/"+row.license+"/",
 }],claims:[
  claim(author,work,row.anthology?"compiles":row.traditional?"attribution":"authorship",
   "titleStmt / author（原作署名）",row.author),
  claim(edition,work,"editionOf","titleStmt / title；text @xml:lang","SARIT 梵语电子抄本载有该作品。"),
 ]};
});
