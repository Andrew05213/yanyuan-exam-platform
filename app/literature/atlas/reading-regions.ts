import type {Entity,Relation,Source} from "./network.ts";

const marquez="author:garcia-marquez",cortazar="author:cortazar",fuentes="author:carlos-fuentes";
const llosa="author:nobel:854",asturias="author:nobel:641",oe="author:oe";
const kawabata="author:kawabata",mishima="author:mishima";
const rabassa="author:gregory-rabassa",kemp="author:lysander-kemp",nathan="author:john-nathan";
const atl="https://www.atanet.org/resources/in-memoriam/";
const rows=[
 ["boom-rabassa","Gregory Rabassa 译者纪念","美国翻译协会","en",atl,"跳房子、百年孤独、族长的秋天、酒吧长谈的英译署名"],
 ["boom-rabassa-recommendation","Gregory Rabassa 译介回顾","The Washington Post","en","https://www.washingtonpost.com/local/obituaries/gregory-rabassa-translator-of-latin-american-literary-masterworks-dies-at-94/2016/06/14/bb11e1cc-3242-11e6-8758-d58e76e11b12_story.html","科塔萨尔把拉巴萨推荐给加西亚·马尔克斯的段落"],
 ["boom-marquez","Interview with Gabriel García Márquez","联合国教科文组织","en","https://www.unesco.org/en/articles/interview-gabriel-garcia-marquez-0","开头与作家简介：《百年孤独》《族长的秋天》《一桩事先张扬的凶杀案》《没有人给他写信的上校》"],
 ["boom-cortazar","Julio Cortázar. Biografía","塞万提斯学院","es","https://www.cervantes.es/bibliotecas_documentacion_espanol/creadores/cortazar_julio.htm","生平：作品《跳房子》《动物寓言集》《八十个世界环游一天》等，以及翻译爱伦·坡的经历"],
 ["boom-fuentes","Carlos Fuentes. Biografía","塞万提斯学院","es","https://www.cervantes.es/bibliotecas_documentacion_espanol/biografias/praga_carlos_fuentes.htm","代表作及作品年表"],
 ["boom-aura","Aura / Guía de lectura","塞万提斯学院","es","https://brasilia.cervantes.es/imagenes/aura%20gu%C3%ADa%20de%20lectura.pdf","作家年表与《奥拉》的情节、叙述讨论"],
 ["boom-aura-kemp","Aura / 馆藏书目","Open Library","es","https://openlibrary.org/books/OL15050704M/Aura","Edition Availability 中具名译者 Lysander Kemp"],
 ["boom-llosa","Mario Vargas Llosa. Nota biobibliográfica","诺贝尔奖官网","es","https://www.nobelprize.org/prizes/literature/2010/7939-nota-biobibliografica-2010/","Obras en español / Obras en inglés：原作、对谈、文学评论与具名译本"],
 ["boom-asturias","Miguel Ángel Asturias / Obras completas","多米尼加国家图书馆","es","https://catalogo.bnphu.gob.do/cgi-bin/koha/opac-detail.pl?biblionumber=16982","第一卷目录列出《危地马拉传说》《总统先生》《玉米人》"],
 ["japan-oe-bib","Kenzaburo Oe – Bibliography","诺贝尔奖官网","en","https://www.nobelprize.org/prizes/literature/1994/oe/bibliography/","小说、短篇与散文选目"],
 ["japan-oe-study","Kenzaburo Oe: Laughing Prophet and Soulful Healer","诺贝尔奖官网","en","https://www.nobelprize.org/prizes/literature/1994/oe/article/","《万延元年的足球队》原题与 John Bester 英译"],
 ["japan-nathan","John Nathan / Publications","加州大学圣芭芭拉分校","en","https://eastasian.ucsb.edu/people/emeritus/john-nathan/","Book-Length Translations 中分别列出大江与三岛作品"],
 ["japan-nathan-memoir","A Reluctant Translator: Reflections from John Nathan","加州大学圣芭芭拉分校","en","https://www.eastasian.ucsb.edu/a-reluctant-translator-reflections-from-john-nathan/","纳坦谈《午后曳航》《个人的体验》《饲育》与《明暗》的翻译经历"],
 ["japan-kawabata-more","Yasunari Kawabata – Bibliography","诺贝尔奖官网","en","https://www.nobelprize.org/prizes/literature/1968/kawabata/bibliography/","原作与英译目录：The Sound of the Mountain、The Master of Go、Beauty and Sadness"],
] as const;
export const regionalSources:Source[]=rows.map(([id,title,publisher,language,url,locator])=>({
 id,title,publisher,editor:publisher,language,url,locator,year:"见出处",note:locator,
}));

