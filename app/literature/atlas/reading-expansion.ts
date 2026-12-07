import type {Entity,Relation,Source} from "./network.ts";

const mishima="author:mishima",kawabata="author:kawabata",wilde="author:aozora-332";
const verlaine="author:verlaine",rimbaud="author:rimbaud",poe="author:poe";
const borges="author:catalog:world_es-ficciones",neruda="author:nobel:645";
const dostoevsky="author:catalog:world_ru-crime",mistral="author:nobel:615";
const sea="work:catalog:research_22",fictions="work:catalog:world_es-ficciones";

const sourceRows=[
 ["shin-mishima","新潮文库三岛由纪夫作家与作品介绍","新潮社","ja","https://www.shinchosha.co.jp/sp/shin-mishima/","作家简介与代表作"],
 ["mishima-sea","《丰饶之海》论（一）","新潮社","ja","https://www.shinchosha.co.jp/sp/shincho/tachiyomi/20201107_1.html","第一节：四部名称、单行本刊行顺序与连载完成"],
 ["snow-spring","春の雪 — 豊饒の海・第一巻","新潮社","ja","https://www.shinchosha.co.jp/book/105049/","内容介绍与卷次"],
 ["runaway-horses","奔馬 — 豊饒の海・第二巻","新潮社","ja","https://www.shinchosha.co.jp/book/105022/","内容介绍：本多、松枝清显与饭沼勋"],
 ["dawn-temple","暁の寺 — 豊饒の海・第三巻","新潮社","ja","https://www.shinchosha.co.jp/book/105023/","内容介绍与卷次"],
 ["decay-angel","天人五衰 — 豊饒の海・第四巻","新潮社","ja","https://www.shinchosha.co.jp/book/105024/","内容介绍与卷次"],
 ["mishima-kawabata","三島由紀夫初期作品の問題","日本国立国会图书馆数字馆藏","ja","https://dl.ndl.go.jp/view/prepareDownload?contentNo=1&itemId=info%3Andljp%2Fpid%2F3510029","检索「川端康成氏の推薦」，引三岛本人回忆《烟草》获推荐刊登"],
 ["kawabata-nobel-works","Yasunari Kawabata – Bibliography","诺贝尔奖官网","en","https://www.nobelprize.org/prizes/literature/1968/kawabata/bibliography/","作者作品及具名译本：Snow Country、Thousand Cranes、The Old Capital"],
 ["soseki-trilogy","『門』 夏目漱石","新潮社","ja","https://www.shinchosha.co.jp/book/101006/","内容介绍末尾说明本书接续《三四郎》《从此以后》，列为前期三部作"],
 ["kawabata-life","Yasunari Kawabata – Biographical","诺贝尔奖官网","en","https://www.nobelprize.org/prizes/literature/1968/kawabata/biographical/","作者传略：The Izu Dancer、Snow Country 及 The Master of Go"],
 ["wilde-fiction","The Picture of Dorian Gray","Project Gutenberg","en","https://www.gutenberg.org/ebooks/174","书目作者、书名与原文"],
 ["wilde-comedy","The Importance of Being Earnest","Project Gutenberg","en","https://www.gutenberg.org/ebooks/844","书目作者、书名与原文"],
 ["wilde-tales","The Happy Prince, and Other Tales","Project Gutenberg","en","https://www.gutenberg.org/ebooks/902","书名页及目录 first story：The Happy Prince"],
 ["verlaine-collected","Œuvres complètes de Paul Verlaine","法国国家图书馆","fr","https://catalogue.bnf.fr/ark:/12148/cb315608077","署名及包含的独立诗集：Poèmes saturniens、Fêtes galantes、Romances sans paroles、Sagesse"],
 ["rimbaud-illuminations","Les illuminations","法国国家图书馆","fr","https://catalogue.bnf.fr/ark:/12148/cb312182325","1886 年版题名记录与魏尔兰所写的介绍"],
 ["borges-toc","Ficciones / Contents","Open Library · Internet Archive","en","https://openlibrary.org/books/OL60455136M/Ficciones","1962 年馆藏书目的目录；两部分各自列出篇名"],
 ["borges-autobiography","Autobiographical Notes","The New Yorker","en","https://www.newyorker.com/magazine/1970/09/19/jorge-luis-borges-profile-autobiographical-notes","博尔赫斯口述回忆中的《虚构集》与《阿莱夫》"],
 ["borges-detective","El género policial: una lectura, un historial, un método","Margen","es","https://www.margen.org/suscri/margen13/poe.html","讨论博尔赫斯 1978 年演讲如何以坡和《莫尔格街凶杀案》讲述侦探小说读者的形成"],
 ["neruda-poetry","Pablo Neruda","Poetry Foundation","en","https://www.poetryfoundation.org/poets/pablo-neruda","生平中的米斯特拉尔及诗集编年：《二十首情诗和一首绝望的歌》《大地上的居所》《诗歌总集》"],
 ["neruda-canto","Canto General","智利国家图书馆","es","https://www.memoriachilena.gob.cl/602/w3-article-92668.html","《马丘比丘之巅》的写作与《诗歌总集》1950 年首刊"],
 ["neruda-lorca","Pablo Neruda (1904–1973)","智利国家图书馆","es","https://www.memoriachilena.gob.cl/602/w3-article-3638.html","驻西班牙期间与洛尔迦的友谊，以及 1937 年《西班牙在心中》"],
 ["mistral-desolacion","Desolación (1922)","智利国家图书馆","es","https://www.memoriachilena.gob.cl/602/w3-article-94082.html","作品题名、署名与初版"],
 ["mistral-tala","Tala (1938)","智利国家图书馆","es","https://www.memoriachilena.gob.cl/602/w3-article-94085.html","1938 年初版及诗集的十三个部分"],
 ["dupin-letter","The Collected Letters of Edgar Allan Poe","Edgar Allan Poe Society of Baltimore","en","https://eapoe.org/works/ostlttrs/pl081c05.htm","第 136 封信，1842 年 6 月 4 日：坡把《玛丽·罗热疑案》称为续篇"],
 ["dupin-trilogy","Poe, Father of Detective Fiction","Edgar Allan Poe Society of Baltimore","en","https://www.eapoe.org/geninfo/poeficdt.htm","The Dupin Trilogy 三篇目录"],
 ["poe-in-russian","Три рассказа Эдгара Поэ","俄语维基文库","ru","https://ru.wikisource.org/wiki/Три_рассказа_Эдгара_Поэ_(Достоевский)/ДО","题名、作者、原刊《Время》1861 年一期，第 230–231 页与相邻作品"],
 ["poe-intro-study","Poe as Moralist","Edgar Allan Poe Society of Baltimore","en","https://eapoe.org/papers/psblctrs/pl19951.htm","注 40：陀思妥耶夫斯基为《时代》刊载的三篇坡作品写介绍，包括《黑猫》"],
] as const;
export const expansionSources:Source[]=sourceRows.map(([id,title,publisher,language,url,locator])=>({
 id,title,publisher,editor:publisher,year:"见出处",url,locator,language,note:locator,
}));

