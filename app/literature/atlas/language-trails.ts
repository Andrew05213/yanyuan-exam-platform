// Each pair points to an existing graph entity and describes why it belongs in
// this reading sequence. Sequence and comparison edges are editorial guides.
type Stop = readonly [entity:string, context:string];
type Trail = {language:string; label:string; stops:readonly Stop[]};

export const languageTrails: readonly Trail[] = [
 {language:"zh",label:"中文",stops:[
  ["work:catalog:world_zh-shijing","先秦诗歌总集 · 风、雅、颂"],
  ["work:catalog:world_zh-shiji","汉代纪传体 · 史传叙事"],
  ["work:everlasting-sorrow","唐代叙事诗 · 宫廷故事"],
  ["work:catalog:world_zh-honglou","清代长篇小说 · 家族与社会"],
  ["work:catalog:world_zh-bai","现代乡土小说 · 地方叙事"],
  ["author:mo-yan","当代小说 · 译介与故乡书写"],
 ]},
 {language:"ja",label:"日语",stops:[
  ["work:catalog:manyoshu","上代和歌"],
  ["work:genji","平安物语"],
  ["work:pillow-book","平安随笔"],
  ["work:catalog:heike","中世军记"],
  ["work:catalog:research_2","江户俳谐纪行"],
  ["work:soseki:心","近代小说中的个人与社会"],
  ["school:japan-naturalism","近代自然主义"],
  ["school:shirakaba","白桦派"],
  ["school:shinshicho","新思潮派"],
  ["work:kawabata:雪国","昭和时期小说"],
  ["work:oe-lecture","战后文学的自我反思"],
 ]},
 {language:"en",label:"英语",stops:[
  ["work:catalog:world_en-hamlet","文艺复兴戏剧"],
  ["work:austen:傲慢与偏见","十九世纪初的社会与婚姻小说"],
  ["school:imagism","二十世纪初意象主义"],
  ["school:modernism","英语文学现代主义"],
  ["work:catalog:world_en-gatsby","美国爵士时代小说"],
  ["work:catalog:world_en-room","现代随笔与女性写作"],
 ]},
 {language:"de",label:"德语",stops:[
  ["work:goethe:少年维特的烦恼","十八世纪末 · 狂飙突进"],
  ["work:catalog:world_de-faust","歌德的诗剧与古典传统"],
  ["work:catalog:world_de-buddenbrooks","世纪之交 · 家族衰落"],
  ["work:catalog:world_de-metamorphosis","二十世纪 · 现代小说与异化"],
 ]},
 {language:"fr",label:"法语",stops:[
  ["work:catalog:world_fr-tartuffe","十七世纪古典主义戏剧"],
  ["school:romanticism","十九世纪浪漫主义"],
  ["work:catalog:world_fr-miserables","社会小说与浪漫主义时期"],
  ["work:catalog:world_fr-madame","现实主义小说"],
  ["school:symbolism","世纪末象征主义诗歌"],
  ["school:dada","二十世纪先锋实践"],
  ["school:surrealism","超现实主义诗歌与宣言"],
  ["work:catalog:world_fr-etranger","二十世纪 · 荒诞处境与叙事"],
 ]},
 {language:"es",label:"西班牙语",stops:[
  ["work:cervantes:堂吉诃德","西班牙黄金时代 · 骑士传奇改写"],
  ["work:catalog:world_es-lorca","二十世纪西班牙戏剧"],
  ["work:catalog:world_es-ficciones","阿根廷短篇小说与虚构形式"],
  ["work:catalog:world_es-soledad","拉美文学繁荣期 · 家族史与魔幻现实主义"],
 ]},
 {language:"ru",label:"俄语",stops:[
  ["work:catalog:world_ru-onegin","普希金 · 诗体小说"],
  ["work:catalog:world_ru-crime","十九世纪小说 · 心理与伦理"],
  ["work:tolstoy:战争与和平","十九世纪小说 · 历史与个人"],
  ["work:catalog:world_ru-cherry","世纪之交的戏剧 · 家园与变迁"],
 ]},
 {language:"ar",label:"阿拉伯语",stops:[
  ["work:catalog:world_ar-nights","口传叙事、手稿与多语译本"],
  ["work:cairo-trilogy","二十世纪埃及 · 城市与家族小说"],
 ]},
 {language:"ko",label:"朝鲜语／韩语",stops:[
  ["thought:pansori","朝鲜半岛的口头叙事与演唱"],
  ["work:catalog:world_ko-chunhyang","春香故事的演唱和书面版本"],
  ["work:han-vegetarian","当代韩国小说及英语译介"],
 ]},
 {language:"hi",label:"印地语",stops:[
  ["author:catalog:world_hi-godan","普列姆昌德的印地语与乌尔都语写作"],
  ["work:catalog:world_hi-godan","现代乡村小说 · 土地与债务"],
 ]},
 {language:"he",label:"希伯来语",stops:[
  ["author:catalog:world_he-agnon","阿格农 · 现代希伯来语叙事"],
  ["work:catalog:world_he-agnon","《婚礼华盖》与传统讲述"],
 ]},
 {language:"sa-pi",label:"梵语与巴利语",stops:[
  ["work:catalog:world_sa-shakuntala","梵语古典戏剧与手稿流传"],
  ["work:pali-dhammapada","巴利语偈颂与佛教经典编纂"],
 ]},
 {language:"ur",label:"乌尔都语",stops:[
  ["work:catalog:world_ur-ghalib","十九世纪抒情诗与诗集传统"],
  ["work:soz-e-watan","二十世纪初乌尔都语短篇"],
  ["author:catalog:world_hi-godan","经普列姆昌德进入两种语言的现代小说"],
 ]},
];

