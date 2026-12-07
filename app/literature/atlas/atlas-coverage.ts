import {atlasAuthors,atlasEvents,atlasPlaces,atlasSources,type AtlasAuthor,type AtlasEvent,type AtlasPlace,type AtlasSource} from "./data.ts";

const additions:AtlasPlace[]=[
 {id:"aracataca",name:"阿拉卡塔卡",localName:"Aracataca",country:"哥伦比亚",lat:10.5906,lon:-74.1877,precision:"city",note:"镇中心代表坐标。"},
 {id:"brussels",name:"布鲁塞尔",localName:"Bruxelles",country:"比利时",lat:50.85045,lon:4.34878,precision:"city",note:"城市中心代表坐标。"},
 {id:"buenos-aires",name:"布宜诺斯艾利斯",localName:"Buenos Aires",country:"阿根廷",lat:-34.61315,lon:-58.37723,precision:"region",note:"布宜诺斯艾利斯地区代表点，童年经历具体指附近的班菲尔德。"},
];
const authorAdditions:AtlasAuthor[]=[
 {id:"garcia-marquez",name:"加夫列尔·加西亚·马尔克斯",originalName:"Gabriel García Márquez",language:"es",
  period:"拉丁美洲文学爆炸",birthYear:1927,deathYear:2014,birthPlaceId:"aracataca",
  summary:"哥伦比亚小说家、记者。早年在哥伦比亚加勒比地区生活，后来在多国写作。",
  sourceIds:["atlas-marquez-cervantes"],
  locations:[{placeId:"aracataca",role:"出生地",startYear:1927,endYear:1927,sourceId:"atlas-marquez-cervantes",note:"1927 年出生于阿拉卡塔卡。"}]},
 {id:"cortazar",name:"胡利奥·科塔萨尔",originalName:"Julio Cortázar",language:"es",
  period:"拉丁美洲文学爆炸",birthYear:1914,deathYear:1984,birthPlaceId:"brussels",
  summary:"阿根廷小说家和译者。生于比利时，童年在阿根廷度过，后来主要在巴黎生活。",
  sourceIds:["atlas-cortazar-cervantes","atlas-cortazar-argentina"],
  locations:[
   {placeId:"brussels",role:"出生地",startYear:1914,endYear:1914,sourceId:"atlas-cortazar-cervantes",note:"1914 年出生于布鲁塞尔。"},
   {placeId:"buenos-aires",role:"居住地",startYear:1918,sourceId:"atlas-cortazar-argentina",note:"1918 年随家人回到阿根廷，在布宜诺斯艾利斯地区的班菲尔德度过童年。"},
   {placeId:"paris",role:"居住地",startYear:1951,endYear:1984,sourceId:"atlas-cortazar-cervantes",note:"1951 年起旅居海外，主要居住在巴黎，1984 年在当地逝世。"},
  ]},
];
const sourceAdditions:AtlasSource[]=[
 {id:"atlas-marquez-cervantes",title:"Gabriel García Márquez. Biografía",publisher:"塞万提斯学院",url:"https://www.cervantes.es/bibliotecas_documentacion_espanol/creadores/garcia_marquez_gabriel.htm",note:"生卒地点、年份和《百年孤独》出版年。"},
 {id:"atlas-cortazar-cervantes",title:"Julio Cortázar. Biografía",publisher:"塞万提斯学院",url:"https://www.cervantes.es/bibliotecas_documentacion_espanol/creadores/cortazar_julio.htm",note:"生卒地点、巴黎居住经历与《跳房子》出版年。"},
 {id:"atlas-cortazar-argentina",title:"Cortázar, maestro del cuento moderno",publisher:"阿根廷政府",url:"https://www.argentina.gob.ar/noticias/cortazar-maestro-del-cuento-moderno",note:"童年时期在班菲尔德生活。"},
];
const newEvents:AtlasEvent[]=[
 {id:"atlas-marquez-birth",authorId:"garcia-marquez",year:1927,kind:"life",title:"出生于阿拉卡塔卡",description:"加西亚·马尔克斯出生于哥伦比亚加勒比地区的阿拉卡塔卡。",placeId:"aracataca",sourceId:"atlas-marquez-cervantes"},
 {id:"atlas-marquez-solitude",authorId:"garcia-marquez",year:1967,kind:"work",title:"《百年孤独》出版",description:"《百年孤独》首次出版。",sourceId:"atlas-marquez-cervantes"},
 {id:"atlas-cortazar-birth",authorId:"cortazar",year:1914,kind:"life",title:"出生于布鲁塞尔",description:"科塔萨尔出生于比利时布鲁塞尔。",placeId:"brussels",sourceId:"atlas-cortazar-cervantes"},
 {id:"atlas-cortazar-hopscotch",authorId:"cortazar",year:1963,kind:"work",title:"《跳房子》出版",description:"科塔萨尔出版长篇小说《跳房子》。",sourceId:"atlas-cortazar-cervantes"},
];

export const mapAuthors=[...atlasAuthors,...authorAdditions];
export const mapPlaces=[...atlasPlaces,...additions];
export const mapSources=[...atlasSources,...sourceAdditions];
export const mapEvents=[...atlasEvents,...newEvents];
export const mapCoordinateSources:Record<string,string>={
 aracataca:"https://mapcarta.com/es/Aracataca",
 brussels:"https://www.geonames.org/2800866/brussels.html",
 "buenos-aires":"https://www.geonames.org/3435910/buenos-aires.html",
};
export const atlasBirthEras=[
 {id:"early",label:"1800 年以前"},
 {id:"nineteenth",label:"1800–1899 年"},
 {id:"modern",label:"1900 年起"},
 {id:"unknown",label:"年代待考"},
] as const;
export function atlasBirthEra(year:number|undefined){
 if(year===undefined)return "unknown";
 if(year<1800)return "early";
 return year<1900?"nineteenth":"modern";
}

export const eventReadings:Record<string,string>={
 "atlas-marquez-solitude":"work:catalog:world_es-soledad",
 "atlas-cortazar-hopscotch":"work:cortazar:hopscotch",
};

// These are reading shortcuts for writers without reviewed experiences in this map.
export const unmappedReadings=[
 {author:"author:nobel:854",work:"work:llosa:city-dogs",name:"巴尔加斯·略萨",title:"城市与狗",language:"es"},
 {author:"author:carlos-fuentes",work:"work:fuentes:aura",name:"卡洛斯·富恩特斯",title:"奥拉",language:"es"},
 {author:"author:akutagawa",work:"work:catalog:research_17",name:"芥川龙之介",title:"罗生门",language:"ja"},
] as const;
export const atlasStarHref=(id:string)=>"/literature?"+new URLSearchParams({star:id})+"#stars";
