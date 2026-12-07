import type {CatalogBatch,CatalogNode,Claim} from "./catalog-import.ts";

type Credit=readonly [id:string,name:string,alias?:string];
type Witness={
 id:string; work:string; title:string; aliases:string[]; original:string; genre:string;
 author?:Credit; traditional?:boolean; translators:Credit[]; translated:string; language:string;
 source:string; publisher:string; locator:string; edition?:string; editionLanguage?:string; note:string; evidenceUrl?:string;
};
const pushkin=["pushkin","亚历山大·普希金","Александр Пушкин"] as const;
const agnon=["catalog:world_he-agnon","谢缪尔·约瑟夫·阿格农","ש״י עגנון"] as const;
const halkin=["hillel-halkin","Hillel Halkin"] as const;
const pg="Project Gutenberg";
const nineCloudWork={
 work:"gim-manjung:nine-cloud-dream",title:"九云梦",aliases:["구운몽","九雲夢","The Nine Cloud Dream","Guunmong"],
 original:"und",genre:"古典小说",
};
const records:Witness[]=[
 {...nineCloudWork,id:"ltikorea:414250",author:["gim-manjung","金万重","김만중"],
  translators:[["anna-artemeva","Анна Андреевна Артемьева","А. А. Артемьева"],["gennady-rachkov","Геннадий Евгеньевич Рачков","Г. Рачков"]],
  translated:"Облачный сон девяти（1961 双人俄译）",language:"ru",source:"https://library.ltikorea.or.kr/translatedbooks/414250",
  publisher:"Literature Translation Institute of Korea",locator:"Translator, Original Language, Published Year",
  edition:"Облачный сон девяти（1961 纸本）",
  note:"目录登记两位译者，所译底稿语种为韩语。韩文和汉文均有传本，原初语种与传本先后仍待核。",
  evidenceUrl:"https://library.ltikorea.or.kr/originalworks/100391"},
 {...nineCloudWork,id:"ndl:000001271818",translators:[["hong-sang-gyu","洪相圭"]],
  translated:"《九雲夢》洪相圭日译",language:"ja",source:"https://ndlsearch.ndl.go.jp/books/R100000002-I000001271818",
  publisher:"日本国立国会图书馆",locator:"内容細目 / 九雲夢，書誌ID 000001271818",
  edition:"韓国古典文学選集 第2巻（高麗書林，1975）",note:"内容细目明确登记洪相圭日译。该条书目未指出所用韩文本或汉文本文献。"},
 {...nineCloudWork,id:"ltikorea:27390",translators:[["heinz-insu-fenkl","Heinz Insu Fenkl"]],
  translated:"The Nine Cloud Dream（Fenkl 英译）",language:"en",source:"https://library.ltikorea.or.kr/translatedbooks/27390",
  publisher:"Literature Translation Institute of Korea",locator:"Translator, Original Language, ISBN 9780143131274",
  edition:"The Nine Cloud Dream（Penguin Classics，2019）",note:"目录登记对应的韩文题名、英译译者及 Penguin 纸本。"},
 {id:"ltikorea:2273",work:"yun-dongju:sky-wind-stars-poetry",title:"天空、风、星星和诗",aliases:["하늘과 바람과 별과 시","Sky, Wind, Stars and Poetry"],original:"ko",
  genre:"现代诗集",author:["yun-dongju","尹东柱","윤동주"],translators:[["ibuki-go","伊吹鄕","伊吹郷"]],
  translated:"空と風と星と詩（伊吹鄕日译）",language:"ja",source:"https://library.ltikorea.or.kr/translatedbooks/2273",
  publisher:"Literature Translation Institute of Korea",locator:"Translator, Original Language, ISBN 4877140646；Description",
  edition:"空と風と星と詩 尹東柱全詩集（影書房，2004）",
  note:"说明登记韩语原诗集及日译，日译合收了三次本集增补的诗。"},
 {id:"aozora:43598",work:"catalog:world_ru-cherry",title:"樱桃园",aliases:["Вишнёвый сад","The Cherry Orchard","桜の園"],original:"ru",
  genre:"戏剧",translators:[["jinzai-kiyoshi","神西清","神西 清"]],translated:"《桜の園》神西清日译",language:"ja",
  source:"https://www.aozora.gr.jp/cards/001155/card43598.html",publisher:"青空文库",locator:"図書カード 43598 / 翻訳者、底本データ",
  edition:"桜の園（青空文库 43598）",note:"书目卡标记神西清译，分列录入使用的第 62 刷及校对使用的第 47 刷改版。"},

 {id:"pg:2610",work:"french:notre-dame",title:"巴黎圣母院",aliases:["Notre-Dame de Paris"],original:"fr",genre:"历史小说",
  translators:[["isabel-florence-hapgood","Isabel Florence Hapgood"]],translated:"Notre-Dame de Paris（Hapgood 英译）",language:"en",source:"https://digital.library.upenn.edu/webbin/gutbook/lookup?num=2610",
  publisher:"University of Pennsylvania · Online Books Page",locator:"Project Gutenberg release 2610 / translated by",edition:"Project Gutenberg 2610",note:"宾大书目明确登记《巴黎圣母院》译者与电子版号。"},
 {id:"oxford:9780199536900",work:"french:bonheur",title:"妇女乐园",aliases:["Au Bonheur des dames","The Ladies’ Paradise"],original:"fr",genre:"小说",
  translators:[["brian-nelson","Brian Nelson"]],translated:"The Ladies’ Paradise（Nelson 英译）",language:"en",source:"https://www.oup.com.au/books/general-interest/literature/9780199536900",
  publisher:"Oxford University Press",locator:"Description / Au Bonheur des Dames；Authors / Brian Nelson；ISBN",edition:"Oxford World’s Classics（2008 版）",note:"Oxford 书目将该英译与左拉《妇女乐园》对应。"},
 {id:"oxford:9780199555116",work:"french:rebours",title:"逆流",aliases:["À rebours","Against Nature"],original:"fr",genre:"小说",
  translators:[["margaret-mauldon","Margaret Mauldon"]],translated:"Against Nature（Mauldon 英译）",language:"en",source:"https://global.oup.com/academic/product/against-nature-9780199555116",
  publisher:"Oxford University Press",locator:"Translated by / Margaret Mauldon；ISBN 9780199555116",edition:"Oxford World’s Classics（ISBN 9780199555116）",note:"书目区分 Mauldon 翻译和 Nicholas White 导言。"},
 {id:"routledge:9780415529112",work:"french:etre-neant",title:"存在与虚无",aliases:["L’Être et le Néant","Being and Nothingness"],original:"fr",genre:"哲学著作",
  translators:[["sarah-richmond","Sarah Richmond"]],translated:"Being and Nothingness（Richmond 英译）",language:"en",
  source:"https://www.routledge.com/Being-and-Nothingness-An-Essay-in-Phenomenological-Ontology/Moran-Richmond-Sartre/p/book/9780415529112",
  publisher:"Routledge",locator:"Description / Original published in French (1943), Translated by",edition:"Routledge（2018，ISBN 9780415529112）",note:"出版社明确标注 1943 年法语原作与 Sarah Richmond 英译。"},
 {id:"wesleyan:9780819512284",work:"french:alcools",title:"醇酒集",aliases:["Alcools"],original:"fr",genre:"现代诗集",
  translators:[["donald-revell","Donald Revell"]],translated:"Alcools（Revell 英译）",language:"en",source:"https://www.weslpress.org/9780819512284/alcools/",
  publisher:"Wesleyan University Press",locator:"Translated / Donald Revell；Description / facing pages；ISBN",edition:"Alcools（1995 法英对照纸本）",editionLanguage:"mul",
  note:"诗集英译为独立译本，出版社说明 1995 纸本为法英对页。"},

 {id:"pg:23997",work:"catalog:world_ru-onegin",title:"叶甫盖尼·奥涅金",aliases:["Евгений Онегин","Eugene Onegin"],original:"ru",genre:"诗体小说",author:pushkin,
  translators:[["henry-spalding","Henry Spalding"]],translated:"《叶甫盖尼·奥涅金》Spalding 英译",language:"en",source:"https://www.gutenberg.org/ebooks/23997",
  publisher:pg,locator:"About this eBook / Author, Translator, Title",edition:"Project Gutenberg 23997",note:"书目署名 Henry Spalding，文类登记为诗体小说。"},
 {id:"pg:4344",work:"pushkin:captains-daughter",title:"上尉的女儿",aliases:["Капитанская дочка","The Captain’s Daughter","Marie; a story of Russian love"],original:"ru",genre:"历史小说",author:pushkin,
  translators:[["marie-zielinska","Marie H. de Zielinska"]],translated:"Marie; a story of Russian love（Zielinska 英译）",language:"en",source:"https://www.gutenberg.org/ebooks/4344",
  publisher:pg,locator:"About this eBook / Author, Translator, Title and Note",edition:"Project Gutenberg 4344",note:"英语目录题名为 Marie; a story of Russian love，附注标出对应的普希金小说。"},
 {id:"pg:1081",work:"gogol:dead-souls",title:"死魂灵",aliases:["Мёртвые души","Dead Souls"],original:"ru",genre:"小说",author:["gogol","尼古拉·果戈理","Николай Гоголь"],
  translators:[["dj-hogarth","D. J. Hogarth"]],translated:"《死魂灵》Hogarth 英译",language:"en",source:"https://www.gutenberg.org/files/1081/1081-h/1081-h.htm",
  publisher:pg,locator:"Title page / Translated by；Preparer’s Note",edition:"Project Gutenberg 1081",note:"该英译电子版包含第一部及传世第二部的部分内容。John Cournos 署名作序。"},
 {id:"pg:54991-monument",work:"pushkin:monument",title:"纪念碑",aliases:["Я памятник себе воздвиг нерукотворный","My Monument"],original:"ru",genre:"抒情诗",author:pushkin,
  translators:[["ivan-panin","Ivan Panin"]],translated:"My Monument（Panin 英译）",language:"en",source:"https://www.gutenberg.org/files/54991/54991-h/54991-h.htm",
  publisher:pg,locator:"Title page / Translated from the Russian；Contents / My Monument",edition:"Poems by Alexander Pushkin（Project Gutenberg 54991）",note:"题名页署名潘宁译自俄语，译诗收入该书。"},
 {id:"cup:9780231139724",work:"kim-sowol:azaleas",title:"金达莱花",aliases:["진달래꽃","Azaleas"],original:"ko",genre:"现代诗集",author:["kim-sowol","金素月","김소월"],
  translators:[["david-mccann","David R. McCann"]],translated:"Azaleas（McCann 英译诗集）",language:"en",source:"https://cup.columbia.edu/book/azaleas/9780231139724/",
  publisher:"Columbia University Press",locator:"Book title / Translated by；Description / 1925；Hardcover ISBN",edition:"Azaleas（2007 精装版）",note:"出版社说明 1925 年原诗集与 2007 年具名英译。"},
 {id:"ltikorea:22459",work:"korean:hong-gildong",title:"洪吉童传",aliases:["홍길동전","Honggildongjeon"],original:"ko",genre:"古典小说",author:["heo-gyun","许筠","허균"],traditional:true,
  translators:[["minsoo-kang","Minsoo Kang"]],translated:"The Story of Hong Gildong（Minsoo Kang 英译）",language:"en",source:"https://library.ltikorea.or.kr/translatedbooks/22459",
  publisher:"Literature Translation Institute of Korea",locator:"Translator, Original Title, Original Language, ISBN 9780143107699",edition:"Penguin Classics（2016，ISBN 9780143107699）",note:"馆藏明确标记原作韩语与译者。许筠为传统署名，作者归属保留讨论空间。"},
 {id:"koreajournal:2020-179",work:"catalog:world_ko-chunhyang",title:"春香传",aliases:["춘향전","Chunhyangjeon"],original:"ko",genre:"古典叙事",
  translators:[["horace-newton-allen","Horace Newton Allen"]],translated:"Chun Yang（Allen 英语译述）",language:"en",source:"https://www.kci.go.kr/kciportal/landing/article.kci?arti_id=ART002571489",
  publisher:"Korea Journal / Korean Citation Index",locator:"Abstract；参考文献 1；Korean Tales / Chun Yang",edition:"Korean Tales（Project Gutenberg 55539）",
  note:"论文将 Allen 的 1889 年文本作为较早的英语译述考察，具体韩文底本未作断定。",evidenceUrl:"https://www.gutenberg.org/files/55539/55539-h/55539-h.htm"},
 {id:"nyup:9781479834945",work:"al-maarri:forgiveness",title:"宽恕书",aliases:["رسالة الغفران","Risālat al-ghufrān","The Epistle of Forgiveness"],original:"ar",genre:"韵文体书信与讽刺散文",author:["al-maarri","阿布·阿拉·马阿里","أبو العلاء المعري"],
  translators:[["gregor-schoeler","Gregor Schoeler"],["geert-jan-van-gelder","Geert Jan van Gelder"]],translated:"The Epistle of Forgiveness（Schoeler 与 van Gelder 英译）",language:"en",
  source:"https://nyupress.org/9781479834945/the-epistle-of-forgiveness/",publisher:"NYU Press · Library of Arabic Literature",locator:"Translated by；English-only edition；ISBN 9781479834945",
  edition:"The Epistle of Forgiveness（2016 英语合卷）",note:"出版社标明二人为译者，Matthew Reynolds 作序，纸本为两个分卷的英语合刊。"},
 {id:"agnon-house:bridal-canopy",work:"catalog:world_he-agnon",title:"婚礼的华盖",aliases:["הכנסת כלה","The Bridal Canopy"],original:"he",genre:"小说",author:agnon,
  translators:[["im-lask","I. M. Lask"]],translated:"The Bridal Canopy（Lask 英译）",language:"en",source:"https://agnonhouse.org.il/translations/",publisher:"Agnon House",
  locator:"Translations 表 / The Bridal Canopy / Language, Translator, Story Name",note:"文学馆译介目录明确区分希伯来语作品与 Lask 英译。"},
 {id:"agnon-house:simple-story",work:"agnon:simple-story",title:"平凡的故事",aliases:["סיפור פשוט","A Simple Story"],original:"he",genre:"小说",author:agnon,
  translators:[halkin],translated:"A Simple Story（Halkin 英译）",language:"en",source:"https://agnonhouse.org.il/translations/",publisher:"Agnon House",
  locator:"Translations 表 / A Simple Story / Language, Translator, Story Name",note:"文学馆译介目录登记希伯来语题名与具名英译。"},
 {id:"ybc:glikl",work:"glikl:memoirs",title:"格莉克尔回忆录",aliases:["Glikl Memoirs, 1691–1719","Glikl bas Leib"],original:"yi",genre:"回忆录",author:["glikl","格莉克尔","Glikl of Hameln"],
  translators:[["sara-friedman","Sara Friedman"]],translated:"Glikl Memoirs, 1691–1719（Friedman 英译）",language:"en",
  source:"https://shop.yiddishbookcenter.org/products/glikl-memoirs-1691-1719",publisher:"Yiddish Book Center",locator:"Description / Translated from the Yiddish by；author and date range",
  note:"机构书目区分原著、Sara Friedman 英译和 Chava Turniansky 注释。"},
 {id:"nyup:9781479800841",work:"al-hariri:maqamat",title:"哈里里玛卡梅",aliases:["مقامات الحريري","Maqāmāt al-Ḥarīrī","Impostures"],original:"ar",genre:"玛卡梅",author:["al-hariri","哈里里","الحريري"],
  translators:[["michael-cooperson","Michael Cooperson"]],translated:"Impostures（Cooperson 英译）",language:"en",source:"https://nyupress.org/9781479800841/impostures/",
  publisher:"NYU Press · Library of Arabic Literature",locator:"Translated by；Description；ISBN 9781479800841",edition:"Impostures（2020 精装版）",
  note:"出版社登记 Michael Cooperson 英译及其处理不同语体的译法。"},
 {id:"nyup:9781479813247",work:"al-jawbari:charlatans",title:"骗子之书",aliases:["كشف الأسرار","The Book of Charlatans"],original:"ar",genre:"轶事与行骗技法记述",author:["al-jawbari","贾乌巴里","الجوبرى"],
  translators:[["humphrey-davies","Humphrey Davies"]],translated:"The Book of Charlatans（Davies 英译）",language:"en",
  source:"https://nyupress.org/9781479813247/the-book-of-charlatans/",publisher:"NYU Press · Library of Arabic Literature",
  locator:"Translated by；Description；ISBN 9781479813247",edition:"The Book of Charlatans（2022 平装版）",note:"出版社登记 Humphrey Davies 为原作的英语译者。"},
 {id:"abtexts:buddhacarita",work:"sarit:asvaghosa-buddhacarita",title:"Buddhacarita",aliases:["佛所行赞","बुद्धचरित","Acts of the Buddha"],original:"sa",genre:"叙事诗",
  translators:[["edward-cowell","Edward B. Cowell"]],translated:"Buddhacarita（Cowell 英译，电子校注本）",language:"en",
  source:"https://ancient-buddhist-texts.net/Texts-and-Translations/Buddhacarita/index.htm",publisher:"Ancient Buddhist Texts",
  locator:"Preface to the digital edition / Cowell 1894 and Johnston supplements",edition:"Ancient Buddhist Texts（2005 校注电子版）",
  note:"电子校注以 Cowell 英译为主体，限前十四章，含 Johnston 补段。正文不能视为全作的单一译本。"},
 {id:"agnon-house:story-scribe",work:"agnon:story-scribe",title:"אגדת הסופר",aliases:["The Tale of the Scribe"],original:"he",genre:"短篇小说",author:agnon,
  translators:[["isaac-franck","Isaac Franck"]],translated:"The Tale of the Scribe（Franck 英译）",language:"en",source:"https://agnonhouse.org.il/translations/",
  publisher:"Agnon House",locator:"Translations 表 / The Tale of the Scribe / Language, Translator, Story Name",note:"文学馆目录登记希伯来语短篇题名及 Isaac Franck 英译。"},
 {id:"ybc:motl",work:"sholem-aleichem:motl",title:"莫特尔，领唱者之子",aliases:["Motl, the Cantor’s Son","מאָטל פּייסי דעם חזנ'ס"],original:"yi",genre:"小说",author:["sholem-aleichem","肖洛姆·阿莱赫姆","שלום עליכם"],
  translators:[halkin],translated:"Motl, the Cantor’s Son（Halkin 英译）",language:"en",
  source:"https://www.yiddishbookcenter.org/about/white-goat-press-0/sholem-aleichem",publisher:"Yiddish Book Center · White Goat Press",
  locator:"Book title / translated by Hillel Halkin; novel description",edition:"White Goat Press（2026，两部作品合刊）",
  note:"该英译同书还收录另一部小说，两部原作彼此独立。"},
];

