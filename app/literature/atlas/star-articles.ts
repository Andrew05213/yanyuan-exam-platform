export type Passage = {text:string;sources:string[]};
const p=(text:string,...sources:string[]):Passage=>({text,sources});
export function passageParts({text}:Passage){
 return text.split(/(\[\[[^\]]+\]\])/).filter(Boolean).map(part=>{
  if(!part.startsWith("[["))return part;
  const [id,label]=part.slice(2,-2).split("|");
  return {id,label};
 });
}

export const featureTitle="一篇作品怎样走进另一篇";
export const featureArticle=[
 {id:"start",title:"",paragraphs:[
  p("一九二七年，谷崎润一郎和芥川龙之介先后在同一份杂志上谈小说的情节。三十一年前，法国读者也在争论诗歌该有多难懂。把这两场争论放在一起读，可以留意一个问题：写作者怎样设想自己的读者？沿正文的名字还可以从论争走到翻译、诗选和小说里。"),
 ]},
 {id:"plot",title:"小说非得有曲折的故事吗",paragraphs:[
  p("从[[work:tanizaki:jozetsuroku|谷崎的《饶舌录》]]开始，再读[[work:akutagawa:bungeiteki|芥川的《文艺的，过于文艺的》]]。《改造》的刊期保留了往返的节奏：谷崎从二月号写起，芥川四月号的篇题明言答复谷崎。读芥川谈没有鲜明情节的小说时，可以先留意他把争辩转向了怎样阅读一篇小说。", "plot-ndl","plot-aozora"),
  p("同一个谷崎还有另一种工作：替读者换一种语言进入作品。跟着他的[[translation:genji:tanizaki-chuko|《源氏物语》现代日语译本]]，可以从二十世纪的小说论争走进平安物语。沿[[translation:aozora:61341|《厄舍府的倒塌》日译]]则会走到爱伦·坡的英语短篇。两条路都有具名译者，读起来却通向不同传统。", "genji-tanizaki","aozora:61341"),
 ]},
 {id:"genji",title:"在翻译和讲演里重读《源氏物语》",paragraphs:[
  p("谷崎的译文让现代日语读者从《桐壶》起读。回到[[work:genji|紫式部的《源氏物语》]]，同一卷的宫廷故事还可以沿大都会艺术博物馆的图录追读[[work:everlasting-sorrow|白居易《长恨歌》]]。一个方向关乎现代重述，一个方向关乎写作时已有的文学来源。","genji-tanizaki","genji-met","genji-exhibition"),
  p("另一个读者是[[author:kawabata|川端康成]]。他在诺贝尔讲演《美丽的日本与我》里回想自己怎样读平安文学。[[work:oe-lecture|大江健三郎的讲演]]既回应了川端的题名，也谈到自己与叶芝的精神亲近。由叶芝为[[work:song-offerings|《吉檀迦利》英语选译本]]所作的序，可以继续走向泰戈尔。","kawabata-heian","oe-lecture","song-offerings"),
 ]},
 {id:"poets",title:"诗人怎样把另一位诗人介绍给读者",paragraphs:[
  p("[[work:verlaine:poetes-maudits|《被诅咒的诗人》]]把评论、诗人画像和节录放在一起。初版读者可以从科比埃尔走到兰波或马拉美，每一篇都是魏尔兰自己的阅读和选择。另有一份可以互证的书目：[[work:rimbaud:saison-en-enfer|兰波《地狱一季》]]曾有题签本送给魏尔兰。", "poetes-bnf","rimbaud-season"),
  p("从谷崎的爱伦·坡译本转入[[school:symbolism|法国象征主义]]，再读到[[author:mallarme|马拉美]]，会在这里遇到另一场同刊往复。普鲁斯特在《白色评论》发表[[work:proust:contre-obscurite|《反对晦涩》]]，马拉美以《文学中的神秘》回应。此处有明确的文章和回应，适合和芥川、谷崎的争辩并读。", "movement:poe-symbolism","mallarme-debate","mallarme-bnf"),
 ]},
 {id:"dreyfus",title:"一桩案件怎样进入公开信、请愿和小说",paragraphs:[
  p("在[[event:dreyfus-affair|德雷福斯事件]]中，[[author:zola|左拉]]把公开信交给报纸，1898 年 1 月 13 日刊出《我控诉！》。之后的[[event:dreyfus-petition-1898|复审请愿]]把同一个问题变成联名要求。普鲁斯特与阿纳托尔·法朗士的署名，还可以和两人在《欢乐与时日》书名页上的作者、作序者关系对照着读。", "dreyfus-zola","dreyfus-aurore","dreyfus-bnf","proust-pleasures"),
  p("案件也进入了[[work:proust:guermantes|《盖尔芒特家那边》]]。第一部写圣卢在栋西埃尔的军官圈支持德雷福斯，话题一度被其他人回避，后来又成了他们议论圣卢的理由。沿着这段情节，可以回到真实的请愿，也可以留在[[work:french:recherche|《追忆似水年华》]]里观察政治立场怎样改变社交。", "guermantes-text","dreyfus-fiction","dreyfus-bnf"),
 ]},
 {id:"forms",title:"短诗的形式走得比诗句更远",paragraphs:[
  p("从[[author:catalog:research_2|松尾芭蕉]]出发，可以向前追到他阅读的李白，也可以顺着[[thought:haiku|俳句与发句传统]]向后读《在地铁车站》。庞德将人群里骤然撞见的面孔与一个自然物意象并置，这种短诗写法又能带读者进入[[school:imagism|意象主义]]。", "movement:basho","movement:haiku","movement:imagism"),
 ]},
 {id:"other-readers",title:"三种语言怎样重读同一部书",paragraphs:[
  p("[[work:gim-manjung:nine-cloud-dream|《九云梦》]]可从金万重读起，也可比较俄语、日语和英语的具名译文。1961 年双人俄译记录还明确写了翻译采用的底稿语种，让译本与它所依据的文本可以分别查考。","located:ltikorea:414250","located:ndl:000001271818","located:ltikorea:27390"),
  p("篇幅更短的实例是[[work:lu-xun-home|鲁迅《故乡》]]。同一篇文章既可以放回《呐喊》读，也可以比较佐藤春夫和井上红梅的译文。再把视线转向当代，[[author:mo-yan|莫言]]谈过英语、西语和德语作家如何经翻译进入他的阅读经验。这里可以继续分别追读作家与具体译本。", "pg:27166","aozora:59433","aozora:42939","mo-yan-autobiography"),
 ]},

 {id:"mishima",title:"从川端的一次推荐，读进三岛的四部作",paragraphs:[
  p("[[work:mishima:tobacco|《烟草》]]留下了三岛初入战后文坛的一次关键推荐。沿他的回忆可走到[[author:kawabata|川端康成]]，再回到[[author:mishima|三岛由纪夫]]的作品。读[[work:catalog:research_22|《丰饶之海》]]时，从《春雪》到《奔马》可以追同一个见证人本多，另外还能从他的早期长篇进入《假面的告白》或《金阁寺》。","mishima-kawabata","mishima-sea","runaway-horses","shin-mishima"),
 ]},
 {id:"detective",title:"杜宾的案件怎样传到布宜诺斯艾利斯和彼得堡",paragraphs:[
  p("爱伦·坡在信里把[[work:poe-marie-roget|《玛丽·罗热疑案》]]称为[[work:poe-rue-morgue|《莫尔格街凶杀案》]]的续篇。百余年后，[[author:catalog:world_es-ficciones|博尔赫斯]]用第一桩案件想象侦探小说最早的读者。另一条路线从[[work:poe-black-cat|《黑猫》]]进入[[work:dostoevsky:three-tales-poe|陀思妥耶夫斯基的导言]]，读俄语刊物如何介绍坡凭细节写出可信的离奇场面。","dupin-letter","borges-detective","poe-intro-study","poe-in-russian"),
  p("从这里还可转入[[author:constance-garnett|康斯坦斯·加内特]]的译作。她为《罪与罚》《地下室手记》和契诃夫的《带小狗的女人》留下具名英译，可以循着译者从一位俄语作家换到另一位。","located:pg:2554","located:pg:600","located:pg:13415"),
 ]},
 {id:"collections",title:"从一篇翻回它所在的书",paragraphs:[
  p("读[[work:catalog:world_es-ficciones|《虚构集》]]可从目录找《巴别图书馆》和《死亡与罗盘》，也能回到[[author:catalog:world_es-ficciones|博尔赫斯]]自己的写作回忆。换到[[author:aozora-332|王尔德]]，单篇《快乐王子》和同名故事集各有入口，《莎乐美》则可以在法语原作与具名英译之间往返。","borges-toc","borges-autobiography","wilde-tales","located:pg:42704"),
  p("[[author:nobel:645|聂鲁达]]的三组诗作可以从情诗、旅居和大陆历史分头读起。也可回到他在特木科认识米斯特拉尔的经历，追一段真实的阅读启发。","neruda-poetry"),
 ]},
 {id:"latin-american-boom",title:"拉丁美洲文学爆炸四巨头怎样互相读书",paragraphs:[
  p("从[[author:garcia-marquez|加西亚·马尔克斯]]的《百年孤独》出发，可以跟着译者拉巴萨读到[[author:cortazar|胡利奥·科塔萨尔]]的《跳房子》，或转进[[author:nobel:854|巴尔加斯·略萨]]的《绿房子》和《酒吧长谈》。略萨还和加西亚·马尔克斯共同谈过拉丁美洲小说。","boom-rabassa","boom-llosa"),
  p("由《城市与狗》的英译换一位译者，会遇到同样由肯普译出的[[work:fuentes:aura|《奥拉》]]。再沿作者读[[author:carlos-fuentes|卡洛斯·富恩特斯]]的《阿尔特米奥·克罗斯之死》与《最明净的地区》。另有一条独立的危地马拉入口，[[author:nobel:641|阿斯图里亚斯]]的书目可读《总统先生》《玉米人》《危地马拉传说》。","boom-llosa","boom-aura-kemp","boom-fuentes","boom-asturias"),
 ]},
 {id:"japan-nobel-translation",title:"从川端、大江的讲演读到战后小说",paragraphs:[
  p("[[work:kawabata-lecture|川端的诺奖讲演]]把《源氏物语》带入他自己的阅读回忆。沿大江对讲演题名的回应，进入[[author:oe|大江健三郎]]的长短篇：《个人的体验》《万延元年的足球队》《饲育》和《新人啊，醒来吧》。","kawabata-heian","oe-lecture","japan-oe-bib","japan-oe-study","japan-nathan-memoir"),
  p("从[[work:oe:personal-matter|《个人的体验》]]顺着英译署名找到[[author:john-nathan|约翰·纳坦]]，再沿他的译作读[[work:mishima:sailor|三岛的《午后曳航》]]，也可以从译者回到漱石的《明暗》。纳坦写过自己为何更换翻译计划，这给三部小说之间留下了可查的换乘。","japan-nathan","japan-nathan-memoir"),
 ]},
];

