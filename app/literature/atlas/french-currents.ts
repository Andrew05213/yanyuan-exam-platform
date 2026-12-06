import type {Entity,Relation,Source} from "./network.ts";

const ministry="https://histoiredesarts.culture.gouv.fr/Fiches-reperes/Litterature";
const sources=[
 ["romanticism","法国文化部 · 浪漫主义","法国文化部",ministry,"XIXe siècle / Romantisme / Le drame romantique"],
 ["hugo-novels","法国文化部 · 浪漫时代的小说","法国文化部",ministry,"XIXe siècle / Réalisme et naturalisme / Le roman historique"],
 ["naturalism","法国文化部 · 自然主义与左拉","法国文化部",ministry,"XIXe siècle / Réalisme et naturalisme / Émile Zola"],
 ["rebours","法国国家图书馆 · À rebours（1884）","Bibliothèque nationale de France","https://catalogue.bnf.fr/ark:/12148/cb30631441z","Notice FRBNF30631441 / Auteur, Titre(s), Publication"],
 ["decadence","法国颓废文学中的于斯曼与《逆流》","The Guardian","https://www.theguardian.com/artanddesign/2025/jan/21/orgies-vampires-tortoises-its-time-we-buried-the-myths-of-decadence-in-art","评介正文 / 于斯曼、《逆流》及法国颓废美学"],
 ["existentialism","法国文化部 · 介入、存在主义与荒诞","法国文化部",ministry,"XXème / Engagement, existentialisme et absurde"],
 ["modern-poetry","法国文化部 · 阿波利奈尔与诗歌新精神","法国文化部",ministry,"XXème / Ruptures / Apollinaire et l'esprit nouveau en poésie"],
 ["modern-novel","法国文化部 · 普鲁斯特与现代小说","法国文化部",ministry,"XXème / Ruptures / Marcel Proust et le roman moderne"],
] as const;
export const frenchSources:Source[]=sources.map(([id,title,publisher,url,locator])=>({
 id:"french-current:"+id,title,publisher,editor:publisher,url,locator,language:"见原资料",year:"见原资料",
 note:"记录书目事实或所引资料的文学史分类。",license:"仅收录题名、书目事实与编辑转述",licenseUrl:url,
}));
const person=(id:string,name:string,alias:string):Entity=>({id,name,alias,kind:"作家",country:"法国"});
const work=(id:string,name:string,alias:string,genre:string):Entity=>({id:"work:french:"+id,name,alias,genre,kind:"作品",country:"法国",language:"fr"});
const current=(id:string,name:string,alias:string):Entity=>({id:"school:french-"+id,name,alias,kind:"流派",country:"法国"});
export const frenchEntities:Entity[]=[
 current("romanticism","法国浪漫主义","Romantisme français"),
 current("naturalism","法国自然主义","Naturalisme français"),
 current("decadence","法国颓废派","Décadence littéraire française"),
 current("existentialism","法国存在主义","Existentialisme français"),
 current("modernism","法国文学现代主义","Modernisme français · ruptures littéraires"),
 person("author:zola","埃米尔·左拉","Émile Zola"),
 person("author:huysmans","若里-卡尔·于斯曼","Joris-Karl Huysmans"),
 person("author:apollinaire","纪尧姆·阿波利奈尔","Guillaume Apollinaire"),
 person("author:proust","马塞尔·普鲁斯特","Marcel Proust"),
 work("hernani","欧那尼","Hernani 埃尔纳尼","戏剧"),
 work("notre-dame","巴黎圣母院","Notre-Dame de Paris","小说"),
 work("assommoir","小酒店","L’Assommoir","小说"),
 work("bonheur","妇女乐园","Au Bonheur des dames","小说"),
 work("rebours","逆流","À rebours 逆俗","小说"),
 work("etre-neant","存在与虚无","L’Être et le Néant","哲学著作"),
 work("alcools","醇酒集","Alcools 酒精集","诗集"),
 work("recherche","追忆似水年华","À la recherche du temps perdu","小说"),
];
const descriptions=[
 ["romanticism","author:hugo","work:french:hernani","推动","文化部将《欧那尼》的首演置于法国浪漫主义戏剧形成的关键时刻。"],
 ["hugo-novels","author:hugo","work:french:notre-dame","小说举例","文化部以《巴黎圣母院》说明浪漫时代的历史小说。"],
 ["hugo-novels","author:hugo","work:catalog:world_fr-miserables","小说举例","文化部在同一段落列出《悲惨世界》。"],
 ["naturalism","author:zola","work:french:assommoir","推动","文化部以左拉的实验小说方法介绍自然主义，并列出《小酒店》。"],
 ["naturalism","author:zola","work:french:bonheur","小说举例","文化部在左拉条目中列出《妇女乐园》。"],
 ["decadence","author:huysmans","work:french:rebours","文学史归类","此评介用《逆流》说明法国十九世纪末的颓废美学。"],
 ["existentialism","author:nobel:637","work:french:etre-neant","理论阐述","文化部以萨特的《存在与虚无》说明法国存在主义理论。"],
 ["modernism","author:apollinaire","work:french:alcools","诗歌革新","文化部把《醇酒集》视为法国现代诗歌变革的标志。"],
 ["modernism","author:proust","work:french:recherche","小说革新","文化部以《追忆似水年华》的叙事结构和叙述视角说明现代小说的革新。"],
] as const;
export const frenchRelations:Relation[]=descriptions.flatMap(([currentId,author,workId,kind,evidence])=>{
 const subject=currentId==="hugo-novels"?"romanticism":currentId;
 const sourceId=currentId==="modernism"?(author==="author:proust"?"modern-novel":"modern-poetry"):currentId;
 const source=frenchSources.find(row=>row.id==="french-current:"+sourceId)!;
 const authorship=sourceId==="decadence"?frenchSources.find(row=>row.id==="french-current:rebours")!:source;
 return [
  {from:author,to:workId,type:"创作",source:authorship.id,locator:authorship.locator,
   evidence:"资料载明该作品与作者。",status:"机构资料支持"},
  {from:workId,to:"school:french-"+subject,type:kind,source:source.id,locator:source.locator,
   evidence,status:"具出处的文学史分类"},
 ];
});
