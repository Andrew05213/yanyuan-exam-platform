import type {Entity, Relation, Source} from "./network.ts";

const rows=[
 ["ndl-akutagawa","芥川龍之介｜近代日本人の肖像","日本国立国会图书馆","ja","https://www.ndl.go.jp/portrait/datas/224","人物介绍：1916 年《鼻》得到夏目漱石认可。"],
 ["akutagawa-du-zichun","芥川龍之介の『杜子春』に就いて","日本比较文学会","ja","https://www.jstage.jst.go.jp/article/hikaku/8/0/8_12/_article/-char/en","论文关于芥川《杜子春》与同名中国故事的比较。"],
 ["dazai-schiller","太宰治《奔跑吧，梅勒斯》的原案","日本国立国会图书馆参考咨询数据库","ja","https://crd.ndl.go.jp/reference/entry/index.php?id=1000034123&page=ref_view","回答列出席勒《人质》及太宰治所用小栗孝则日译。"],
 ["miyazawa-ihatev","宮沢賢治《注文の多い料理店》","日本国立信息学研究所 CiNii Books","ja","https://ci.nii.ac.jp/ncid/BA45361934","收录内容及说明，记录宫泽贤治生前的同名九篇童话集。"],
 ["miyazawa-contents","注文の多い料理店","新潮社","ja","https://www.shinchosha.co.jp/book/109206/","目录及出版说明分别列出童话集全编与后选作品。"],
 ["nakajima-tiger","中島敦「山月記」の研究","日本学术机构知识库数据库","ja","https://irdb.nii.ac.jp/01375/0005777512","副题与摘要明确比较《山月记》及其原典《人虎传》。"],
 ["nakajima-shiji","中島敦『李陵』における「述而不作」に関する一考察","日本国立国会图书馆","ja","https://ndlsearch.ndl.go.jp/books/R000000025-I009180007382300","论文副题定位对《史记》记述的讨论。"],
 ["ctext-shiji","史記","中国哲学书电子化计划","zh","https://ctext.org/shiji/zh","全书正文、作者及篇目索引。"],
 ["cervantes-quixote","Don Quijote","古登堡计划","es","https://www.gutenberg.org/ebooks/2000","西语原作完整文本与作者署名。"],
 ["miyazawa-bester","宮沢賢治作品的英语翻译","宮沢賢治の宇宙","en","https://www.kenji-world.net/english/translat/translat.html","列表第 4、6、7 项列出约翰·贝斯特译本及部分短篇目录。"],
 ["bnf-menard","Pierre Ménard, autor del Quijote","法国国家图书馆","fr","https://catalogue.bnf.fr/ark:/12148/cb12153617r","规范作品名、副题和《虚构集》归属。"],
 ["rulfo-cervantes","Fondo de Cultura Económica 向书信箱移交鲁尔福作品","塞万提斯学院","es","https://cervantes.org/es/sobre-nosotros/sala-prensa/notas-prensa/primera-edicion-pedro-paramo-juan-rulfo-libros-legados","移交作品中列出鲁尔福的《佩德罗·巴拉莫》与《燃烧的原野》。"],
 ["rulfo-marquez","Juan Rulfo, un clásico mexicano de la literatura universal","墨西哥文化部","es","https://www.gob.mx/cultura/prensa/juan-rulfo-un-clasico-mexicano-de-la-literatura-universal","开头引述马尔克斯自述：穆蒂斯交给他《佩德罗·巴拉莫》后，他接着读鲁尔福的短篇集。"],
 ["cortazar-model-rabassa","62: A Model Kit","New Directions","en","https://www.ndbooks.com/book/62-a-model-kit/","译者署名及出版简介引用卡洛斯·富恩特斯对书中城市的评论。"],
 ["fuentes-artemio-translations","The death of Artemio Cruz","墨西哥文学百科","es","https://www.elem.mx/obra/datos/213543","1964 年萨姆·希尔曼英译与 1991 年阿尔弗雷德·麦克亚当英译分别署名。"],
 ["asturias-maize-martin","Men of Maize","企鹅经典","en","https://www.penguinrandomhouse.com/books/750899/men-of-maize-by-miguel-angel-asturias-translated-with-an-introduction-and-notes-by-gerald-martin-foreword-by-hector-tobar/9780143138402/","杰拉尔德·马丁的译文、导言和注释，以及托瓦尔的序。"],
 ["asturias-president-unger","Mr. President","企鹅经典","en","https://www.penguinrandomhouse.com/books/667936/mr-president-by-miguel-angel-asturias-a-new-translation-by-david-unger-foreword-by-mario-vargas-llosa-introduction-by-gerald-martin/9780143136385/","戴维·翁格尔英译；略萨写前言，杰拉尔德·马丁写导言。"],
 ["avellaneda-sab-scott","Sab and Autobiography","得克萨斯大学出版社","en","https://utpress.utexas.edu/9780292792173/","译者署名与分别列出《萨布》和自传的目录。"],
 ["poe-baudelaire-bnf","La chute de la maison Usher et autres histoires extraordinaires","法国国家图书馆","fr","https://catalogue.bnf.fr/ark:/12148/cb47284983d","波德莱尔译者署名与各篇法语标题。"],
 ["poe-baudelaire-histoires","Histoires extraordinaires","法国国家图书馆","fr","https://catalogue.bnf.fr/ark:/12148/cb31126312c","波德莱尔译者署名及《玛丽·罗热疑案》法文篇名。"],
 ["doyle-adventures-toc","The Adventures of Sherlock Holmes","古登堡计划","en","https://www.gutenberg.org/ebooks/1661","作者署名和 Contents 所列独立短篇。"],
 ["doyle-memoirs-toc","The Memoirs of Sherlock Holmes","古登堡计划","en","https://www.gutenberg.org/files/834/834-h/834-h.htm","作者署名和 Contents 所列独立短篇。"],
] as const;
export const connectionSources:Source[]=rows.map(([id,title,publisher,language,url,locator])=>({
 id,title,publisher,editor:publisher,language,url,locator,year:"见出处",note:locator,
}));

