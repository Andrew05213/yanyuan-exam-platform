import type {CatalogBatch,CatalogNode,Claim} from "./catalog-import.ts";

type Credit=readonly [id:string,name:string,alias?:string];
type Witness={
 id:string; work:string; title:string; aliases:string[]; original:string; genre:string;
 author?:Credit; traditional?:boolean; translators:Credit[]; translated:string; language:string;
 source:string; publisher:string; locator:string; edition?:string; editionId?:string; editionLanguage?:string; note:string; evidenceUrl?:string;
};
const pushkin=["pushkin","亚历山大·普希金","Александр Пушкин"] as const;
const agnon=["catalog:world_he-agnon","谢缪尔·约瑟夫·阿格农","ש״י עגנון"] as const;
const halkin=["hillel-halkin","Hillel Halkin"] as const;
const pg="Project Gutenberg";
const nineCloudWork={
 work:"gim-manjung:nine-cloud-dream",title:"九云梦",aliases:["구운몽","九雲夢","The Nine Cloud Dream","Guunmong"],
 original:"und",genre:"古典小说",
};
const garnett=["constance-garnett","Constance Garnett"] as const;
const tolstoy=["tolstoy","列夫·托尔斯泰","Лев Толстой"] as const;
const dostoevsky=["catalog:world_ru-crime","费奥多尔·陀思妥耶夫斯基","Фёдор Достоевский"] as const;
const chekhov=["catalog:world_ru-cherry","安东·契诃夫","Антон Чехов"] as const;
const gogol=["gogol","尼古拉·果戈理","Николай Гоголь"] as const;
const turgenev=["turgenev","伊万·屠格涅夫","Иван Тургенев"] as const;
const hogarth=["cj-hogarth","C. J. Hogarth"] as const;
const lermontov=["lermontov","米哈伊尔·莱蒙托夫","Михаил Лермонтов"] as const;

type RussianWork=readonly [number,string,string,string,string,Credit,readonly Credit[],string?];
const russianWorks:RussianWork[]=[
 [2600,"tolstoy:战争与和平","战争与和平","Война и мир","War and Peace",tolstoy,[["aylmer-maude","Aylmer Maude"],["louise-maude","Louise Maude"]],"长篇小说"],
 [2554,"catalog:world_ru-crime","罪与罚","Преступление и наказание","Crime and Punishment",dostoevsky,[garnett],"小说"],
 [7986,"catalog:world_ru-cherry","樱桃园","Вишнёвый сад","The Cherry Orchard",chekhov,[["julius-west","Julius West"]],"戏剧"],
 [23058,"pushkin:queen-of-spades","黑桃皇后","Пиковая дама","The Queen of Spades",pushkin,[["h-twitchell","H. Twitchell"]],"短篇小说"],
 [5089,"pushkin:boris-godunov","鲍里斯·戈都诺夫","Борис Годунов","Boris Godunov",pushkin,[["alfred-hayes","Alfred Hayes"]],"诗体戏剧"],
 [913,"lermontov:hero-of-our-time","当代英雄","Герой нашего времени","A Hero of Our Time",lermontov,[["marr-murray","Marr Murray"],["jh-wisdom","J. H. Wisdom"]],"小说"],
 [3735,"gogol:inspector-general","钦差大臣","Ревизор","The Inspector-General",gogol,[["thomas-seltzer","Thomas Seltzer"]],"戏剧"],
 [13415,"chekhov:lady-with-dog","带小狗的女人","Дама с собачкой","The Lady with the Dog",chekhov,[garnett],"短篇小说"],
 [13505,"chekhov:duel","决斗","Дуэль","The Duel",chekhov,[garnett],"中篇小说"],
 [55351,"chekhov:three-sisters","三姐妹","Три сестры","The Three Sisters",chekhov,[["elena-harper","Elena Harper"],["temi-rose","Temi Rose"]],"戏剧"],
 [30723,"turgenev:fathers-and-sons","父与子","Отцы и дети","Fathers and Children",turgenev,[garnett],"小说"],
 [56878,"turgenev:first-love","初恋","Первая любовь","First Love",turgenev,[["isabel-florence-hapgood","Isabel Florence Hapgood"]],"中篇小说"],
 [8597,"turgenev:sportsmans-sketches","猎人笔记","Записки охотника","A Sportsman's Sketches",turgenev,[garnett],"叙事散文集"],
 [6900,"turgenev:rudin","罗亭","Рудин","Rudin",turgenev,[garnett],"小说"],
 [600,"dostoevsky:notes-underground","地下室手记","Записки из подполья","Notes from the Underground",dostoevsky,[garnett],"中篇小说"],
 [2638,"dostoevsky:idiot","白痴","Идиот","The Idiot",dostoevsky,[["eva-martin","Eva Martin"]],"小说"],
 [28054,"dostoevsky:brothers-karamazov","卡拉马佐夫兄弟","Братья Карамазовы","The Brothers Karamazov",dostoevsky,[garnett],"小说"],
 [8117,"dostoevsky:demons","群魔","Бесы","The Possessed",dostoevsky,[garnett],"小说"],
 [36034,"dostoevsky:white-nights","白夜","Белые ночи","White Nights",dostoevsky,[garnett],"短篇小说"],
 [2197,"dostoevsky:gambler","赌徒","Игрок","The Gambler",dostoevsky,[hogarth],"小说"],
 [1399,"tolstoy:anna-karenina","安娜·卡列尼娜","Анна Каренина","Anna Karenina",tolstoy,[garnett],"小说"],
 [1938,"tolstoy:resurrection","复活","Воскресение","Resurrection",tolstoy,[["louise-maude","Louise Maude"]],"小说"],
 [54700,"goncharov:oblomov","奥勃洛莫夫","Обломов","Oblomov",["goncharov","伊万·冈察洛夫","Иван Гончаров"],[hogarth],"小说"],
 [52468,"gorky:lower-depths","底层","На дне","The Lower Depths",["gorky","马克西姆·高尔基","Максим Горький"],[["jenny-covan","Jenny Covan"]],"戏剧"],
];
const containedRussian:Record<number,string>={
 7986:"Plays by Anton Chekhov, Second Series / The Cherry Orchard",
 13415:"The Lady with the Dog and Other Stories / 首篇",13505:"The Duel and Other Stories / 首篇",
 56878:"First Love, and Other Stories / 首篇",8597:"A Sportsman's Sketches / Volume I",
 36034:"White Nights, and Other Stories / 首篇",
};
const russianBatches:Witness[]=russianWorks.map(([number,work,title,ru,en,author,credits,genre])=>({
 id:"pg:"+number,work,title,aliases:[ru,en],original:"ru",genre:genre??"小说",author,translators:[...credits],
 translated:en+"（"+credits.map(item=>item[1]).join("、")+" 英译）",language:"en",
 source:"https://www.gutenberg.org/ebooks/"+number,publisher:pg,
 locator:"About this eBook / Author, Translator, Title"+(containedRussian[number]?"；"+containedRussian[number]:""),
 edition:"Project Gutenberg "+number,note:containedRussian[number]
  ?"该电子版本的收录位置："+containedRussian[number]+"。":"目录登记作者、具名译者及电子版本。",
}));