export const entryArticles:Record<string,Passage[]> = {
 "event:novel-plot-debate-1927":[
  p("1927 年的《改造》刊载了[[author:catalog:research_8|谷崎润一郎]]的[[work:tanizaki:jozetsuroku|《饶舌录》]]和[[author:akutagawa|芥川龙之介]]的[[work:akutagawa:bungeiteki|《文艺的，过于文艺的》]]。按月次读，能看到一场公开讨论怎样在各自还有别的写作题目的情况下，几次回到同一个问题。", "plot-ndl","plot-kodansha"),
  p("谷崎讨论情节的趣味，芥川则从一类情节并不鲜明的小说说起。芥川的第二十九节又回到对谷崎的直接答复，可以先读这一节，再回头对照开篇。", "plot-aozora"),
 ],
 "work:tanizaki:jozetsuroku":[
  p("[[author:catalog:research_8|谷崎润一郎]]的这组文章从二月号起陆续刊出，题名下容纳了不同题目。[[event:novel-plot-debate-1927|情节论争]]是其中一个线索。读[[work:akutagawa:bungeiteki|芥川的回应]]时，可把两人对小说趣味的讨论和各自对写作的偏好对应起来。","plot-ndl","plot-aozora"),
 ],
 "work:akutagawa:bungeiteki":[
  p("[[author:akutagawa|芥川]]从读过的小说说起，讨论情节不鲜明的作品怎样仍然成立。文章开篇提出问题，第二十九节再答[[work:tanizaki:jozetsuroku|《饶舌录》]]。在[[event:novel-plot-debate-1927|1927 年论争]]的刊期里，这两个位置一前一后，相隔了几期。","plot-aozora","plot-ndl"),
 ],
 "author:catalog:research_8":[
  p("谷崎在[[work:tanizaki:jozetsuroku|《饶舌录》]]中与芥川进入[[event:novel-plot-debate-1927|小说情节之争]]；他在[[work:catalog:research_8|《阴翳礼赞》]]另换了一种观察方式，从日常环境里的光与暗写审美。","plot-ndl","tanizaki-ndl"),
  p("读他的译笔还有两条路。[[translation:genji:tanizaki-chuko|《源氏物语》现代日语译本]]把平安物语带给现代读者；[[translation:aozora:61341|《厄舍府的倒塌》日译]]则把谷崎连到爱伦·坡的英语短篇。","genji-tanizaki","aozora:61341"),
 ],
 "author:akutagawa":[
  p("如果先读[[work:akutagawa:bungeiteki|《文艺的，过于文艺的》]]，可以看到芥川在[[event:novel-plot-debate-1927|1927 年论争]]中怎样讲小说。换到他的短篇，[[work:catalog:akutagawa|《鼻》]]把人物对外表的执拗做成讽刺，[[work:aozora-179|《竹林中》]]把证词一份份交给读者，让真相本身变得有待判断。","plot-aozora","aozora:42","aozora:179"),
  p("青空文库还可接着读[[work:catalog:research_17|《罗生门》]]和[[work:catalog:research_4|《地狱变》]]。把这些短篇放回芥川的阅读页，可以反过来检验他对情节的讨论。","aozora:127","aozora:60"),
 ],
 "translation:genji:tanizaki-chuko":[
  p("[[author:catalog:research_8|谷崎润一郎]]把古典[[work:genji|《源氏物语》]]译为现代日语。中公文库第一卷从《桐壶》开始，读到《花散里》；这里记录的是译者的译文，书目的分卷和印行信息可以点开出处查。","genji-tanizaki"),
 ],
 "work:genji":[
  p("从[[author:murasaki|紫式部]]写光源氏的宫廷世界开始，可以回读[[work:everlasting-sorrow|《长恨歌》]]。大都会艺术博物馆图录在《源氏物语》开篇的文学来源中谈到白居易的诗。","genji-exhibition","genji-met"),
  p("从读者这头走，[[translation:genji:tanizaki-chuko|谷崎的现代日语译文]]给了后来读者另一种入口；[[work:kawabata-lecture|川端的诺贝尔讲演]]则记下了他少年时阅读这部作品的经验。","genji-tanizaki","kawabata-heian"),
 ],
 "work:everlasting-sorrow":[
  p("[[author:bai-juyi|白居易]]把唐明皇和杨贵妃的故事写成长篇叙事诗。图录用诗与日本宫廷文学的对照说明它怎样成为[[work:genji|《源氏物语》]]的重要中国文学来源。回到《桐壶》时，可以留意两边如何书写宫廷宠爱的代价。","genji-met"),
 ],
 "author:kawabata":[
  p("诺贝尔奖书目还可以把读者带到[[work:kawabata:mountain-sound|《山音》]]、[[work:kawabata:master-go|《名人》]]或[[work:kawabata:beauty-sadness|《美丽与哀愁》]]。从家常生活、对弈或旧日关系分别进入，可看到川端怎样选择叙述的中心。","japan-kawabata-more"),
  p("战后三岛到镰仓拜访川端。按三岛自己的回忆，川端推荐[[work:mishima:tobacco|《烟草》]]在《人间》发表。沿这次推荐可到[[author:mishima|三岛由纪夫]]的早期创作，回过头读川端则可选[[work:kawabata:雪国|《雪国》]]、[[work:catalog:research_20|《古都》]]和[[work:kawabata:thousand-cranes|《千只鹤》]]。","mishima-kawabata","kawabata-nobel-works"),
  p("川端说，少年时代读过的平安文学里，[[work:genji|《源氏物语》]]对他意义尤其深。[[work:kawabata-lecture|《美丽的日本与我》]]为这段阅读留下了他自己的叙述，也把他重看的古典放回了同一篇讲演。","kawabata-heian","kawabata-lecture"),
 ],
 "work:kawabata-lecture":[
  p("[[author:kawabata|川端康成]]从道元咏四季的和歌讲起，随后谈及[[work:genji|《源氏物语》]]和[[work:pillow-book|《枕草子》]]所代表的平安文学。讲演同时保存了一个现代作家回看古典的顺序。","kawabata-lecture","kawabata-heian"),
  p("二十多年后，[[work:oe-lecture|《暧昧的日本与我》]]重新用这个句式，把题名中的一个词换掉。沿着这处明示的回应可以继续读大江怎样解释这个选择。","oe-lecture"),
 ],
 "work:oe-lecture":[
  p("[[author:oe|大江健三郎]]在题名里回应[[work:kawabata-lecture|《美丽的日本与我》]]。他同时谈到自己与[[author:yeats|叶芝]]的精神亲近。这两处都是讲演者主动指出的关系，读起来分别通向辩论和跨语阅读。","oe-lecture"),
 ],
 "author:yeats":[
  p("叶芝为[[work:song-offerings|《吉檀迦利》英语选译本]]撰写的序言，向英语读者介绍了这组诗。数十年后，叶芝又作为一个被阅读的人进入大江的[[work:oe-lecture|诺贝尔讲演]]。","song-offerings","oe-lecture"),
 ],
 "work:song-offerings":[
  p("[[author:tagore|泰戈尔]]亲自把诗选译为英语，[[author:yeats|叶芝]]作序。两人的署名在同一部书的题名页上各有角色：可以从译诗追到原作者，也可以顺着序言阅读另一位诗人的介绍。","song-offerings"),
 ],
 "translation:aozora:61341":[
  p("[[author:catalog:research_8|谷崎]]用《アッシャア家の覆滅》作为日译题名。青空文库卡片把英文原题和译者一起登记，能据此回到[[work:poe-usher|《厄舍府的倒塌》]]，再找佐佐木直次郎题名不同的日译。","aozora:61341","aozora:882"),
 ],
 "work:poe-usher":[
  p("[[author:poe|爱伦·坡]]让叙述者走进同朋友一家命运相连的古宅。日本读者可以读[[translation:aozora:61341|谷崎译本]]，也可以找[[translation:aozora:882|佐佐木直次郎译本]]。两张青空文库书目卡共同指出英文原题，保留了两个译者不同的日语题名。","aozora:61341","aozora:882"),
 ],
 "author:poe":[
  p("[[author:catalog:world_es-ficciones|博尔赫斯]]从坡的杜宾故事谈侦探小说怎样教读者找线索。更早的俄语读者可以在[[work:dostoevsky:three-tales-poe|《爱伦·坡的三个故事》导言]]里读到陀思妥耶夫斯基对坡擅写细节的观察。","borges-detective","poe-in-russian"),
  p("从[[work:poe-usher|《厄舍府的倒塌》]]走到[[work:poe-rue-morgue|《莫尔格街凶杀案》]]，可以比较两篇故事怎样安排读者逐步知道发生了什么。[[work:poe-gold-bug|《金甲虫》]]则把解读符号明确写进了故事。","aozora:882","aozora:605","aozora:2525"),
  p("坡的小说也走进了其他语言。追索法语译介，可以从诗歌基金会对[[school:symbolism|法国象征主义]]的介绍找到它指出的接受关系。","movement:poe-symbolism"),
 ],
 "school:symbolism":[
  p("沿[[author:poe|爱伦·坡]]到法国象征派的译介关系，可以找见读过他的法国文学传统。另一边，可读被列为象征派代表的[[author:rimbaud|兰波]]和[[author:mallarme|马拉美]]。流派条目把他们放在同一个历史范围内，各作家的具体交往或回应还要沿相应文献核对。","movement:poe-symbolism"),
  p("若想追问这种写法被谁重新读过，可从[[school:surrealism|超现实主义]]的前史看后来的诗人如何辨认自己的文学先驱。","movement:symbolism"),
 ],
 "work:verlaine:poetes-maudits":[
  p("[[author:verlaine|魏尔兰]]编进 1884 年初版的，是[[author:corbiere|科比埃尔]]、[[author:rimbaud|兰波]]和[[author:mallarme|马拉美]]三人的专论。诗人画像旁边配了诗句，使读者可以把诗评里的判断和所选诗篇对照起来。","poetes-bnf"),
  p("三个方向可以各读一段。若想追一场有明确往复文本的争辩，可从马拉美接着读他和普鲁斯特在《白色评论》上的文章。","mallarme-debate"),
 ],
 "author:verlaine":[
  p("先读魏尔兰自己的诗，可以从[[work:verlaine:saturniens|《土星诗篇》]]、[[work:verlaine:fetes-galantes|《华宴》]]或[[work:verlaine:romances|《无词浪漫曲》]]进入。读他怎样写别人，则可以接着翻[[work:rimbaud:illuminations|《彩图集》]]扉页著录的介绍。","verlaine-collected","rimbaud-illuminations"),
  p("翻开魏尔兰的[[work:verlaine:poetes-maudits|《被诅咒的诗人》]]，会看到他如何为当代诗人挑选作品并写评论。换一个方向，[[work:rimbaud:saison-en-enfer|《地狱一季》]]的书目提到兰波送给他的题签本，留下了实际赠阅的记录。","poetes-bnf","rimbaud-season"),
 ],
 "author:corbiere":[
  p("魏尔兰把科比埃尔列进[[work:verlaine:poetes-maudits|《被诅咒的诗人》]]初版。在评论之外，还可以独立读他署名的 1873 年诗集[[work:corbiere:amours-jaunes|《黄色的爱情》]]。","poetes-bnf","corbiere-amours"),
 ],
 "author:rimbaud":[
  p("《地狱一季》之外，还可以读[[work:rimbaud:illuminations|《彩图集》]]。1886 年 La Vogue 版请魏尔兰写介绍，由这个署名又能继续读他自己的诗与批评。","rimbaud-illuminations","rimbaud-season"),
  p("从兰波的[[work:rimbaud:saison-en-enfer|《地狱一季》]]可以读他自己付印的散文诗。[[work:verlaine:poetes-maudits|《被诅咒的诗人》]]又提供了魏尔兰为他写的评论。两扇门分别通往作家自己选择的作品和另一位诗人的阅读。","rimbaud-season","poetes-bnf"),
 ],
 "work:rimbaud:saison-en-enfer":[
  p("[[author:rimbaud|兰波]]在 1873 年安排这组散文诗付印。[[author:verlaine|魏尔兰]]收到其中一册带题签的作者本；从赠阅记录可以接着看魏尔兰如何为别的读者介绍兰波。","rimbaud-season","poetes-bnf"),
 ],
 "author:mallarme":[
  p("魏尔兰在[[work:verlaine:poetes-maudits|《被诅咒的诗人》]]里用专论介绍马拉美。若想听到马拉美自己的说法，去读[[work:mallarme:mystere-dans-les-lettres|《文学中的神秘》]]。它写于[[event:poetic-obscurity-1896|1896 年诗歌晦涩之争]]，能沿着同刊披露的回应继续到普鲁斯特。","poetes-bnf","mallarme-debate","mallarme-bnf"),
 ],
 "event:poetic-obscurity-1896":[
  p("1896 年 7 月，[[author:proust|普鲁斯特]]在《白色评论》发表[[work:proust:contre-obscurite|《反对晦涩》]]。[[author:mallarme|马拉美]]随后也在这份刊物上发表[[work:mallarme:mystere-dans-les-lettres|《文学中的神秘》]]。顺着两篇文章读，可以观察一方要求怎样的可读性，另一方又期待读者如何参与理解。","mallarme-bnf","mallarme-debate"),
 ],
 "work:proust:contre-obscurite":[
  p("[[author:proust|普鲁斯特]]把批评写入《白色评论》，题目直指他所反对的诗歌晦涩。翻到同一刊物的[[work:mallarme:mystere-dans-les-lettres|《文学中的神秘》]]，就能读到公开回应。也可以沿[[event:poetic-obscurity-1896|论争记录]]回看发表顺序。","mallarme-debate","mallarme-bnf"),
 ],
 "work:mallarme:mystere-dans-les-lettres":[
  p("面对[[work:proust:contre-obscurite|《反对晦涩》]]，[[author:mallarme|马拉美]]选择在同一刊物上回信式地发表文章。由这篇回应逆读，[[event:poetic-obscurity-1896|诗歌晦涩之争]]就有了可以逐段核对的文本。","mallarme-debate","mallarme-bnf"),
 ],
 "event:dreyfus-affair":[
  p("沿[[author:zola|左拉]]的[[work:zola:jaccuse|《我控诉！》]]，可以看报纸如何把案件交给公众讨论。沿[[event:dreyfus-petition-1898|复审请愿]]，会读到首批署名的人和联名者提出的要求。","dreyfus-zola","dreyfus-aurore","dreyfus-bnf"),
  p("另一个入口在普鲁斯特的[[work:proust:guermantes|《盖尔芒特家那边》]]。第一部里，身在军官圈的圣卢公开支持德雷福斯，谈话因此出现了停顿和转向。","guermantes-text","dreyfus-fiction"),
 ],
 "event:dreyfus-petition-1898":[
  p("联名请愿要求复审[[event:dreyfus-affair|德雷福斯案]]，并解除对左拉的制裁。法国国家图书馆的材料将[[author:proust|普鲁斯特]]与[[author:anatole-france|阿纳托尔·法朗士]]都列为早期签署者。两人的联系还可从一部书的作者与序言署名重新读起。","dreyfus-bnf","proust-pleasures"),
 ],
 "author:proust":[
  p("普鲁斯特签署了[[event:dreyfus-petition-1898|复审请愿]]。读他的小说，可以接着翻到[[work:proust:guermantes|《盖尔芒特家那边》]]的军官谈话，或把这卷放回[[work:french:recherche|《追忆似水年华》]]的叙事中。","dreyfus-bnf","guermantes-text","dreyfus-fiction","french-current:modern-novel"),
  p("更早的普鲁斯特是[[work:proust:plaisirs-et-jours|《欢乐与时日》]]的作者，也是[[work:proust:contre-obscurite|《反对晦涩》]]的作者。沿着后者的同刊回应，可以从德雷福斯案专题转入马拉美与法国诗歌。","proust-pleasures","mallarme-debate"),
 ],
 "author:anatole-france":[
  p("法朗士和普鲁斯特同为[[event:dreyfus-petition-1898|复审请愿]]的早期签署者。再翻到普鲁斯特的[[work:proust:plaisirs-et-jours|《欢乐与时日》]]书名页，会看到法朗士还有另一种身份：为这部作品写序的人。","dreyfus-bnf","proust-pleasures"),
 ],
 "work:proust:plaisirs-et-jours":[
  p("Gallica 的原版把[[author:proust|普鲁斯特]]署为作者，把[[author:anatole-france|阿纳托尔·法朗士]]列在序言位置。书名页同时列出插图和钢琴曲的参与者，可以用它辨清这部合集如何来到读者面前。","proust-pleasures"),
 ],
 "work:proust:guermantes":[
  p("在《盖尔芒特家那边》第一部的栋西埃尔段落中，圣卢为德雷福斯辩护，同行军官一度避谈[[event:dreyfus-affair|这起案件]]。接着出现的议论，使同一套社会习惯在人物身上有了不同反应。","guermantes-text"),
  p("这卷属于[[work:french:recherche|《追忆似水年华》]]。回到[[author:proust|普鲁斯特]]的条目，可以沿着他的公开签名，再把小说的情境和作者参与的历史事件分开细读。","dreyfus-fiction","dreyfus-bnf"),
 ],
 "work:french:recherche":[
  p("法国文化部用[[author:proust|普鲁斯特]]的叙述视角和结构说明[[school:french-modernism|法国文学现代主义]]的小说革新。可以把这个大题目缩小到第三卷[[work:proust:guermantes|《盖尔芒特家那边》]]，看军官谈话怎样把历史争议变成具体的人际情境。","french-current:modern-novel","dreyfus-fiction","guermantes-text"),
 ],
 "work:zola:jaccuse":[
  p("[[author:zola|左拉]]把信写给法国总统。《曙光报》把质疑[[event:dreyfus-affair|案件]]的信刊在 1898 年 1 月 13 日的头版。可以顺着手稿和报纸的出处看同一篇文字怎样从写作进入公共空间。","dreyfus-zola","dreyfus-aurore"),
 ],
 "author:zola":[
  p("从[[work:zola:jaccuse|《我控诉！》]]看左拉怎样参与[[event:dreyfus-affair|德雷福斯事件]]，会读到一名小说家面向公众的写作。换到[[work:french:assommoir|《小酒店》]]或[[work:french:bonheur|《妇女乐园》]]，可以观察法国文化部举出的自然主义创作实例。","dreyfus-zola","french-current:naturalism"),
 ],
 "work:french:assommoir":[
  p("法国文化部在介绍[[school:french-naturalism|法国自然主义]]时列出[[author:zola|左拉]]的《小酒店》。沿作者可转读他的公开信，沿文学史条目则可以继续看这种小说实践还有哪些例子。","french-current:naturalism"),
 ],
 "author:catalog:research_2":[
  p("美国诗歌基金会写到芭蕉少年时代阅读中国诗歌，并把[[author:li-bai|李白]]列进他所接受的诗歌传统。从这个阅读关系出发，再进入芭蕉实践的[[thought:haiku|发句和俳句]]，可以追到后来的英语诗人如何借鉴这种形式。","movement:basho","movement:haiku"),
 ],
 "thought:haiku":[
  p("[[author:catalog:research_2|芭蕉]]以发句为写作基础。顺着英语诗歌中的形式借鉴，可以读庞德的[[work:metro|《在地铁车站》]]，再看[[school:imagism|意象主义]]怎样以简短、精确的形象组织诗歌。","movement:basho","movement:haiku","movement:imagism"),
 ],
 "work:metro":[
  p("[[author:pound|庞德]]把地铁人群中的一眼与自然物的意象并置。读这个短篇幅的实验，可以沿[[thought:haiku|俳句与发句传统]]回看凝缩的形式，也可转入[[school:imagism|意象主义]]，看这首诗在同一文学实践中的位置。","movement:haiku","movement:imagism"),
 ],
 "school:imagism":[
  p("读[[work:metro|《在地铁车站》]]，可以先从一首具体的作品体会意象主义。顺着[[thought:haiku|俳句与发句传统]]可回看日本短诗的形式借鉴。至于流派如何组织起来，可看[[author:pound|庞德]]的选编工作，再接到[[school:modernism|英语文学现代主义]]的较宽脉络。","movement:imagism","movement:haiku"),
 ],
 "work:gim-manjung:nine-cloud-dream":[
  p("《九云梦》书目把小说署给[[author:gim-manjung|金万重]]。目前可沿三条具名译介路线读：[[translation:located:ltikorea:414250|1961 年双人俄译]]、[[translation:located:ndl:000001271818|洪相圭日译]]和[[translation:located:ltikorea:27390|Fenkl 英译]]。书目对原作语种保留待考，俄译所据底稿的语种则有明载。","located:ltikorea:414250","located:ndl:000001271818","located:ltikorea:27390"),
 ],
 "translation:located:ltikorea:414250":[
  p("[[author:anna-artemeva|阿尔捷米耶娃]]与[[author:gennady-rachkov|拉奇科夫]]共同署名为俄译者。沿这条关系可以返回[[work:gim-manjung:nine-cloud-dream|《九云梦》]]，再从原作转去日译或英译；俄译书目的底稿说明另有具体定位。","located:ltikorea:414250"),
 ],
 "author:lu-xun":[
  p("从[[work:lu-xun-home|《故乡》]]开始，可以把鲁迅的短篇放回[[work:pg:27166|《呐喊》]]或沿具名日译比较读法。选择[[work:lu-xun:狂人日记|《狂人日记》]]与[[work:lu-xun-kong|《孔乙己》]]，则可比较他怎样把人物的话语交给不同的叙述者。","pg:27166","aozora:42939","aozora:42936","aozora:42938"),
 ],
 "work:lu-xun-home":[
  p("沿[[author:lu-xun|鲁迅]]回到[[work:pg:27166|《呐喊》]]，可把《故乡》放在原作集里读。青空文库另外登记了[[translation:aozora:42939|井上红梅日译]]和[[translation:aozora:59433|佐藤春夫日译]]；两个译本题名相近，译者和来源各自有署名。","pg:27166","aozora:42939","aozora:59433"),
 ],
 "work:pg:27166":[
  p("[[author:lu-xun|鲁迅]]在这部短篇集中收进[[work:lu-xun-home|《故乡》]]和[[work:lu-xun-small-incident|《一件小事》]]。可以先按集中的邻近篇目阅读，也可以从单篇转入有具名译者的别语文本。","pg:27166","aozora:43019"),
 ],
 "author:mo-yan":[
  p("莫言回忆八十年代读译作，谈到[[author:faulkner|福克纳]]和[[author:garcia-marquez|马尔克斯]]给他写故乡时带来的启发。自传同一段还记下对[[author:kafka|卡夫卡]]的阅读。可以沿三个名字去读他们各自的作品，也可在莫言自己的叙述中辨认他为每次阅读给出的不同分量。","mo-yan-autobiography"),
 ],
 "author:faulkner":[
  p("诺贝尔奖的作家介绍从《[[work:faulkner:sound-and-fury|喧哗与骚动]]》的几个叙述视角谈康普生家族的衰落。接着可以读《[[work:faulkner:as-i-lay-dying|我弥留之际]]》，或沿[[author:mo-yan|莫言]]的自述逆读他怎样把福克纳的小说放进自己的写作经验。","faulkner-bib","faulkner-bio","mo-yan-autobiography"),
 ],
 "author:garcia-marquez":[
  p("《百年孤独》之外，可以从[[work:marquez:patriarch|《族长的秋天》]]读权力怎样进入漫长的叙述，也可转进[[work:marquez:chronicle|《一桩事先张扬的凶杀案》]]和[[work:marquez:colonel|《没有人给他写信的上校》]]。若要听作家怎么谈小说，可以读他与略萨的[[work:boom:novel-dialogue|《拉丁美洲的小说》]]对谈。","boom-marquez","boom-llosa"),
  p("在联合国教科文组织的访谈里，马尔克斯谈起故乡的家庭记忆，也被问到《[[work:catalog:world_es-soledad|百年孤独]]》和《[[work:garcia-marquez:cholera|霍乱时期的爱情]]》如何取用这些经验。另一个阅读方向是[[author:mo-yan|莫言]]的自述，那里留下了译作怎样进入另一位作家写作的记录。","marquez-unesco","mo-yan-autobiography"),
 ],
 "author:kafka":[
  p("从[[author:mo-yan|莫言]]的译作阅读回忆逆向走，会回到卡夫卡。可以从[[work:catalog:world_de-metamorphosis|《变形记》]]换到[[work:kafka:城堡|《城堡》]]，或者读[[work:aozora-47213|《在法的门前》]]，比较不同篇幅下人物怎样面对难以接近的规则。","mo-yan-autobiography","aozora:49866","aozora:49862","aozora:47213"),
 ],

 "author:mishima":[
  p("如果想沿译本接到另一位日本作家，先读[[work:mishima:sailor|《午后曳航》]]。纳坦回忆三岛曾当面和他谈这次翻译，后来他的工作又转向了大江的《个人的体验》。","japan-nathan","japan-nathan-memoir"),
  p("三岛回忆，[[author:kawabata|川端康成]]曾推荐[[work:mishima:tobacco|《烟草》]]发表。要读三岛如何写自我，可以先选[[work:mishima:confessions|《假面的告白》]]；要读一个故事怎样跨过几代人，再沿[[work:catalog:research_22|《丰饶之海》]]往下走。[[work:catalog:research_6|《金阁寺》]]和[[work:mishima:madame-de-sade|《萨德侯爵夫人》]]则分别给了长篇和剧本的入口。","mishima-kawabata","shin-mishima","mishima-sea"),
 ],
 "work:mishima:tobacco":[
  p("[[author:mishima|三岛由纪夫]]在回忆里把这篇小说的刊登与[[author:kawabata|川端康成]]的推荐联系起来。他得到好消息后去镰仓致谢。这条线可以从短篇通往投稿、编辑与战后文学交往。","mishima-kawabata"),
 ],
 "work:catalog:research_22":[
  p("[[author:mishima|三岛]]把《丰饶之海》写成四部。[[work:mishima:spring-snow|《春雪》]]从清显和聪子的爱情开始，[[work:mishima:runaway-horses|《奔马》]]换到本多遇见的青年饭沼勋；随后是[[work:mishima:temple-of-dawn|《晓寺》]]与[[work:mishima:decay-angel|《天人五衰》]]。分部的入口保留了叙事顺序，可以顺读，也可以回到全书对照。","mishima-sea","snow-spring","runaway-horses","dawn-temple","decay-angel"),
 ],
 "work:mishima:spring-snow":[
  p("清显与聪子的关系在《春雪》中逐渐走向无可挽回。把它放回[[work:catalog:research_22|《丰饶之海》]]，可以留意本多如何从朋友变成往后几部的见证人。沿着本多继续走，下一部是[[work:mishima:runaway-horses|《奔马》]]。","snow-spring","runaway-horses"),
 ],
 "work:mishima:runaway-horses":[
  p("本多在[[work:mishima:spring-snow|《春雪》]]中见过清显走到生命尽头。《奔马》写他遇上饭沼勋，又一次开始辨认相似之处。可以接着读[[work:mishima:temple-of-dawn|《晓寺》]]，也可以回到[[work:catalog:research_22|四部作]]看这两段如何连起来。","runaway-horses","mishima-sea"),
 ],
 "work:mishima:temple-of-dawn":[
  p("从[[work:mishima:runaway-horses|《奔马》]]转入《晓寺》，本多对转生的辨认成为越来越不容易回答的问题。想知道这个追索如何结束，可以接着读[[work:mishima:decay-angel|《天人五衰》]]，或把第三部放回[[work:catalog:research_22|四部作]]里看。","dawn-temple","mishima-sea","decay-angel"),
 ],
 "work:mishima:decay-angel":[
  p("《天人五衰》是[[work:catalog:research_22|《丰饶之海》]]的第四部。可以从上一部[[work:mishima:temple-of-dawn|《晓寺》]]读来，观察本多关心的问题怎样在晚年转变；也可以返回整套书，比较读到开篇和结尾时对本多的不同理解。","decay-angel","mishima-sea"),
 ],
 "author:aozora-332":[
  p("从王尔德写社交语言的[[work:wilde:earnest|《不可儿戏》]]出发，可以换到一部法语独幕悲剧[[work:wilde:salome|《莎乐美》]]，再循署名进入道格拉斯英译。另一个方向是[[work:wilde:dorian-gray|《道林·格雷的画像》]]；[[work:wilde:happy-prince-tales|《快乐王子及其他故事》]]则从童话重开一条路。","wilde-comedy","located:pg:42704","wilde-fiction","wilde-tales"),
 ],
 "work:wilde:salome":[
  p("[[author:aozora-332|王尔德]]用法语写这部独幕剧。[[translation:located:pg:42704|道格拉斯英译]]一侧可查到译者署名和罗斯所写的导言，翻回原作读时可以比较希律宫廷里的反复、命令和对白怎样换成英语。","located:pg:42704"),
 ],
 "work:wilde:happy-prince-tales":[
  p("[[author:aozora-332|王尔德]]的这部童话集以[[work:aozora-2232|《快乐王子》]]开篇。可以进入单篇看雕像怎样借燕子的眼睛重新认识城市，也可以回到童话集目录，比较同一本书中几个不同的讲述起点。","wilde-tales"),
 ],
 "work:rimbaud:illuminations":[
  p("1886 年 La Vogue 版把[[author:rimbaud|兰波]]的作品与[[author:verlaine|魏尔兰]]写的介绍一起刊行。可从诗篇读进兰波自己的写作，也可转到魏尔兰，看同一位读者怎样用序文与其他诗评影响作品的传播。","rimbaud-illuminations"),
 ],
 "author:catalog:world_es-ficciones":[
  p("博尔赫斯在[[work:catalog:world_es-ficciones|《虚构集》]]里把多篇短篇编为两部，还可以沿作者转入另一部短篇集[[work:borges:aleph|《阿莱夫》]]。另一个方向来自他的侦探故事讲座：他从[[author:poe|爱伦·坡]]和[[work:poe-rue-morgue|《莫尔格街凶杀案》]]谈起，想象尚未学会寻找线索的第一代读者。","borges-toc","borges-autobiography","borges-detective"),
 ],
 "work:catalog:world_es-ficciones":[
  p("[[author:catalog:world_es-ficciones|博尔赫斯]]把《虚构集》编成两部。先读第一部的[[work:borges:forking-paths|《小径分岔的花园》]]或[[work:borges:babel|《巴别图书馆》]]，再读第二部的[[work:borges:death-compass|《死亡与罗盘》]]或[[work:borges:funes|《博闻强记的富内斯》]]，会遇到不同的问题：路径如何分岔、线索怎样显得可信，以及记住一切会是什么样。","borges-toc","borges-autobiography"),
 ],
 "work:poe-rue-morgue":[
  p("[[author:poe|爱伦·坡]]在给编辑的信里说[[work:poe-marie-roget|《玛丽·罗热疑案》]]是续篇，侦探杜宾再次登场。[[author:catalog:world_es-ficciones|博尔赫斯]]在讲座中回读第一桩案件，关心初次遇见这种故事的读者怎样理解它。若想换一种语言来读，还能并看[[translation:aozora:2076|森鸥外的日译]]与[[translation:aozora:605|佐佐木直次郎的日译]]。","dupin-letter","borges-detective","aozora:2076","aozora:605"),
 ],
 "work:poe-marie-roget":[
  p("[[author:poe|坡]]把纽约的一桩当时引人注目的案件转成巴黎故事，让杜宾像在[[work:poe-rue-morgue|《莫尔格街凶杀案》]]中一样登场。沿着侦探系列到[[work:poe-purloined-letter|《失窃的信》]]，读者又会看到证据和查找方式发生变化。","dupin-letter","dupin-trilogy"),
 ],
 "work:poe-black-cat":[
  p("[[author:poe|爱伦·坡]]的这篇故事可以接到两种译介。[[translation:aozora:530|佐佐木直次郎的日译]]保留了具名书目；[[work:dostoevsky:three-tales-poe|陀思妥耶夫斯基的导言]]则把它带进俄语《时代》杂志的阅读语境。","aozora:530","poe-intro-study"),
 ],
 "work:dostoevsky:three-tales-poe":[
  p("[[author:catalog:world_ru-crime|陀思妥耶夫斯基]]在这份译刊导言里讨论[[author:poe|坡]]怎样用具体细节写出可信的离奇故事。俄语期刊所刊的三部作品里有[[work:poe-black-cat|《黑猫》]]。可以从这里进入那则故事，也可循导言作者去读俄语小说。","poe-in-russian","poe-intro-study"),
 ],
 "author:catalog:world_ru-crime":[
  p("沿陀思妥耶夫斯基的[[work:dostoevsky:three-tales-poe|译刊导言]]可以到美国短篇。留在他的小说中，也可以由[[work:catalog:world_ru-crime|《罪与罚》]]转读[[work:dostoevsky:notes-underground|《地下室手记》]]和[[work:dostoevsky:brothers-karamazov|《卡拉马佐夫兄弟》]]，再比较这些作品的加内特英译。","poe-in-russian","located:pg:2554","located:pg:600","located:pg:28054"),
 ],
 "work:catalog:world_ru-crime":[
  p("先从[[author:catalog:world_ru-crime|陀思妥耶夫斯基]]的原作进入逼仄的彼得堡，再从[[translation:located:pg:2554|加内特英译]]看英语读者怎样读到这部小说。译者扉页与序言提供了进入另一条俄语译介路线的依据。","located:pg:2554"),
 ],
 "translation:located:pg:2554":[
  p("扉页把小说作者和[[author:constance-garnett|译者加内特]]分开列出，也保留了译者的序言。循着这一署名，可以从英译回到[[work:catalog:world_ru-crime|《罪与罚》]]，或去找加内特另外译过的短篇。","located:pg:2554"),
 ],
 "author:constance-garnett":[
  p("加内特译过不同作者、篇幅也不同的作品。可由[[translation:located:pg:2554|《罪与罚》英译]]换到[[translation:located:pg:600|《地下室手记》英译]]，再到契诃夫[[translation:located:pg:13415|《带小狗的女人》英译]]。这些书目都保留了具名署名，作品各自归在原作者名下。","located:pg:2554","located:pg:600","located:pg:13415"),
 ],
 "author:nobel:615":[
  p("[[work:mistral:desolacion|《荒凉》]]是米斯特拉尔出版的第一部诗集；[[work:mistral:tala|《砍伐》]]编成十三组，可以从悼母、自然物和摇篮曲择一组进入。从她的阅读交往还可走到年轻的[[author:nobel:645|聂鲁达]]。","mistral-desolacion","mistral-tala","neruda-poetry"),
 ],
 "work:neruda:canto-general":[
  p("智利国家图书馆把《诗歌总集》的形成追到[[author:nobel:645|聂鲁达]]在美洲各地的所见。可以从集中的具名长诗[[work:neruda:macchu-picchu|《马丘比丘之巅》]]开始，读旅途中的一个地点怎样被写进一部面向大陆历史的组诗。","neruda-canto"),
 ],
 "work:kawabata:雪国":[
  p("可以从[[author:kawabata|川端康成]]写的原作读岛村与驹子的相逢，也可以沿署名打开[[translation:located:prh:9780679761044|赛登施蒂克英译]]。译者还译过《千只鹤》，两部作品可从具名书目继续互查。","kawabata-nobel-works","located:prh:9780679761044","located:nobel:kawabata-thousand-cranes"),
 ],
 "author:nobel:645":[
  p("从[[work:neruda:twenty-poems|《二十首情诗和一首绝望的歌》]]进入聂鲁达，可以继续对照旅居时写下的[[work:neruda:residence|《大地上的居所》]]，或改读面向大陆历史的[[work:neruda:canto-general|《诗歌总集》]]。青年聂鲁达在特木科认识了[[author:nobel:615|米斯特拉尔]]，她借书与鼓励所留下的经历可在传记中查到。也可沿他和[[author:lorca|洛尔迦]]的文学交往读到同一时期的[[work:neruda:espana-corazon|《西班牙在心中》]]。","neruda-poetry","neruda-lorca"),
 ],
 "author:soseki":[
  p("先从[[work:aozora-794|《三四郎》]]读一个青年怎样在东京入学、交友，然后到[[work:aozora-1746|《从此以后》]]和[[work:aozora-785|《门》]]，观察漱石如何把视线移向成年人的选择和责任。新潮社把三部小说列成一组，读者可以沿既有次序往下读。","soseki-trilogy","aozora:794","aozora:1746","aozora:785"),
 ],
 "work:aozora-1746":[
  p("在[[author:soseki|夏目漱石]]的前期三部作里，《从此以后》排在[[work:aozora-794|《三四郎》]]之后，下一部是[[work:aozora-785|《门》]]。先按这个次序读，就可以把三部各自的主人公与他们面对的社会选择逐一对照。","soseki-trilogy","aozora:1746"),
 ],

 "author:cortazar":[
  p("科塔萨尔的小说可以从[[work:cortazar:hopscotch|《跳房子》]]的阅读次序开始，再用[[work:cortazar:62|《62：组装模型》]]和[[work:cortazar:around-the-day|《八十个世界环游一天》]]对照他怎样安排片段。另一条路从[[work:cortazar:bestiary|《动物寓言集》]]走向他译读的[[author:poe|爱伦·坡]]。","boom-cortazar"),
 ],
 "author:carlos-fuentes":[
  p("从[[work:fuentes:air-clear|《最明净的地区》]]观察城市，到[[work:fuentes:artemio-cruz|《阿尔特米奥·克罗斯之死》]]重读个人记忆与墨西哥历史。若想换一个更短的范围，[[work:fuentes:aura|《奥拉》]]的屋子和第二人称叙述都值得细读，也能通过肯普的英译进入另一条作品线。","boom-fuentes","boom-aura","boom-aura-kemp"),
 ],
 "author:nobel:854":[
  p("略萨的早期作品可从[[work:llosa:city-dogs|《城市与狗》]]、[[work:llosa:green-house|《绿房子》]]和[[work:llosa:cathedral|《酒吧长谈》]]读起。小说之外，[[work:boom:novel-dialogue|《拉丁美洲的小说》]]保留了他与加西亚·马尔克斯的对话，[[work:llosa:temptation|《不可能的诱惑》]]则显示他怎样读雨果。","boom-llosa"),
 ],
 "author:nobel:641":[
  p("这三部作品在阿斯图里亚斯作品集目录里各有独立题名。可先从[[work:asturias:legends|《危地马拉传说》]]进入，再换到[[work:asturias:president|《总统先生》]]或[[work:asturias:maize|《玉米人》]]，在不同作品中留意讲述者、口头传统和政治秩序的作用。","boom-asturias"),
 ],
 "work:catalog:world_es-soledad":[
  p("从[[author:garcia-marquez|加西亚·马尔克斯]]的原作换到[[translation:boom:solitude|拉巴萨英译]]，能顺着译者追到他译过的《跳房子》和《族长的秋天》。作家自己在访谈里则把拉丁美洲乡村的讲故事经验放回更长的家庭记忆。","boom-marquez","boom-rabassa"),
 ],
 "work:boom:novel-dialogue":[
  p("可以从[[author:garcia-marquez|加西亚·马尔克斯]]读到[[author:nobel:854|巴尔加斯·略萨]]，或倒着走。1968 年的书目把这部对谈共同署给两位作家，正文中这条路对应当时的一次公开讨论。","boom-llosa"),
 ],
 "work:fuentes:aura":[
  p("[[author:carlos-fuentes|富恩特斯]]把情节集中在一间幽暗的屋子里，让读者从受雇整理文稿的人所见开始猜测。沿[[translation:boom:aura|肯普的英译]]还可以换到他译过的《城市与狗》，比较两部作品怎样让读者在开头重新认识一个空间。","boom-aura","boom-aura-kemp","boom-llosa"),
 ],
 "translation:boom:aura":[
  p("馆藏双语文本明列[[author:lysander-kemp|肯普]]为英译者。可以回到[[work:fuentes:aura|《奥拉》]]对照原文，也可以沿译者前往略萨作品。","boom-aura-kemp","boom-llosa"),
 ],
 "author:lysander-kemp":[
  p("肯普在两条可追溯的英译署名里出现：一条是富恩特斯的[[translation:boom:aura|《奥拉》英译]]，另一条是略萨的[[translation:boom:time-hero|《城市与狗》英译]]。可以经任一译本回到各自的原作。","boom-aura-kemp","boom-llosa"),
 ],
 "translation:boom:time-hero":[
  p("[[author:lysander-kemp|肯普]]的名字与 The Time of the Hero 并列在诺贝尔奖书目里。回到[[work:llosa:city-dogs|《城市与狗》]]时，可以留意英语题名如何改写了入场时的期待。","boom-llosa"),
 ],
 "work:llosa:city-dogs":[
  p("[[author:nobel:854|略萨]]把在军校里的经验写成这部小说。读到版本页时，可以打开[[translation:boom:time-hero|肯普的英译]]，从它的题名和署名继续寻找肯普的其他译作。","boom-llosa"),
 ],
 "author:gregory-rabassa":[
  p("拉巴萨的几项署名可把三位作家实际连起来：科塔萨尔的[[translation:boom:hopscotch|《跳房子》英译]]、加西亚·马尔克斯的[[translation:boom:solitude|《百年孤独》英译]]和略萨的[[translation:boom:cathedral|《酒吧长谈》英译]]。各译本提供一条回到西班牙语原作的路。","boom-rabassa","boom-llosa"),
 ],
 "translation:boom:solitude":[
  p("可以回到[[work:catalog:world_es-soledad|《百年孤独》]]，也可沿明示署名去读[[author:gregory-rabassa|拉巴萨]]译过的另外两位作家。美国翻译协会的纪念资料一一列出了书名。","boom-rabassa"),
 ],
 "translation:boom:hopscotch":[
  p("由[[author:gregory-rabassa|拉巴萨]]的署名回到[[work:cortazar:hopscotch|《跳房子》]]，可以把英文书名 Hopscotch 和西语原题对照起来。沿译者反方向走，又能接到《百年孤独》的英译。","boom-rabassa"),
 ],
 "work:cortazar:hopscotch":[
  p("[[author:cortazar|科塔萨尔]]把书本身的章节顺序交给读者的一部分选择。也可以先打开[[translation:boom:hopscotch|拉巴萨的英译]]，经译者换到另一部拉美小说。","boom-cortazar","boom-rabassa"),
 ],
 "work:llosa:temptation":[
  p("[[author:nobel:854|略萨]]另写过一部专论[[work:catalog:world_fr-miserables|《悲惨世界》]]的书，副题并列雨果和小说。从这里可以由拉美作家的创作书目换到法国小说，再问他为何选择这部作品来谈小说能做到什么。","boom-llosa"),
 ],
 "author:oe":[
  p("从[[work:oe-lecture|诺奖讲演]]换入小说，可以沿[[work:oe:personal-matter|《个人的体验》]]读家庭面对的选择，沿[[work:oe:prize-stock|《饲育》]]读村落经验，或进入[[work:oe:silent-cry|《万延元年的足球队》]]。原作随后各有自己的英语译介路径。","oe-lecture","japan-oe-bib","japan-oe-study","japan-nathan-memoir"),
 ],
 "work:oe:personal-matter":[
  p("[[author:oe|大江健三郎]]写下这部小说后，[[translation:japan:personal-matter|纳坦的英译]]把作品带给英语读者。纳坦后来回看译介过程，把它和自己先前翻译的三岛作品放在同一段经历中。","japan-nathan","japan-nathan-memoir"),
 ],
 "translation:japan:personal-matter":[
  p("英译书目列出[[author:john-nathan|约翰·纳坦]]的署名。可以返回[[work:oe:personal-matter|《个人的体验》]]，也可以跟随同一位译者去读《午后曳航》或《明暗》。","japan-nathan","japan-nathan-memoir"),
 ],
 "author:john-nathan":[
  p("纳坦回忆自己的翻译计划怎样从三岛转向大江。可以在[[translation:japan:sailor|《午后曳航》英译]]和[[translation:japan:personal-matter|《个人的体验》英译]]之间往返，也可以进入他后来译的[[translation:japan:light-dark|《明暗》英译]]。","japan-nathan","japan-nathan-memoir"),
 ],
 "translation:japan:sailor":[
  p("可从[[author:john-nathan|纳坦]]的署名回到[[work:mishima:sailor|《午后曳航》]]。译者记得他如何就试译一章接受邀约，也解释了后来为什么改变选书方向。","japan-nathan","japan-nathan-memoir"),
 ],
 "work:mishima:sailor":[
  p("《午后曳航》在[[author:mishima|三岛]]的创作里可以单独读。若想走向另一位作家，先打开[[translation:japan:sailor|纳坦的英译]]，再沿译者谈论的另一部日语小说进入大江。","japan-nathan","japan-nathan-memoir"),
 ],
};
