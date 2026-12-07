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

export const readingEntries = [
 {id:controversy, title:"1927 年小说情节之争", description:"从两篇连载看小说的情节与写法"},
 {id:poets, title:"《被诅咒的诗人》", description:"循魏尔兰的评论读三位诗人"},
 {id:dreyfus, title:"德雷福斯事件", description:"读公开信、请愿与小说再现"},
] as const;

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
] as const).map(([id,name,kind,alias,language])=>({id,name,kind,alias,language,country:language==="ja"?"日本":"法国"}));

export const readingSources:Source[] = ([
 ["plot-ndl","文芸的な、余りに文芸的な／饒舌録ほか","日本国立国会图书馆","2017","ja","https://ndlsearch.ndl.go.jp/books/R100000002-I028474742","内容细目及目次：昭和二年《改造》各期连载"],
 ["plot-kodansha","芥川 vs. 谷崎论争","讲谈社","2017","ja","https://www.kodansha.co.jp/book/products/0000211319","内容介绍：新潮合评会与《改造》往复批评"],
 ["plot-aozora","文芸的な、余りに文芸的な","青空文库","1927","ja","https://www.aozora.gr.jp/cards/000879/files/26_15271.html","第一节「話らしい話のない小説」及第二十九节「再び谷崎潤一郎氏に答ふ」"],
 ["tanizaki-ndl","陰翳礼讃","日本国立国会图书馆","1939","ja","https://ndlsearch.ndl.go.jp/books/R100000002-I000000706351","著者、目次：阴翳礼赞（第 57 页）"],
 ["poetes-bnf","Les poètes maudits","法国国家图书馆","1884","fr","https://catalogue.bnf.fr/ark:/12148/cb13188866g","题名权威记录：Note(s) sur l’œuvre，1884 初版三篇"],
 ["dreyfus-aurore","L’Aurore","Gallica · 法国国家图书馆","1898","fr","https://gallica.bnf.fr/conseils/content/laurore","1898 年 1 月 13 日《曙光报》头版"],
 ["dreyfus-bnf","Zola dans l’Affaire Dreyfus","法国国家图书馆","未载","fr","https://classes.bnf.fr/pdf/Zola3.pdf#page=5","第 5 页：La victoire des dreyfusards，复审请愿及首批签署人"],
 ["dreyfus-zola","Zola dans l’Affaire Dreyfus","法国国家图书馆","未载","fr","https://classes.bnf.fr/pdf/Zola3.pdf#page=4","第 4 页：《我控诉！》的写作与 1898 年 1 月 13 日刊行"],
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
 [guermantes,dreyfus,"作品再现","dreyfus-fiction","小说借德雷福斯事件写出社交圈中人物的不同立场与分裂。",undefined],
] as const).map(([from,to,type,source,evidence,year])=>({
 from,to,type,source,evidence,year,status:"出处已核对",review:"source-checked",
 ...(type==="发文介入"?{referenceUrl:readingSources.find(s=>s.id==="dreyfus-aurore")!.url}:{}),
}));

// Linked passages use the same entity IDs as the documented edges.
export const readingGuides:Record<string,readonly (string | {id:string; label?:string})[]> = {
 [controversy]:["从",{id:tanizaki},"的《",{id:chat},"》和",{id:akutagawa},"的《",{id:literary},"》读这场争论。两人把对小说情节的不同看法写进了 1927 年的《改造》。"],
 [literary]:["芥川在文中两次答复谷崎。读完可以接着看他所回应的《",{id:chat},"》，或回到",{id:controversy,label:"1927 年论争"},"，对照各期发表顺序。"],
 [tanizaki]:["谷崎用《",{id:chat},"》参与",{id:controversy,label:"小说情节之争"},"。也可读他的《",{id:"work:catalog:research_8"},"》，或从他翻译的《",{id:"translation:aozora:61341",label:"厄舍府的倒塌"},"》还可以继续追到爱伦·坡的原作。"],
 [poets]:[{id:verlaine},"在 1884 年初版中介绍了",{id:"author:corbiere",label:"科比埃尔"},"、",{id:"author:rimbaud",label:"兰波"},"和",{id:"author:mallarme",label:"马拉美"},"。可从评论集分三路阅读，看看他挑选了哪些诗来介绍这些作者。"],
 [dreyfus]:["可以先读",{id:zola},"在《曙光报》发表的《",{id:accuse},"》，也可以沿",{id:petition,label:"复审请愿"},"查看签署者，或读《",{id:guermantes},"》里的社交圈怎样因案件分裂。"],
 [petition]:[{id:proust},"与",{id:france},"都是首批签署人。请愿要求复审",{id:dreyfus,label:"德雷福斯案"},"并解除对左拉的制裁。"],
 [guermantes]:["读",{id:proust},"怎样让",{id:dreyfus},"进入小说人物的对话与立场分歧。此卷属于《",{id:"work:french:recherche"},"》。"],
};