// Whole work units and separately titled stories use different genre labels.
const originals=[
 [mishima,"work:catalog:research_6","金阁寺","金閣寺","ja","长篇小说","shin-mishima",1956],
 [mishima,sea,"丰饶之海","豊饒の海","ja","系列小说（四部作）","mishima-sea",1971],
 [mishima,"work:mishima:confessions","假面的告白","仮面の告白","ja","长篇小说","shin-mishima",1949],
 [mishima,"work:mishima:sound-of-waves","潮骚","潮騒","ja","长篇小说","shin-mishima",1954],
 [mishima,"work:mishima:madame-de-sade","萨德侯爵夫人","サド侯爵夫人","ja","戏剧","shin-mishima",1965],
 [mishima,"work:mishima:tobacco","烟草","煙草","ja","短篇小说","mishima-kawabata",undefined],
 [kawabata,"work:kawabata:雪国","雪国","雪國 · Snow Country","ja","长篇小说","kawabata-nobel-works",undefined],
 [kawabata,"work:catalog:research_20","古都","古都 · The Old Capital","ja","长篇小说","kawabata-nobel-works",undefined],
 [kawabata,"work:kawabata:伊豆的舞女","伊豆的舞女","伊豆の踊子 · The Izu Dancer","ja","短篇小说","kawabata-life",undefined],
 [kawabata,"work:kawabata:thousand-cranes","千只鹤","千羽鶴 · Thousand Cranes","ja","长篇小说","kawabata-nobel-works",undefined],
 [wilde,"work:wilde:dorian-gray","道林·格雷的画像","The Picture of Dorian Gray","en","长篇小说","wilde-fiction",undefined],
 [wilde,"work:wilde:earnest","不可儿戏","The Importance of Being Earnest","en","戏剧","wilde-comedy",undefined],
 [wilde,"work:aozora-2232","快乐王子","The Happy Prince","en","单篇童话","wilde-tales",undefined],
 [wilde,"work:aozora-2233","自私的巨人","The Selfish Giant","en","单篇童话","wilde-tales",undefined],
 [wilde,"work:wilde:happy-prince-tales","快乐王子及其他故事","The Happy Prince and Other Tales","en","童话集","wilde-tales",undefined],
 [verlaine,"work:verlaine:saturniens","土星诗篇","Poèmes saturniens","fr","诗集","verlaine-collected",1866],
 [verlaine,"work:verlaine:fetes-galantes","华宴","Fêtes galantes","fr","诗集","verlaine-collected",1869],
 [verlaine,"work:verlaine:romances","无词浪漫曲","Romances sans paroles","fr","诗集","verlaine-collected",1874],
 [rimbaud,"work:rimbaud:illuminations","彩图集","Les Illuminations · 灵光集","fr","散文诗集","rimbaud-illuminations",1886],
 [borges,fictions,"虚构集","Ficciones","es","短篇小说集","borges-autobiography",undefined],
 [borges,"work:borges:aleph","阿莱夫","El Aleph","es","短篇小说集","borges-autobiography",undefined],
 [neruda,"work:neruda:twenty-poems","二十首情诗和一首绝望的歌","Veinte poemas de amor y una canción desesperada","es","诗集","neruda-poetry",undefined],
 [neruda,"work:neruda:residence","大地上的居所","Residencia en la tierra","es","诗集","neruda-poetry",undefined],
 [neruda,"work:neruda:canto-general","诗歌总集","Canto general · 漫歌","es","组诗","neruda-canto",1950],
 [neruda,"work:neruda:macchu-picchu","马丘比丘之巅","Alturas de Macchu Picchu","es","单篇长诗","neruda-canto",undefined],
 [neruda,"work:neruda:espana-corazon","西班牙在心中","España en el corazón","es","诗集","neruda-lorca",1937],
 [mistral,"work:mistral:desolacion","荒凉","Desolación","es","诗集","mistral-desolacion",1922],
 [mistral,"work:mistral:tala","砍伐","Tala","es","诗集","mistral-tala",1938],
 [dostoevsky,"work:dostoevsky:three-tales-poe","爱伦·坡的三个故事","Три рассказа Эдгара Поэ","ru","译刊导言","poe-in-russian",1861],
] as const;
const stories=[
 ["work:borges:forking-paths","小径分岔的花园","El jardín de senderos que se bifurcan","第一部"],
 ["work:borges:babel","巴别图书馆","La biblioteca de Babel","第一部"],
 ["work:borges:pierre-menard","《堂吉诃德》的作者皮埃尔·梅纳尔","Pierre Menard, autor del Quijote","第一部"],
 ["work:borges:death-compass","死亡与罗盘","La muerte y la brújula","第二部"],
 ["work:borges:funes","博闻强记的富内斯","Funes el memorioso","第二部"],
] as const;
const seaParts=[
 ["work:mishima:spring-snow","春雪","春の雪","第一部","snow-spring"],
 ["work:mishima:runaway-horses","奔马","奔馬","第二部","runaway-horses"],
 ["work:mishima:temple-of-dawn","晓寺","暁の寺","第三部","dawn-temple"],
 ["work:mishima:decay-angel","天人五衰","天人五衰","第四部","decay-angel"],
] as const;
export const nonQuotaWorkIds=new Set<string>(seaParts.map(([id])=>id));
const work=(id:string,name:string,alias:string,language:string,genre:string):Entity=>({
 id,name,alias,kind:"作品",language,originalLanguage:language,country:"",genre,
});
export const expansionEntities:Entity[]=[
 ...originals.map(([,id,name,alias,language,genre])=>work(id,name,alias,language,genre)),
 ...stories.map(([id,name,alias])=>work(id,name,alias,"es","单篇短篇小说")),
 ...seaParts.map(([id,name,alias])=>work(id,name,alias,"ja","系列分部")),
 {id:wilde,name:"奥斯卡·王尔德",alias:"Oscar Wilde · 王尔德",kind:"作家",country:"爱尔兰"},
 {id:neruda,name:"巴勃罗·聂鲁达",alias:"Pablo Neruda · 聂鲁达",kind:"作家",country:"智利"},
 {id:mistral,name:"加夫列拉·米斯特拉尔",alias:"Gabriela Mistral · 米斯特拉尔",kind:"作家",country:"智利"},
];
const edge=(from:string,to:string,type:string,source:string,evidence:string,year?:number):Relation=>({
 from,to,type,source,evidence,year,status:"出处已核对",review:"source-checked",
});
export const expansionRelations:Relation[]=[
 ...originals.map(([author,id,name,,,,source,year])=>edge(author,id,"创作",source,"所引档案明确署名《"+name+"》的作者。",year)),
 ...stories.flatMap(([id,name,,part])=>[
  edge(borges,id,"创作","borges-toc","馆藏书目把博尔赫斯的《"+name+"》列为独立篇名。"),
  edge(id,fictions,"结集收录","borges-toc","所引馆藏目录在《虚构集》"+part+"列出《"+name+"》。"),
 ]),
 ...seaParts.map(([id,name,,part,source])=>edge(id,sea,"所属套书",source,"新潮社将《"+name+"》标为《丰饶之海》"+part+"。")),
 edge("work:mishima:runaway-horses","work:mishima:spring-snow","系列续篇","runaway-horses","第二部由本多的视角续接第一部，写他在失去松枝清显后遇见饭沼勋。"),
 edge("work:mishima:temple-of-dawn","work:mishima:runaway-horses","系列续篇","mishima-sea","作者连续写作的第三部，接在《奔马》之后。"),
 edge("work:mishima:decay-angel","work:mishima:temple-of-dawn","系列续篇","mishima-sea","作者连续写作的第四部，以本多晚年的经历收束四部作。"),
 edge(kawabata,"work:mishima:tobacco","推介发表","mishima-kawabata","三岛回忆，川端的推荐让《烟草》刊登在《人间》。"),
 edge(mishima,kawabata,"文学交往","mishima-kawabata","三岛回忆自己赴镰仓拜访川端，并在《烟草》获推荐后登门致谢。"),
 edge("work:aozora-1746","work:aozora-794","系列次序","soseki-trilogy","新潮社介绍以《三四郎》《从此以后》《门》为前期三部作，此处连接相邻的两部独立小说。"),
 edge("work:aozora-785","work:aozora-1746","系列次序","soseki-trilogy","新潮社把《门》列为接续《三四郎》和《从此以后》的第三部。"),
 edge("work:aozora-2233","work:wilde:happy-prince-tales","结集收录","wilde-tales","所引故事集目录列有独立篇名《自私的巨人》。"),
 edge("work:aozora-2232","work:wilde:happy-prince-tales","结集收录","wilde-tales","题名童话在所引故事集目录中列为首篇。"),
 edge(verlaine,"work:rimbaud:illuminations","作序","rimbaud-illuminations","1886 年 La Vogue 版题名页著录魏尔兰所作的介绍文字。",1886),
 edge(borges,poe,"评论与推介","borges-detective","博尔赫斯在讲座《侦探故事》中谈到坡如何建立一种读法及其读者。",1978),
 edge(borges,"work:poe-rue-morgue","评论与推介","borges-detective","讲座以《莫尔格街凶杀案》为例，思考尚未熟悉类型规则的首批读者如何进入侦探小说。",1978),
 edge("work:poe-marie-roget","work:poe-rue-morgue","系列续篇","dupin-letter","坡在 1842 年 6 月致乔治·罗伯茨的信里，把《玛丽·罗热疑案》称为《莫尔格街凶杀案》的续篇。",1842),
 edge("work:poe-purloined-letter","work:poe-marie-roget","系列续篇","dupin-trilogy","《失窃的信》是杜宾系列第三篇，接在《玛丽·罗热疑案》之后。"),
 edge("work:dostoevsky:three-tales-poe","work:poe-black-cat","阅读引介","poe-intro-study","《时代》刊载坡的三篇小说时，陀思妥耶夫斯基为包括《黑猫》在内的作品撰写导言。",1861),
 edge("work:dostoevsky:three-tales-poe",poe,"评论与推介","poe-in-russian","导言以坡如何借助具体细节使离奇设想可信为讨论重点。",1861),
 edge("work:neruda:macchu-picchu","work:neruda:canto-general","结集收录","neruda-canto","智利国家图书馆明确将《马丘比丘之巅》列为《诗歌总集》中的具名长诗。"),
 edge(neruda,"author:lorca","文学交往","neruda-lorca","智利国家图书馆记录了聂鲁达驻西班牙期间与洛尔迦的友谊。"),
 edge(mistral,neruda,"指导阅读","neruda-poetry","诗歌基金会的作家介绍记载，米斯特拉尔在特木科认识年轻的聂鲁达，给他书和写作上的鼓励。"),
];