type Original=readonly [author:string,id:string,name:string,alias:string,language:"es"|"ja",genre:string,source:string,year?:number];
const originals:Original[]=[
 [marquez,"work:marquez:patriarch","族长的秋天","El otoño del patriarca","es","长篇小说","boom-marquez"],
 [marquez,"work:marquez:chronicle","一桩事先张扬的凶杀案","Crónica de una muerte anunciada","es","小说","boom-marquez"],
 [marquez,"work:marquez:colonel","没有人给他写信的上校","El coronel no tiene quien le escriba","es","中篇小说","boom-marquez"],
 [cortazar,"work:cortazar:hopscotch","跳房子","Rayuela","es","长篇小说","boom-cortazar",1963],
 [cortazar,"work:cortazar:bestiary","动物寓言集","Bestiario · 动物志","es","短篇小说集","boom-cortazar",1951],
 [cortazar,"work:cortazar:around-the-day","八十个世界环游一天","La vuelta al día en ochenta mundos","es","杂纂","boom-cortazar",1967],
 [cortazar,"work:cortazar:62","62：组装模型","62, modelo para armar","es","长篇小说","boom-cortazar",1968],
 [cortazar,"work:cortazar:manuel","曼努埃尔之书","Libro de Manuel","es","长篇小说","boom-cortazar",1973],
 [fuentes,"work:fuentes:masked-days","蒙面岁月","Los días enmascarados","es","短篇小说集","boom-fuentes",1954],
 [fuentes,"work:fuentes:air-clear","最明净的地区","La región más transparente","es","长篇小说","boom-fuentes",1958],
 [fuentes,"work:fuentes:good-consciences","善良的良心","Las buenas conciencias","es","长篇小说","boom-fuentes",1959],
 [fuentes,"work:fuentes:artemio-cruz","阿尔特米奥·克罗斯之死","La muerte de Artemio Cruz","es","长篇小说","boom-fuentes",1962],
 [fuentes,"work:fuentes:aura","奥拉","Aura","es","中篇小说","boom-aura"],
 [llosa,"work:llosa:city-dogs","城市与狗","La ciudad y los perros","es","长篇小说","boom-llosa",1963],
 [llosa,"work:llosa:green-house","绿房子","La casa verde","es","长篇小说","boom-llosa",1966],
 [llosa,"work:llosa:cathedral","酒吧长谈","Conversación en la catedral · 大教堂谈话","es","长篇小说","boom-llosa",1969],
 [llosa,"work:llosa:war-end","世界末日之战","La guerra del fin del mundo","es","长篇小说","boom-llosa",1981],
 [llosa,"work:llosa:goat","山羊的盛宴","La fiesta del chivo","es","长篇小说","boom-llosa",2000],
 [llosa,"work:llosa:deicide","加西亚·马尔克斯：弑神史","García Márquez: historia de un deicidio","es","文学研究","boom-llosa",1971],
 [llosa,"work:llosa:temptation","不可能的诱惑","La tentación de lo imposible","es","文学评论","boom-llosa",2004],
 [asturias,"work:asturias:legends","危地马拉传说","Leyendas de Guatemala","es","传说集","boom-asturias"],
 [asturias,"work:asturias:president","总统先生","El señor presidente","es","长篇小说","boom-asturias"],
 [asturias,"work:asturias:maize","玉米人","Hombres de maíz","es","长篇小说","boom-asturias"],
 [oe,"work:oe:personal-matter","个人的体验","個人的な体験","ja","长篇小说","japan-oe-bib"],
 [oe,"work:oe:silent-cry","万延元年的足球队","万延元年のフットボール · The Silent Cry","ja","长篇小说","japan-oe-study"],
 [oe,"work:oe:nip-buds","拔去病芽，枪毙坏种","芽むしり仔撃ち","ja","长篇小说","japan-oe-bib"],
 [oe,"work:oe:rouse","新人啊，醒来吧","新しい人よ眼ざめよ","ja","小说","japan-nathan"],
 [oe,"work:oe:prize-stock","饲育","飼育 · Prize Stock · The Catch","ja","短篇小说","japan-nathan-memoir"],
 [mishima,"work:mishima:sailor","午后曳航","午後の曳航","ja","长篇小说","japan-nathan-memoir",1963],
 [kawabata,"work:kawabata:mountain-sound","山音","山の音","ja","长篇小说","japan-kawabata-more"],
 [kawabata,"work:kawabata:master-go","名人","名人 · 围棋名人","ja","小说","japan-kawabata-more"],
 [kawabata,"work:kawabata:beauty-sadness","美丽与哀愁","美しさと哀しみと","ja","长篇小说","japan-kawabata-more"],
];

