import type {Entity, Relation, Source} from "./network.ts";

const controversy = "event:novel-plot-debate-1927";
const tanizaki = "author:catalog:research_8";
const akutagawa = "author:akutagawa";
const chat = "work:tanizaki:jozetsuroku";
const literary = "work:akutagawa:bungeiteki";
const poets = "work:verlaine:poetes-maudits";
const verlaine = "author:verlaine";
const dreyfus = "event:dreyfus-affair";
const accuse = "work:zola:jaccuse";
const petition = "event:dreyfus-petition-1898";
const guermantes = "work:proust:guermantes";
const zola = "author:zola";
const proust = "author:proust";
const france = "author:anatole-france";
const genjiTranslation = "translation:genji:tanizaki-chuko";
const clarityDebate = "event:poetic-obscurity-1896";
const obscurity = "work:proust:contre-obscurite";
const mystery = "work:mallarme:mystere-dans-les-lettres";
const pleasures = "work:proust:plaisirs-et-jours";
const season = "work:rimbaud:saison-en-enfer";
const amours = "work:corbiere:amours-jaunes";

export const readingEntities:Entity[] = ([
 [controversy,"1927 年小说情节之争","事件","小説の筋論争 · 芥川谷崎論争","ja"],
 [chat,"饶舌录","作品","饒舌録 · Jōzetsuroku","ja"],
 [literary,"文艺的，过于文艺的","作品","文芸的な、余りに文芸的な · Bungeiteki na, amari ni bungeiteki na","ja"],
 [verlaine,"保尔·魏尔兰","作家","Paul Verlaine · 魏尔伦","fr"],
 [poets,"被诅咒的诗人","作品","Les poètes maudits","fr"],
 ["author:corbiere","特里斯坦·科比埃尔","作家","Tristan Corbière · Tristan Corbiere","fr"],
 [dreyfus,"德雷福斯事件","事件","Affaire Dreyfus","fr"],
 [accuse,"我控诉！","作品","J’accuse… ! · J'accuse","fr"],
 [petition,"1898 年德雷福斯案复审请愿","事件","Pétition pour la révision du procès Dreyfus","fr"],
 [france,"阿纳托尔·法朗士","作家","Anatole France","fr"],
 [guermantes,"盖尔芒特家那边","作品","Le Côté de Guermantes · 盖尔芒特那边","fr"],
 [genjiTranslation,"源氏物语（谷崎现代日语译本）","译本","潤一郎訳 源氏物語 · 谷崎润一郎 现代日语","ja"],
 [clarityDebate,"1896 年诗歌晦涩之争","事件","Polémique sur l’obscurité en poésie · La Revue blanche","fr"],
 [obscurity,"反对晦涩","作品","Contre l’obscurité","fr"],
 [mystery,"文学中的神秘","作品","Le Mystère dans les lettres","fr"],
 [pleasures,"欢乐与时日","作品","Les Plaisirs et les Jours · 欢乐与岁月","fr"],
 [season,"地狱一季","作品","Une saison en enfer","fr"],
 [amours,"黄色的爱情","作品","Les Amours jaunes","fr"],
 ["work:faulkner:sound-and-fury","喧哗与骚动","作品","The Sound and the Fury","en"],
 ["work:faulkner:as-i-lay-dying","我弥留之际","作品","As I Lay Dying","en"],
 ["work:garcia-marquez:cholera","霍乱时期的爱情","作品","El amor en los tiempos del cólera · Love in the Time of Cholera","es"],
] as const).map(([id,name,kind,alias,language])=>({id,name,kind,alias,language,country:({ja:"日本",fr:"法国",en:"美国",es:"哥伦比亚"}[language]),...(kind==="译本"?{versionLanguage:language}:{})}));

