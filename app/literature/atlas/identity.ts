import {works} from "../data.ts";

const workOverrides:Record<string,string>={
 genji:"work:genji",makura:"work:pillow-book",
 research_3:"work:kawabata:雪国",
 research_12:"work:soseki:我是猫",
 research_21:"work:kawabata:伊豆的舞女",
 kokoro:"work:soseki:心",
 kawabata:"work:kawabata-lecture",
 "world_en-pride":"work:austen:傲慢与偏见",
 "world_de-werther":"work:goethe:少年维特的烦恼",
 "world_es-quijote":"work:cervantes:堂吉诃德",
 "world_ru-war":"work:tolstoy:战争与和平",
};
const authorOverrides:Record<string,string>={
 genji:"author:murasaki",makura:"author:sei-shonagon",
 "world_es-soledad":"author:garcia-marquez",
 research_3:"author:kawabata",research_20:"author:kawabata",research_21:"author:kawabata",kawabata:"author:kawabata",
 research_12:"author:soseki",kokoro:"author:soseki",
 research_4:"author:akutagawa",research_17:"author:akutagawa",akutagawa:"author:akutagawa",
 research_6:"author:mishima",research_22:"author:mishima",
 "world_en-hamlet":"author:shakespeare","world_en-pride":"author:austen",
 "world_de-faust":"author:goethe","world_de-werther":"author:goethe","world_de-metamorphosis":"author:kafka",
 "world_fr-tartuffe":"author:moliere","world_fr-miserables":"author:hugo",
 "world_es-quijote":"author:cervantes","world_es-lorca":"author:lorca",
 "world_ru-onegin":"author:pushkin","world_ru-war":"author:tolstoy",
};
export const authorAliases:Record<string,string>={
 "author:soseki":"夏目漱石 Natsume Sōseki Natsume Soseki",
 "author:kawabata":"Kawabata Yasunari Yasunari Kawabata",
 "author:akutagawa":"芥川龍之介 Akutagawa Ryūnosuke",
 "author:mishima":"三島由紀夫 Mishima Yukio Yukio Mishima",
};
const unattributed=new Set(["作者未详","多位作者","多位歌人"]);

export const catalogWorks=works.filter(work=>work.category==="文学").map(work=>({
 work,
 id:workOverrides[work.id]??"work:catalog:"+work.id,
 authorId:unattributed.has(work.author)?null:authorOverrides[work.id]??"author:catalog:"+work.id,
}));
const materialIdentities=new Map(catalogWorks.map(entry=>[entry.work.id,entry]));
export const identityForMaterial=(id:string)=>materialIdentities.get(id);
export const entityHref=(id:string)=>"/literature?"+new URLSearchParams({entity:id})+"#relations";
export const readerHref=(id:string)=>"/literature?"+new URLSearchParams({work:id})+"#reader";
export const graphHref=(id:string)=>"/?kgFocus="+encodeURIComponent("domain_entity:"+JSON.stringify([id]))+"#knowledge-graph";
