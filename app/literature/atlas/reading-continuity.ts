import type {Entity, Relation, Source} from "./network.ts";

const rows=[
 ["konjaku-text","今昔物語集","古典ライブラリー","ja","https://kotenlibrary.jp/konjaku/","本朝部卷二十八第二十、卷二十九第十八和第二十三；编者不详。"],
 ["konjaku-nose","芥川龙之介《鼻》的文本研究","日本语文学会","ja","https://www.kci.go.kr/kciportal/landing/article.kci?arti_id=ART002167793","摘要指明《鼻》取材于《今昔物语集》卷二十八第二十。"],
 ["konjaku-gate","Akutagawa Ryūnosuke’s process of borrowing from Japanese classical stories","圣保罗大学《日本研究》","en","https://revistas.usp.br/ej/en/article/view/170430","摘要与正文比较《罗生门》与《今昔物语集》的说话原典。"],
 ["konjaku-grove","芥川龙之介とロレンス・スターン","九州大学学术知识库","ja","https://doi.org/10.15017/16013","西山公树第一节指出《竹林中》将本朝部卷二十九第二十三话改为七人叙述。"],
 ["akutagawa-borges-epilogue","Vida de un loco. Tres relatos","阿根廷国立科马韦大学","es","https://kohafacimed.uncoma.edu.ar/cgi-bin/koha/opac-MARCdetail.pl?biblionumber=2658","MARC 250、505 项列译者米尔塔·罗森贝格、博尔赫斯的后记，以及收录的《地狱变》。"],
 ["cortazar-62-origin","62: Cortázar para armar","塞万提斯虚拟图书馆","es","https://cervantesvirtual.com/portales/rosalia_de_castro/obra-visor/cortazar-para-armar/html/179a6cdb-21f6-4e90-8301-d4fb83eb4c52_2.html","塞尔希奥·拉米雷斯的 1969 年评论定位《跳房子》第 62 章与新小说卷首说明。"],
 ["leaf-storm-faulkner","Before One Hundred Years of Solitude: the early novels","剑桥大学出版社","en","https://www.cambridge.org/core/books/abs/cambridge-companion-to-gabriel-garcia-marquez/before-one-hundred-years-of-solitude-the-early-novels/37211F7A3E56DDFC5672B98F30A5F9BE","菲利普·斯旺森编《加西亚·马尔克斯研究指南》早期小说一章首段，论两部小说的叙事构造。"],
 ["nahan-contents","呐喊（1923）","维基文库","zh","https://zh.wikisource.org/zh-hans/%E5%90%B6%E5%96%8A","原作目录及鲁迅自序，含《药》和《明天》结尾的作者说明。"],
 ["panghuang-contents","彷徨（1926）","维基文库","zh","https://zh.wikisource.org/zh-hans/%E5%BD%B7%E5%BE%A8","原作目录列《幸福的家庭》。"],
 ["luxun-dead-souls-pictures","《死魂灵百图》小引","维基文库","zh","https://zh.wikisource.org/wiki/%E3%80%8A%E6%AD%BB%E9%AD%82%E9%9D%88%E7%99%BE%E5%9C%96%E3%80%8B%E5%B0%8F%E5%BC%95","鲁迅 1935 年署名小引，开头论果戈理写实与插图所保存的生活细节。"],
 ["balzac-goriot-characters","Le Père Goriot","巴黎巴尔扎克故居","fr","https://www.maisondebalzac.paris.fr/vocabulaire/furne/notices/pere_goriot.htm","第三节 Personnages 解释伏脱冷如何串联三部小说。"],
 ["balzac-illusions-furne","Illusions perdues","eBalzac · 里昂人文科学研究院","fr","https://ebalzac.com/edition/38-illusions-perdues/furne","1843 年 Furne 文本题头巴尔扎克署名，正文卷首题献给维克多·雨果。"],
 ["balzac-courtesans-characters","Splendeurs et misères des courtisanes","巴黎巴尔扎克故居","fr","https://www.maisondebalzac.paris.fr/vocabulaire/furne/notices/splend_et_miseres.htm","第一节回溯吕西安与伏脱冷的约定，第三节索引伏脱冷及化名。"],
] as const;
export const continuitySources:Source[]=rows.map(([id,title,publisher,language,url,locator])=>({
 id,title,publisher,editor:publisher,language,url,locator,year:"见出处",note:locator,
}));

const konjaku="work:konjaku-monogatari", balzac="author:aozora-1850", goriot="work:aozora-57353",
 illusions="work:balzac:lost-illusions", courtesans="work:balzac:courtesans";