const people=[
 [cortazar,"胡利奥·科塔萨尔","Julio Cortázar · Cortazar","阿根廷"],
 [fuentes,"卡洛斯·富恩特斯","Carlos Fuentes","墨西哥"],
 [llosa,"马里奥·巴尔加斯·略萨","Mario Vargas Llosa · 略萨","秘鲁"],
 [asturias,"米格尔·安赫尔·阿斯图里亚斯","Miguel Ángel Asturias · 阿斯图里亚斯","危地马拉"],
 [rabassa,"格雷戈里·拉巴萨","Gregory Rabassa","美国"],
 [kemp,"莱桑德·肯普","Lysander Kemp","美国"],
 [nathan,"约翰·纳坦","John Nathan · 约翰·内森","美国"],
 ["author:john-bester","约翰·贝斯特","John Bester","英国"],
 ["author:edith-grossman","伊迪丝·格罗斯曼","Edith Grossman","美国"],
] as const;
export const regionalNames=new Map<string,string>(people.map(([id,name])=>[id,name]));
const translations=[
 ["translation:boom:solitude","work:catalog:world_es-soledad","《百年孤独》拉巴萨英译","One Hundred Years of Solitude",rabassa,"boom-rabassa"],
 ["translation:boom:patriarch","work:marquez:patriarch","《族长的秋天》拉巴萨英译","The Autumn of the Patriarch",rabassa,"boom-rabassa"],
 ["translation:boom:hopscotch","work:cortazar:hopscotch","《跳房子》拉巴萨英译","Hopscotch",rabassa,"boom-rabassa"],
 ["translation:boom:green-house","work:llosa:green-house","《绿房子》拉巴萨英译","The Green House",rabassa,"boom-llosa"],
 ["translation:boom:cathedral","work:llosa:cathedral","《酒吧长谈》拉巴萨英译","Conversation in the Cathedral",rabassa,"boom-llosa"],
 ["translation:boom:time-hero","work:llosa:city-dogs","《城市与狗》肯普英译","The Time of the Hero",kemp,"boom-llosa"],
 ["translation:boom:aura","work:fuentes:aura","《奥拉》肯普英译","Aura",kemp,"boom-aura-kemp"],
 ["translation:boom:goat","work:llosa:goat","《山羊的盛宴》格罗斯曼英译","The Feast of the Goat","author:edith-grossman","boom-llosa"],
 ["translation:japan:personal-matter","work:oe:personal-matter","《个人的体验》纳坦英译","A Personal Matter",nathan,"japan-nathan"],
 ["translation:japan:sailor","work:mishima:sailor","《午后曳航》纳坦英译","The Sailor Who Fell from Grace with the Sea",nathan,"japan-nathan"],
 ["translation:japan:rouse","work:oe:rouse","《新人啊，醒来吧》纳坦英译","Rouse Up O Young Men of the New Age!",nathan,"japan-nathan"],
 ["translation:japan:prize-stock","work:oe:prize-stock","《饲育》纳坦英译","Prize Stock",nathan,"japan-nathan-memoir"],
 ["translation:japan:light-dark","work:aozora-782","《明暗》纳坦英译","Light and Dark",nathan,"japan-nathan-memoir"],
 ["translation:japan:silent-cry","work:oe:silent-cry","《万延元年的足球队》贝斯特英译","The Silent Cry","author:john-bester","japan-oe-study"],
] as const;
const talks=[
 ["work:boom:novel-dialogue","拉丁美洲的小说","La novela en América Latina","谈话录",1968],
 ["work:boom:revolution-debate","文学中的革命与革命中的文学","Literatura en la revolución y revolución en la literatura","论争集",1970],
] as const;
export const regionalEntities:Entity[]=[
 ...people.map(([id,name,alias,country]):Entity=>({id,name,alias,country,kind:"作家"})),
 ...originals.map(([,id,name,alias,language,genre]):Entity=>({id,name,alias,language,originalLanguage:language,genre,country:"",kind:"作品"})),
 ...translations.map(([id,,name,alias]):Entity=>({id,name,alias,language:"en",versionLanguage:"en",country:"",kind:"译本"})),
 ...talks.map(([id,name,alias,genre]):Entity=>({id,name,alias,genre,language:"es",originalLanguage:"es",country:"",kind:"作品"})),
];
const edge=(from:string,to:string,type:string,source:string,evidence:string,year?:number):Relation=>({
 from,to,type,source,evidence,year,status:"出处已核对",review:"source-checked",
});
export const regionalRelations:Relation[]=[
 ...originals.map(([author,id,name,,,,source,year])=>edge(author,id,"创作",source,"所引作家书目记录《"+name+"》的作者署名。",year)),
 ...translations.flatMap(([id,original,name,,writer,source])=>[
  edge(writer,id,"翻译",source,"该资料明确将本英译署给所列译者。"),
  edge(id,original,"译自",source,name+"对应这一部原作。"),
 ]),
 edge(marquez,"work:boom:novel-dialogue","创作","boom-llosa","书目明确列《拉丁美洲的小说》为加西亚·马尔克斯与略萨的共同对谈。",1968),
 edge(llosa,"work:boom:novel-dialogue","创作","boom-llosa","书目明确列《拉丁美洲的小说》为加西亚·马尔克斯与略萨的共同对谈。",1968),
 edge(cortazar,"work:boom:revolution-debate","论争文本","boom-llosa","书目把科塔萨尔与奥斯卡·科利亚索斯、略萨列为这部论争集的撰稿人。",1970),
 edge(llosa,"work:boom:revolution-debate","论争文本","boom-llosa","书目把略萨与奥斯卡·科利亚索斯、科塔萨尔列为这部论争集的撰稿人。",1970),
 edge("work:llosa:deicide",marquez,"评论与推介","boom-llosa","略萨以专著研究加西亚·马尔克斯及其创作。",1971),
 edge("work:llosa:temptation","work:catalog:world_fr-miserables","评论与推介","boom-llosa","原书副题列出维克多·雨果和《悲惨世界》，这是对该小说的专著。",2004),
 edge(cortazar,rabassa,"文学交往","boom-rabassa-recommendation","科塔萨尔把《跳房子》的英译者拉巴萨推荐给加西亚·马尔克斯。"),
 edge("author:poe",cortazar,"翻译接受","boom-cortazar","塞万提斯学院记载科塔萨尔翻译爱伦·坡；这段译介经历也被用于讨论《动物寓言集》。"),
 edge("author:poe","work:cortazar:bestiary","文学影响","boom-cortazar","塞万提斯学院在讨论《动物寓言集》时明确指出坡的作品及科塔萨尔的译介经历。"),
];
