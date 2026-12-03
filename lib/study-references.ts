import {works} from "../app/literature/data.ts";
import {readerHref} from "../app/literature/atlas/identity.ts";

const catalog:Record<string,string[]>={
 "物哀":["genji","norinaga"],
 "源氏物语":["genji"],
 "平安文学":["genji","makura"],
 "和歌":["manyoshu"],
 "日本禅宗":["research_25","kawabata"],
 "侘茶":["research_23"],
 "夏目漱石":["kokoro","research_12"],
 "川端康成":["research_3","research_21","kawabata"],
 "日本人口结构":["japan_stats_0","japan_stats_3"],
 "日本能源政策":["research_30","japan_stats_2"],
};
export function studyReferences(tags:{tag:string;subject:string;uniqueWrong:number;sources:{id:string;kind:string}[]}[]){
 return tags.flatMap(t=>{
  if(t.uniqueWrong<2||!Object.hasOwn(catalog,t.tag)||!t.sources.length)return [];
  const materials=catalog[t.tag].flatMap(id=>{const work=works.find(w=>w.id===id);return work?[{id,title:work.title,href:readerHref(id)}]:[];});
  return materials.length?[{tag:t.tag,subject:t.subject,uniqueWrong:t.uniqueWrong,materials,sources:t.sources}]:[];
 }).slice(0,6);
}