// Theme hubs let readers cross language boundaries without inferring influence.
export const readingThemes = [
 ["oral-written","口传、书写与版本",["work:catalog:world_ar-nights","work:catalog:world_ko-chunhyang","work:catalog:heike"]],
 ["home","家庭、家园与社会变化",["work:catalog:world_zh-honglou","work:toson-ie","work:catalog:world_de-buddenbrooks","work:cairo-trilogy","work:catalog:world_ru-cherry","work:catalog:world_es-soledad"]],
 ["stage","戏剧中的家庭与社会规范",["work:catalog:world_en-hamlet","work:catalog:world_fr-tartuffe","work:catalog:world_es-lorca","work:catalog:world_sa-shakuntala"]],
 ["verse","诗歌形式与意象",["work:catalog:world_zh-shijing","work:catalog:manyoshu","school:imagism","work:catalog:world_ru-onegin","work:catalog:world_ur-ghalib"]],
 ["village","乡村、土地与社会处境",["work:catalog:world_hi-godan","work:toson-ie","work:catalog:world_zh-bai"]],
 ["fiction-form","小说形式与叙述方式",["work:catalog:world_es-ficciones","work:catalog:world_de-metamorphosis","work:catalog:world_fr-etranger","work:soseki:心"]],
] as const;

export const additionalTrailSources = [
 ["cairo","Naguib Mahfouz – The Son of Two Civilizations","Nobel Prize Outreach","https://www.nobelprize.org/prizes/literature/1988/mahfouz/article/","讨论 Cairo Trilogy 的段落"],
 ["pansori","Pansori epic chant","UNESCO","https://ich.unesco.org/en/RL/pansori-epic-chant-00070","非物质文化遗产项目说明"],
 ["chunhyang","판소리","韩国学中央研究院","https://encykorea.aks.ac.kr/Article/E0059667","曲目中关于春香歌的条目"],
 ["pali","Dhammapada · 巴利文本","SuttaCentral","https://suttacentral.net/dhp","小部目录及各品"],
 ["soz","Soz-e-Watan","Rekhta Foundation","https://www.rekhta.org/ebooks/detail/soz-e-watan-premchand-ebooks-1","版本题名、署名及正文"],
 ["premchand","प्रेमचन्द","印度国家数字图书馆","https://www.ndl.iitkgp.ac.in/ch_document/ignca_cdiln/ignca_coilnet/2_7","作者介绍及《戈丹》条目"],
 ["nights","The annotated Arabian nights","British Library","https://eld.bl.uk/catalog/020308443","英语版本目录"],
 ["han","Han Kang · Biobibliography","Nobel Prize Outreach","https://www.nobelprize.org/uploads/2024/10/bio-bibliography-literatureprize2024.pdf","韩语作品和英语译本目录"],
] as const;