const nahan="work:pg:27166";
export const continuityEntities:Entity[]=[
 {id:konjaku,name:"今昔物语集",alias:"今昔物語集 · Konjaku Monogatari-shū",kind:"作品",country:"日本",language:"ja",genre:"古典说话集"},
 {id:"translation:akutagawa:rosenberg-selection",name:"芥川三篇小说（罗森贝格西译选）",alias:"Vida de un loco. Tres relatos · Mirta Rosenberg",kind:"译本",country:"阿根廷",language:"es",versionLanguage:"es",genre:"西语短篇选集"},
 {id:illusions,name:"幻灭",alias:"Illusions perdues",kind:"作品",country:"法国",language:"fr",genre:"长篇小说"},
 {id:courtesans,name:"交际花盛衰记",alias:"Splendeurs et misères des courtisanes",kind:"作品",country:"法国",language:"fr",genre:"长篇小说"},
];
const edge=(from:string,to:string,type:string,source:string,evidence:string):Relation=>({
 from,to,type,source,evidence,status:"出处已核对",review:"source-checked",
});
const nahanContents=[
 ["work:lu-xun-kong","孔乙己"],["work:lu-xun-medicine","药"],["work:lu-xun-tomorrow","明天"],
 ["work:lu-xun-hair","头发的故事"],["work:lu-xun-storm","风波"],["work:lu-xun-aq","阿Q正传"],
 ["work:lu-xun-dragon-boat","端午节"],["work:lu-xun-light","白光"],["work:lu-xun-rabbits","兔和猫"],
 ["work:lu-xun-ducks","鸭的喜剧"],["work:lu-xun-opera","社戏"],
] as const;
export const continuityRelations:Relation[]=[
 edge("translation:akutagawa:rosenberg-selection","work:catalog:research_4","选译收录","akutagawa-borges-epilogue","国立科马韦大学书目明确列西译选收录《地狱变》，译者为米尔塔·罗森贝格。"),
 edge("author:catalog:world_es-ficciones","translation:akutagawa:rosenberg-selection","阅读引介","akutagawa-borges-epilogue","阿根廷西译选的卷末收入博尔赫斯讨论芥川作品的文字，书目将其署为后记。"),
 edge("work:catalog:akutagawa",konjaku,"改编","konjaku-nose","《鼻》取材于本朝部卷二十八第二十话，芥川重写了长鼻僧人对旁人反应的在意。"),
 edge("work:catalog:research_17",konjaku,"改编","konjaku-gate","《罗生门》取材于本朝部卷二十九第十八话中盗贼在城门楼上遇见拔头发的老妇。"),
 edge("work:aozora-179",konjaku,"改编","konjaku-grove","《竹林中》以本朝部卷二十九第二十三话大江山遇盗的事件为材料，重写为互相冲突的陈述。"),
 edge("work:cortazar:62","work:cortazar:hopscotch","承接与改造","cortazar-62-origin","《62：组装模型》的题名与叙事实验承接《跳房子》第 62 章莫雷利的构想，拉米雷斯的书评并列了这一章和后作卷首说明。"),
 edge("work:faulkner:as-i-lay-dying","work:marquez:leaf-storm","文学影响","leaf-storm-faulkner","《加西亚·马尔克斯研究指南》的早期小说章指出，《我弥留之际》的叙事方式为《枯枝败叶》的结构提供了范例。"),
 edge("work:fuentes:old-gringo","author:aozora-1066","作品再现","fuentes-gringo-peden","出版说明指明小说把美国作家安布罗斯·比尔斯在墨西哥的最后岁月写进叙事。"),
 ...nahanContents.map(([id,title])=>edge(id,nahan,"结集收录","nahan-contents","《呐喊》原作目录列《"+title+"》为独立篇目。")),
 edge("work:lu-xun-happy-family","work:pg:24042","结集收录","panghuang-contents","《彷徨》原作目录列《幸福的家庭》为独立篇目。"),
 edge("author:lu-xun","work:gogol:dead-souls","阅读引介","luxun-dead-souls-pictures","鲁迅在《死魂灵百图》小引介绍果戈理的写实方式，并解释插图怎样让异时异地的读者理解原作生活细节。"),
 edge(balzac,illusions,"创作","balzac-illusions-furne","Furne 版《幻灭》题头列奥诺雷·德·巴尔扎克为作者。"),
 edge(balzac,courtesans,"创作","balzac-courtesans-characters","巴尔扎克故居作品解说将《交际花盛衰记》列在《人间喜剧》名下。"),
 edge(illusions,goriot,"人物再现","balzac-goriot-characters","《高老头》里叫伏脱冷的雅克·科兰在《幻灭》结尾化名卡洛斯·埃雷拉，与吕西安达成约定。"),
 edge(courtesans,illusions,"系列续篇","balzac-courtesans-characters","《交际花盛衰记》接续《幻灭》末尾吕西安与伏脱冷在路上达成的约定。"),
 edge(courtesans,goriot,"人物再现","balzac-goriot-characters","伏脱冷从沃凯公寓的房客变成吕西安在巴黎的幕后操纵者。"),
 edge(illusions,"author:hugo","题献","balzac-illusions-furne","《幻灭》卷首题献给雨果，巴尔扎克谈到新闻界并表明对雨果的敬意。"),
];