export const readingSources:Source[] = ([
 ["plot-ndl","文芸的な、余りに文芸的な／饒舌録ほか","日本国立国会图书馆","2017","ja","https://ndlsearch.ndl.go.jp/books/R100000002-I028474742","内容细目及目次：昭和二年《改造》各期连载"],
 ["plot-kodansha","芥川 vs. 谷崎论争","讲谈社","2017","ja","https://www.kodansha.co.jp/book/products/0000211319","内容介绍：新潮合评会与《改造》往复批评"],
 ["plot-aozora","文芸的な、余りに文芸的な","青空文库","1927","ja","https://www.aozora.gr.jp/cards/000879/files/26_15271.html","第一节「話らしい話のない小説」及第二十九节「再び谷崎潤一郎氏に答ふ」"],
 ["tanizaki-ndl","陰翳礼讃","日本国立国会图书馆","1939","ja","https://ndlsearch.ndl.go.jp/books/R100000002-I000000706351","著者、目次：阴翳礼赞（第 57 页）"],
 ["poetes-bnf","Les poètes maudits","法国国家图书馆","1884","fr","https://catalogue.bnf.fr/ark:/12148/cb13188866g","题名权威记录：Note(s) sur l’œuvre，1884 初版三篇"],
 ["dreyfus-aurore","L’Aurore","Gallica · 法国国家图书馆","1898","fr","https://gallica.bnf.fr/conseils/content/laurore","1898 年 1 月 13 日《曙光报》头版"],
 ["dreyfus-bnf","Zola dans l’Affaire Dreyfus","法国国家图书馆","未载","fr","https://classes.bnf.fr/pdf/Zola3.pdf#page=5","第 5 页：La victoire des dreyfusards，复审请愿及首批签署人"],
 ["dreyfus-zola","Zola dans l’Affaire Dreyfus","法国国家图书馆","未载","fr","https://classes.bnf.fr/pdf/Zola3.pdf#page=4","第 4 页：《我控诉！》的写作与 1898 年 1 月 13 日刊行"],
 ["genji-tanizaki","潤一郎訳 源氏物語 巻一","中央公论新社","1991","ja","https://www.chuko.co.jp/bunko/1991/07/201825.html","署名「谷崎潤一郎 訳」；说明「現代語訳」及第一卷从《桐壶》至《花散里》"],
 ["mallarme-debate","Les années 1890 : la consécration","马拉美博物馆","未载","fr","https://www.musee-mallarme.fr/fr/les-annees-1890-la-consecration","1896 小节：《白色评论》上的回应与普鲁斯特文章"],
 ["mallarme-bnf","Mallarmé en 30 dates","法国国家图书馆","未载","fr","https://essentiels.bnf.fr/fr/article/c0fa3e57-a078-4ca1-9701-8065b5d7f32c-mallarme-en-30-dates","1896 年条：与普鲁斯特关于诗歌晦涩的论争"],
 ["proust-pleasures","Les plaisirs et les jours","Gallica · 法国国家图书馆","1896","fr","https://gallica.bnf.fr/ark:/12148/bpt6k72002k.image","书名页及书目：普鲁斯特著，阿纳托尔·法朗士序"],
 ["corbiere-amours","Corbière, Tristan (1845-1875)","法国国家图书馆","未载","fr","https://catalogue.bnf.fr/ark:/12148/cb118976404","作者权威记录 Source(s)：1873 年《黄色的爱情》署名"],
 ["rimbaud-season","Une saison en enfer","法国国家图书馆","2022","fr","https://catalogue.bnf.fr/ark:/12148/cb47066513v","作者与书名；出版社摘要：1873 年初版、魏尔兰获赠题签本"],
 ["faulkner-bib","William Faulkner – Bibliography","诺贝尔奖官网","未载","en","https://www.nobelprize.org/prizes/literature/1949/faulkner/bibliography/","书目：《喧哗与骚动》《我弥留之际》"],
 ["faulkner-bio","William Faulkner – Biographical","诺贝尔奖官网","未载","en","https://www.nobelprize.org/prizes/literature/1949/faulkner/biographical/","作者生平条目：康普生家族与多人物视角"],
 ["marquez-unesco","Interview with Gabriel García Márquez","联合国教科文组织","2018","en","https://www.unesco.org/en/articles/interview-gabriel-garcia-marquez-0","导言与访谈：作品《百年孤独》《霍乱时期的爱情》及乡愁"],
 ["guermantes-text","Le Côté de Guermantes, première partie","Project Gutenberg","2004","fr","https://www.gutenberg.org/cache/epub/8946/pg8946-images.html","第一部：栋西埃尔，圣卢与军官们的谈话；检索「les professions de foi dreyfusardes de Saint-Loup」"],
 ["dreyfus-fiction","Le Côté de Guermantes","法国国家图书馆","2021","fr","https://catalogue.bnf.fr/ark:/12148/cb467324550","作者、所属套书与出版社摘要中案件对小说人物的影响"],
] as const).map(([id,title,publisher,year,language,url,locator])=>({id,title,publisher,year,language,url,locator,editor:publisher,note:locator}));