function person([id,name,alias]:Credit):CatalogNode{return {id:"author:"+id,kind:"person",name,aliases:alias?[alias]:[]};}
export const locatedTranslationBatches:CatalogBatch[]=records.map(row=>{
 const source="located:"+row.id,work="work:"+row.work,translation="translation:located:"+row.id;
 const nodes:CatalogNode[]=[
  {id:work,kind:"work",name:row.title,aliases:row.aliases,language:row.original,genre:row.genre},
  {id:translation,kind:"translation",name:row.translated,aliases:[],language:row.language},
 ];
 const claims:Claim[]=[];
 function claim(from:string,to:string,predicate:Claim["predicate"]){
  claims.push({from,to,predicate,source,locator:row.locator,evidence:row.note,referenceUrl:row.evidenceUrl,origin:"catalog",review:"checked"});
 }
 if(row.author){
  const author=person(row.author);
  nodes.push(author);
  claim(author.id,work,row.traditional?"attribution":"authorship");
 }
 for(const credit of row.translators){
  const translator=person(credit);
  nodes.push(translator);
  claim(translator.id,translation,"translates");
 }
 claim(translation,work,"translationOf");
 if(row.edition){
  const id="edition:located:"+row.id;
  nodes.push({id,kind:"edition",name:row.edition,aliases:[],language:row.editionLanguage??row.language});
  claim(id,translation,"editionOf");
 }
 return {id:source,mode:"bibliographic",nodes,claims,sources:[{
  id:source,title:row.translated,publisher:row.publisher,url:row.source,locator:row.locator,version:row.id,
  license:"仅录公开书目事实与题名",licenseUrl:row.publisher===pg?"https://www.gutenberg.org/ebooks/offline_catalogs.html":row.source,
 }]};
});