const pushkinPoems:Witness[]=[
 ["prophet","先知","Пророк","The Prophet",74],
 ["black-shawl","黑披巾","Чёрная шаль","The Black Shawl",82],
].map(([slug,title,ru,en,page]):Witness=>({
 id:"pg:54991-"+slug,work:"pushkin:"+slug,title:String(title),aliases:[String(ru),String(en)],original:"ru",
 genre:slug==="prophet"?"抒情诗":"叙事诗",author:pushkin,translators:[["ivan-panin","Ivan Panin"]],
 translated:en+"（Panin 英译）",language:"en",source:"https://www.gutenberg.org/files/54991/54991-h/54991-h.htm",
 publisher:pg,locator:"Title page / Translated from the Russian；Contents / "+en+", p. "+page,
 edition:"Poems by Alexander Pushkin（Project Gutenberg 54991）",editionId:"pg:54991-monument",
 note:"独立诗篇有明确篇名，沿用同一 Ivan Panin 选集的电子版本。",
}));
const lti="Literature Translation Institute of Korea";
const ltiBook=(id:number)=>"https://library.ltikorea.or.kr/translatedbooks/"+id;
const koreanWorks:Witness[]=[
 {id:"ltikorea:413121-sim",work:"korean:sim-cheong",title:"沈清传",aliases:["심청전","Simcheongjeon","The Story of Sim Cheong"],
  original:"ko",genre:"古典叙事",translators:[["hong-jong-u","洪鍾宇","Hong Tjyong-Ou"]],
  translated:"Le Bois sec refleuri（洪鍾宇法语译述）",language:"fr",source:"https://library.ltikorea.or.kr/themes/413121",
  publisher:lti,locator:"Le Bois sec refleuri / Translator；The Story of Sim Cheong",
  edition:"Le Bois sec refleuri（LTI Korea，2016）",evidenceUrl:ltiBook(699),
  note:"文学翻译院列朝鲜古典叙事与洪鍾宇法语译述；韩语原文题名见独立书目 699。作者无考。"},
 {id:"ltikorea:12739",work:"yi-sang:wings",title:"翅膀",aliases:["날개","Nalgae","Wings"],original:"ko",genre:"现代短篇",
  author:["yi-sang","李箱","이상"],translators:[["kevin-orourke","Kevin O’Rourke"]],
  translated:"Wings（O’Rourke 英译）",language:"en",source:ltiBook(12739),publisher:lti,locator:"Translator, Original Language, ISBN",
  edition:"Wings（Asia Publishers 韩英对照版，ISBN 9791156620686）",editionLanguage:"mul",note:"馆藏标明原文语种、译者与韩英对照系列。"},
 {id:"ltikorea:1408",work:"cho-sehui:dwarf",title:"矮人",aliases:["난장이가 쏘아올린 작은 공","The Dwarf"],original:"ko",genre:"连作小说",
  author:["cho-sehui","赵世熙","조세희"],translators:[["bruce-fulton","Bruce Fulton"],["ju-chan-fulton","Ju-Chan Fulton"]],
  translated:"The Dwarf（Fulton 夫妇英译）",language:"en",source:"https://uhpress.hawaii.edu/title/the-dwarf/",publisher:"University of Hawaiʻi Press",
  locator:"Translated by；Description；ISBN 9780824831011",edition:"The Dwarf（夏威夷大学出版社，ISBN 9780824831011）",evidenceUrl:ltiBook(1408),
  note:"出版社并列两位译者，LTI Korea 书目另核对原文语种。"},
 {id:"ltikorea:10944",work:"hwang-sunmi:hen",title:"走出院子的母鸡",aliases:["마당을 나온 암탉","The Hen Who Dreamed She Could Fly"],original:"ko",genre:"童话小说",
  author:["hwang-sunmi","黄善美","황선미"],translators:[["chi-young-kim","Chi-Young Kim"]],translated:"The Hen Who Dreamed She Could Fly（Chi-Young Kim 英译）",language:"en",
  source:ltiBook(10944),publisher:lti,locator:"Translator；Original Title；Original Language",edition:"The Hen Who Dreamed She Could Fly（Penguin Books）",
  note:"馆藏登记韩语原题、译者和英语版本。"},
 {id:"cup:9780231148986",work:"park-wansuh:shinga",title:"谁吃掉了所有的酸浆草",aliases:["그 많던 싱아는 누가 다 먹었을까","Who Ate Up All the Shinga?"],original:"ko",genre:"自传体小说",
  author:["park-wansuh","朴婉绪","박완서"],translators:[["yu-young-nan","Yu Young-nan"],["stephen-epstein","Stephen J. Epstein"]],
  translated:"Who Ate Up All the Shinga?（Yu 与 Epstein 英译）",language:"en",source:"https://cup.columbia.edu/book/who-ate-up-all-the-shinga/9780231148986/",
  publisher:"Columbia University Press",locator:"Translated by / Yu Young-nan and Stephen J. Epstein；ISBN",edition:"Who Ate Up All the Shinga?（ISBN 9780231148986）",note:"按出版社双译者署名及版次记录。"},
 {id:"prh:9781101906743",work:"han:human-acts",title:"少年来了",aliases:["소년이 온다","Human Acts"],original:"ko",genre:"当代小说",
  author:["nobel:1042","Han Kang","한강"],translators:[["deborah-smith","Deborah Smith"]],translated:"Human Acts（Deborah Smith 英译）",language:"en",
  source:"https://www.penguinrandomhouseretail.com/book/?isbn=9781101906743",publisher:"Penguin Random House",
  locator:"By Han Kang / Translated by Deborah Smith；ISBN 9781101906743",edition:"Human Acts（ISBN 9781101906743）",note:"按英文版版权页书目所列译者和 ISBN 登记。"},
 {id:"ltikorea:8440",work:"shin-kyungsook:please-look-after-mom",title:"请照顾好我妈妈",aliases:["엄마를 부탁해","Please Look After Mom"],original:"ko",genre:"当代小说",
  author:["shin-kyungsook","申京淑","신경숙"],translators:[["chi-young-kim","Chi-Young Kim"]],translated:"Please Look After Mom（Chi-Young Kim 英译）",language:"en",
  source:ltiBook(8440),publisher:lti,locator:"Translator；Original Title；Original Language",edition:"Please Look After Mom（LTI Korea 8440）",note:"馆藏区分原文题名和具名英译。"},
 {id:"ltikorea:27414",work:"kim-hyesoon:autobiography-death",title:"死亡自传",aliases:["죽음의 자서전","Autobiography of Death"],original:"ko",genre:"当代诗集",
  author:["kim-hyesoon","金惠顺","김혜순"],translators:[["don-mee-choi","Don Mee Choi"]],translated:"Autobiography of Death（Don Mee Choi 英译）",language:"en",
  source:ltiBook(27414),publisher:lti,locator:"Translator；Original Language；ISBN 9780811227346",
  edition:"Autobiography of Death（New Directions，2018）",note:"按诗集计一部原作，保留 2018 年具名英译版本。"},
 {id:"ltikorea:9284",work:"yi-munyol:twisted-hero",title:"我们扭曲的英雄",aliases:["우리들의 일그러진 영웅","Our Twisted Hero"],original:"ko",genre:"现代中篇",
  author:["yi-munyol","李文烈","이문열"],translators:[["kevin-orourke","Kevin O’Rourke"]],
  translated:"Our Twisted Hero（O’Rourke 英译）",language:"en",source:"https://www.hachettebookgroup.com/titles/yi-munyol/our-twisted-hero/9780786866700/",
  publisher:"Hachette Book Group",locator:"About the Author / Translator；ISBN 9780786866700",
  edition:"Our Twisted Hero（2001，ISBN 9780786866700）",evidenceUrl:"https://library.ltikorea.or.kr/originalworks/102135",
  note:"出版社有具名译者，LTI Korea 原作档案核对韩语题名。"},
 {id:"archipelago:three-generations",work:"yom-sangseop:three-generations",title:"三代",aliases:["삼대","Three Generations"],original:"ko",genre:"现代小说",
  author:["yom-sangseop","廉想涉","염상섭"],translators:[["yu-young-nan","Yu Young-nan"]],translated:"Three Generations（Yu Young-nan 英译）",language:"en",
  source:"https://archipelagobooks.org/book/three-generations/",publisher:"Archipelago Books",locator:"Translated from the Korean by Yu Young-nan；题名",
  edition:"Three Generations（Archipelago Books）",note:"出版社标明译自韩语及具名译者。"},
];
const records:Witness[]=[
 ...russianBatches,...pushkinPoems,...koreanWorks,
 {id:"prh:9780679761044",work:"kawabata:雪国",title:"雪国",aliases:["雪國","Snow Country"],original:"ja",genre:"长篇小说",
  author:["kawabata","川端康成","Yasunari Kawabata"],translators:[["edward-seidensticker","Edward G. Seidensticker"]],
  translated:"《雪国》赛登施蒂克英译",language:"en",source:"https://www.penguinrandomhouse.com/books/90459/snow-country-by-yasunari-kawabata/9780679761044/",
  publisher:"Penguin Random House",locator:"By Yasunari Kawabata / Translated by Edward G. Seidensticker；ISBN 9780679761044",
  note:"出版社页分别署原作者和具名英译者。"},
 {id:"nobel:kawabata-thousand-cranes",work:"kawabata:thousand-cranes",title:"千只鹤",aliases:["千羽鶴","Thousand Cranes"],original:"ja",genre:"长篇小说",
  author:["kawabata","川端康成","Yasunari Kawabata"],translators:[["edward-seidensticker","Edward G. Seidensticker"]],
  translated:"《千只鹤》赛登施蒂克英译",language:"en",source:"https://www.nobelprize.org/prizes/literature/1968/kawabata/bibliography/",
  publisher:"诺贝尔奖官网",locator:"Translations / Snow Country ; and, Thousand Cranes : the Nobel Prize Edition of Two Novels / translated by Edward G. Seidensticker",
  note:"诺奖书目中的两部小说合刊共用同一译者署名；两部原作与译文各自建条。"},
 {id:"pg:42704",work:"wilde:salome",title:"莎乐美",aliases:["Salomé"],original:"fr",genre:"独幕悲剧",
  author:["aozora-332","ワイルドオスカー","Oscar Wilde"],translators:[["alfred-bruce-douglas","阿尔弗雷德·布鲁斯·道格拉斯","Alfred Bruce Douglas"]],
  translated:"《莎乐美》道格拉斯英译",language:"en",source:"https://www.gutenberg.org/cache/epub/42704/pg42704-images.html",
  publisher:pg,locator:"Translator；题名页 Translated from the French of Oscar Wilde；Ross 导言",
  edition:"Project Gutenberg 42704",note:"馆藏页列出法语原作者、具名英语译者、导言作者和插图作者。"},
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
  const id="edition:located:"+(row.editionId??row.id);
  nodes.push({id,kind:"edition",name:row.edition,aliases:[],language:row.editionLanguage??row.language});
  claim(id,translation,"editionOf");
 }
 return {id:source,mode:"bibliographic",nodes,claims,sources:[{
  id:source,title:row.translated,publisher:row.publisher,url:row.source,locator:row.locator,version:row.id,
  license:"仅录公开书目事实与题名",licenseUrl:row.publisher===pg?"https://www.gutenberg.org/ebooks/offline_catalogs.html":row.source,
 }]};
});