export const readingRelations:Relation[] = ([
 [tanizaki,controversy,"参与","plot-kodansha","谷崎在《改造》发表《饶舌录》，参与关于小说情节的公开论争。",1927],
 [akutagawa,controversy,"参与","plot-kodansha","芥川在《改造》发表批评文字，谈及没有鲜明故事情节的小说也能成立。",1927],
 [tanizaki,chat,"创作","plot-ndl","国立国会图书馆目次把 1927 年《改造》的《饶舌录》文章署给谷崎。",1927],
 [akutagawa,literary,"创作","plot-ndl","国立国会图书馆目次登记芥川署名的《文艺的，过于文艺的》各期连载。",1927],
 [chat,controversy,"论争文本","plot-ndl","合编本目次把谷崎从 2 月起的《饶舌录》与芥川从 4 月起的回应按原刊期交错列出。",1927],
 [literary,controversy,"论争文本","plot-ndl","4 月号篇题明写答复谷崎，是这一轮公开讨论的文本。",1927],
 [literary,chat,"回应","plot-aozora","芥川在第二十九节说再次读到谷崎的《饶舌录》后，决定继续写这篇文章。",1927],
 [tanizaki,"work:catalog:research_8","创作","tanizaki-ndl","国立国会图书馆将这部文集署给谷崎，目录列出第 57 页的同题散文《阴翳礼赞》。",undefined],
 [verlaine,poets,"创作","poetes-bnf","法国国家图书馆将这部诗歌评论集著录为魏尔兰作品。",1884],
 [poets,"author:rimbaud","评论与推介","poetes-bnf","1884 年初版收入兰波专论，评论集结合了诗人画像和诗篇摘录。",1884],
 [poets,"author:corbiere","评论与推介","poetes-bnf","1884 年初版收入科比埃尔专论，评论集结合了诗人画像和诗篇摘录。",1884],
 [poets,"author:mallarme","评论与推介","poetes-bnf","1884 年初版收入马拉美专论，评论集结合了诗人画像和诗篇摘录。",1884],
 [zola,dreyfus,"参与","dreyfus-zola","左拉公开为德雷福斯辩护，借写给共和国总统的公开信要求追究误判。",1898],
 [zola,accuse,"创作","dreyfus-zola","法国国家图书馆展示左拉公开信手稿，并说明其论证次序。",1898],
 [accuse,dreyfus,"发文介入","dreyfus-zola","公开信于 1898 年 1 月 13 日刊于《曙光报》头版，质疑对德雷福斯的定罪。",1898],
 [petition,dreyfus,"请求复审","dreyfus-bnf","请愿要求复审德雷福斯的案件并解除对左拉的制裁。",1898],
 [proust,petition,"签署请愿","dreyfus-bnf","法国国家图书馆列普鲁斯特为复审请愿的首批签署人之一。",1898],
 [france,petition,"签署请愿","dreyfus-bnf","法国国家图书馆列阿纳托尔·法朗士为复审请愿的首批签署人之一。",1898],
 [proust,guermantes,"创作","dreyfus-fiction","法国国家图书馆书目署名普鲁斯特，并把此卷列入《追忆似水年华》。",undefined],
 [guermantes,"work:french:recherche","所属套书","dreyfus-fiction","法国国家图书馆登记《盖尔芒特家那边》为《追忆似水年华》第三卷。",undefined],
 [guermantes,dreyfus,"作品再现","guermantes-text","第一部写栋西埃尔军官们的谈话。圣卢公开支持德雷福斯，其他军官一度避谈这个话题，后来又议论他的立场。",undefined],
 [tanizaki,genjiTranslation,"翻译","genji-tanizaki","中央公论新社的中公文库第一卷署谷崎润一郎为现代日语译者。",undefined],
 [genjiTranslation,"work:genji","译自","genji-tanizaki","书目说明这是古典《源氏物语》的现代日语译文，第一卷译及《桐壶》至《花散里》。",undefined],
 [proust,clarityDebate,"参与","mallarme-bnf","法国国家图书馆年表登记普鲁斯特与马拉美就诗歌晦涩发生论争。",1896],
 ["author:mallarme",clarityDebate,"参与","mallarme-bnf","法国国家图书馆年表记载马拉美以文章介入有关诗歌晦涩的讨论。",1896],
 [proust,obscurity,"创作","mallarme-debate","马拉美博物馆年表注明普鲁斯特在 7 月 15 日的《白色评论》发表《反对晦涩》。",1896],
 ["author:mallarme",mystery,"创作","mallarme-debate","马拉美博物馆把《文学中的神秘》列在作家 1896 年的发表记录中。",1896],
 [mystery,obscurity,"回应","mallarme-debate","博物馆明确标注，马拉美在同一刊物发表《文学中的神秘》，回应普鲁斯特的《反对晦涩》。",1896],
 [obscurity,clarityDebate,"论争文本","mallarme-debate","普鲁斯特 1896 年 7 月的文章是这轮公开讨论中的一篇。",1896],
 [mystery,clarityDebate,"论争文本","mallarme-debate","马拉美在《白色评论》发表的回应延续了有关文学晦涩的争辩。",1896],
 [proust,pleasures,"创作","proust-pleasures","Gallica 所藏出版物书名页将作者署为马塞尔·普鲁斯特。",1896],
 [france,pleasures,"作序","proust-pleasures","Gallica 馆藏著录阿纳托尔·法朗士为《欢乐与时日》撰序。",1896],
 ["author:rimbaud",season,"创作","rimbaud-season","法国国家图书馆书目署名兰波，并记载原作于 1873 年付印。",1873],
 [season,verlaine,"赠阅","rimbaud-season","法国国家图书馆书目所载摘要指出，兰波把有题签的作者本赠给魏尔兰。",1873],
 ["author:corbiere",amours,"创作","corbiere-amours","法国国家图书馆的作者权威记录列出科比埃尔署名的 1873 年《黄色的爱情》。",1873],
 ["author:faulkner","work:faulkner:sound-and-fury","创作","faulkner-bib","诺贝尔奖官网书目将《喧哗与骚动》列作福克纳 1929 年的小说。",1929],
 ["author:faulkner","work:faulkner:as-i-lay-dying","创作","faulkner-bib","诺贝尔奖官网书目将《我弥留之际》列作福克纳 1930 年的小说。",1930],
 ["author:garcia-marquez","work:catalog:world_es-soledad","创作","marquez-unesco","联合国教科文组织的访谈导言介绍马尔克斯 1967 年发表《百年孤独》。",1967],
 ["author:garcia-marquez","work:garcia-marquez:cholera","创作","marquez-unesco","联合国教科文组织的访谈把《霍乱时期的爱情》列为马尔克斯作品。",undefined],
] as const).map(([from,to,type,source,evidence,year])=>({
 from,to,type,source,evidence,year,status:"出处已核对",review:"source-checked",
 ...(type==="发文介入"?{referenceUrl:readingSources.find(s=>s.id==="dreyfus-aurore")!.url}:{}),
}));