const schiller="author:friedrich-schiller", rulfo="author:juan-rulfo", gerald="author:gerald-martin",
 llosa="author:nobel:854", marques="author:garcia-marquez", doyle="author:aozora-9",
 miyazawa="author:catalog:research_19", baudelaire="author:baudelaire";
const originals=[
 [schiller,"work:schiller:burgschaft","人质","Die Bürgschaft","de","叙事诗","dazai-schiller"],
 [rulfo,"work:rulfo:pedro-paramo","佩德罗·巴拉莫","Pedro Páramo","es","长篇小说","rulfo-cervantes"],
 [rulfo,"work:rulfo:burning-plain","燃烧的原野","El llano en llamas","es","短篇小说集","rulfo-cervantes"],
 [miyazawa,"work:miyazawa:restaurant-collection","要求特别多的餐厅（童话集）","イーハトヴ童話 注文の多い料理店","ja","童话集","miyazawa-ihatev"],
 [doyle,"work:doyle:adventures","福尔摩斯冒险史","The Adventures of Sherlock Holmes","en","短篇小说集","doyle-adventures-toc"],
 [doyle,"work:doyle:memoirs","福尔摩斯回忆录","The Memoirs of Sherlock Holmes","en","短篇小说集","doyle-memoirs-toc"],
 [llosa,"work:llosa:perpetual-orgy","永恒的狂欢","La orgía perpetua: Flaubert y «Madame Bovary»","es","文学评论","boom-llosa"],
] as const;
const translators=[
 ["author:david-unger","戴维·翁格尔","David Unger"],
 [gerald,"杰拉尔德·马丁","Gerald Martin"],
 ["author:sam-hileman","萨姆·希尔曼","Sam Hileman"],
 ["author:alfred-mac-adam","阿尔弗雷德·麦克亚当","Alfred Mac Adam"],
 ["author:nina-scott","妮娜·斯科特","Nina M. Scott"],
 ["author:takanori-oguri","小栗孝则","小栗孝則 · Takanori Oguri"],
] as const;
const translations=[
 ["translation:miyazawa:railway-bester","work:catalog:research_19","《银河铁道之夜》贝斯特英译","Night Train to the Stars","en","author:john-bester","miyazawa-bester"],
 ["translation:miyazawa:restaurant-bester","work:aozora-1927","《要求特别多的餐厅》贝斯特英译","The Restaurant of Many Orders","en","author:john-bester","miyazawa-bester"],
 ["translation:miyazawa:deer-bester","work:aozora-43760","《鹿舞的由来》贝斯特英译","The First Deer Dance","en","author:john-bester","miyazawa-bester"],
 ["translation:miyazawa:obbel-bester","work:aozora-466","《奥茨贝尔与象》贝斯特英译","Ozbel and the Elephant","en","author:john-bester","miyazawa-bester"],
 ["translation:miyazawa:gauche-bester","work:aozora-470","《大提琴手高修》贝斯特英译","Gorsch the Cellist","en","author:john-bester","miyazawa-bester"],
 ["translation:miyazawa:matasaburo-bester","work:aozora-462","《风之又三郎》贝斯特英译","Matasaburo the Wind Imp","en","author:john-bester","miyazawa-bester"],
 ["translation:schiller:oguri","work:schiller:burgschaft","《人质》小栗孝则日译","人質","ja","author:takanori-oguri","dazai-schiller"],
 ["translation:cortazar:model-rabassa","work:cortazar:62","《62：组装模型》拉巴萨英译","62: A Model Kit","en","author:gregory-rabassa","cortazar-model-rabassa"],
 ["translation:fuentes:artemio-hileman","work:fuentes:artemio-cruz","《阿尔特米奥·克罗斯之死》希尔曼英译","The Death of Artemio Cruz","en","author:sam-hileman","fuentes-artemio-translations"],
 ["translation:fuentes:artemio-mac-adam","work:fuentes:artemio-cruz","《阿尔特米奥·克罗斯之死》麦克亚当英译","The Death of Artemio Cruz","en","author:alfred-mac-adam","fuentes-artemio-translations"],
 ["translation:asturias:president-unger","work:asturias:president","《总统先生》翁格尔英译","Mr. President","en","author:david-unger","asturias-president-unger"],
 ["translation:asturias:maize-martin","work:asturias:maize","《玉米人》马丁英译","Men of Maize","en",gerald,"asturias-maize-martin"],
 ["translation:avellaneda:sab-scott","work:bibacme:W936","《萨布》斯科特英译","Sab","en","author:nina-scott","avellaneda-sab-scott"],
 ["translation:poe:rue-morgue-baudelaire","work:poe-rue-morgue","《莫尔格街凶杀案》波德莱尔法译","Double assassinat dans la rue Morgue","fr",baudelaire,"poe-baudelaire-bnf"],
 ["translation:poe:purloined-baudelaire","work:poe-purloined-letter","《失窃的信》波德莱尔法译","La Lettre volée","fr",baudelaire,"poe-baudelaire-bnf"],
 ["translation:poe:usher-baudelaire","work:poe-usher","《厄舍府的倒塌》波德莱尔法译","La Chute de la Maison Usher","fr",baudelaire,"poe-baudelaire-bnf"],
 ["translation:poe:gold-bug-baudelaire","work:poe-gold-bug","《金甲虫》波德莱尔法译","Le Scarabée d’or","fr",baudelaire,"poe-baudelaire-bnf"],
 ["translation:poe:marie-roget-baudelaire","work:poe-marie-roget","《玛丽·罗热疑案》波德莱尔法译","Le Mystère de Marie Roget","fr",baudelaire,"poe-baudelaire-histoires"],
] as const;
export const connectionEntities:Entity[]=[
 {id:schiller,name:"弗里德里希·席勒",alias:"Friedrich Schiller",country:"德国",kind:"作家"},
 {id:rulfo,name:"胡安·鲁尔福",alias:"Juan Rulfo",country:"墨西哥",kind:"作家"},
 {id:"work:tang:du-zichun",name:"杜子春传",alias:"杜子春傳",country:"中国",kind:"作品",originalLanguage:"zh",language:"zh",genre:"文言传奇"},
 {id:"work:tang:ren-hu",name:"人虎传",alias:"人虎傳",country:"中国",kind:"作品",originalLanguage:"zh",language:"zh",genre:"文言传奇"},
 ...translators.map(([id,name,alias]):Entity=>({id,name,alias,country:"",kind:"作家"})),
 ...originals.map(([,id,name,alias,language,genre]):Entity=>({id,name,alias,country:"",kind:"作品",language,originalLanguage:language,genre})),
 ...translations.map(([id,,name,alias,language]):Entity=>({id,name,alias,country:"",kind:"译本",language,versionLanguage:language})),
];

const fact=(from:string,to:string,type:string,source:string,evidence:string):Relation=>({
 from,to,type,source,evidence,status:"出处已核对",review:"source-checked",
});
const collections=[
 ["work:miyazawa:restaurant-collection","miyazawa-ihatev",[
  ["work:aozora-1927","要求特别多的餐厅"],["work:aozora-43760","鹿舞的由来"],["work:aozora-43753","狼森、笊森和盗森"],
 ]],
 ["work:doyle:adventures","doyle-adventures-toc",[
  ["work:aozora-226","波希米亚丑闻"],["work:aozora-8","红发会"],["work:aozora-50712","歪嘴的人"],
  ["work:aozora-50711","蓝宝石案"],["work:aozora-535","斑点带子案"],
 ]],
 ["work:doyle:memoirs","doyle-memoirs-toc",[
  ["work:aozora-42929","银色马"],["work:aozora-61394","最后一案"],
 ]],
] as const;
export const connectionRelations:Relation[]=[
 ...originals.map(([author,id,name,,,,source])=>fact(author,id,"创作",source,"作品书目或正文明确记录《"+name+"》的作者署名。")),
 ...translations.flatMap(([id,work,name,,,author,source])=>[
  fact(author,id,"翻译",source,"出处明确记录"+name+"的译者。"),
  fact(id,work,"译自",source,name+"对应这一部原作。"),
 ]),
 ...collections.flatMap(([collection,source,parts])=>parts.map(([id,title])=>
  fact(id,collection,"结集收录",source,"这部作品集的目录列有独立单篇《"+title+"》。"))),
 fact("author:soseki","work:catalog:akutagawa","评论与推介","ndl-akutagawa","日本国立国会图书馆的人物档案记录：《鼻》于 1916 年发表后获得夏目漱石认可。"),
 fact("work:aozora-170","work:tang:du-zichun","改编","akutagawa-du-zichun","芥川借用中国《杜子春传》的故事，比较文学研究逐处讨论原典与日本改写之间的关系。"),
 fact("work:aozora-624","work:tang:ren-hu","改编","nakajima-tiger","研究以《人虎传》为《山月记》的原典，比较李征化虎故事的改写。"),
 fact("author:catalog:world_zh-shiji","work:catalog:world_zh-shiji","创作","ctext-shiji","中国哲学书电子化计划的《史记》文本索引列司马迁为作者。"),
 fact("work:aozora-1737","work:catalog:world_zh-shiji","改编","nakajima-shiji","研究比较《李陵》小说中的司马迁与《史记》所记，论述中岛敦如何使用、改写史料。"),
 fact("work:aozora-1567","translation:schiller:oguri","改编","dazai-schiller","日本国立国会图书馆参考咨询记录引材源考，确认太宰治以小栗孝则译《人质》为底稿。"),
 fact("author:cervantes","work:cervantes:堂吉诃德","创作","cervantes-quixote","古登堡计划的西语全文书目署名米格尔·德·塞万提斯。"),
 fact("work:borges:pierre-menard","work:cervantes:堂吉诃德","引用","bnf-menard","博尔赫斯让虚构作者梅纳尔重写《堂吉诃德》，短篇以旧文本片段为叙事材料。"),
 fact("work:llosa:perpetual-orgy","work:catalog:world_fr-madame","评论与推介","boom-llosa","略萨的专著副标题直接标明研究对象是福楼拜与《包法利夫人》。"),
 fact(marques,"work:rulfo:pedro-paramo","文学接受","rulfo-marquez","马尔克斯自述在墨西哥经穆蒂斯介绍读到《佩德罗·巴拉莫》。"),
 fact(marques,"work:rulfo:burning-plain","文学接受","rulfo-marquez","马尔克斯回忆在发现鲁尔福时，接连读了长篇《佩德罗·巴拉莫》和短篇集《燃烧的原野》。"),
 fact("author:carlos-fuentes","work:cortazar:62","评论与推介","cortazar-model-rabassa","英译出版方引用富恩特斯对小说核心意象‘城市’的具名评论。"),
 fact(llosa,"translation:asturias:president-unger","作序","asturias-president-unger","企鹅经典版明确署略萨写前言。这条关系定位到他作序的翁格尔英译。"),
 fact(gerald,"translation:asturias:president-unger","阅读引介","asturias-president-unger","翁格尔译本明确列马丁为导言作者，另一部《玉米人》由马丁自己翻译。"),
];
