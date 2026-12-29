import type { Relation, Source, Entity } from "./network.ts";

export const sinoJapaneseDefinitions: Record<string, string> = {
  用典: "作品借用可定位的典故、情节或以具名旧作为喻，未必直接据某一底本。",
  书中阅读: "叙述中有人读、学具名作品，限于书中叙述，不能据此推断作者阅读史。",
  书中评论: "作品内人物或叙述者评价其他作品，观点只归于说话者。",
  列为参考: "原作的参考书目明确列出此书，未据此推断具体文字的来源。",
};

// Canonical IDs already in the atlas are used directly in the passages below.
const referenceWorks = [
  ["yinjiu-v", "饮酒二十首·其五", "陶渊明 · 飲酒二十首其五"],
  ["zhuliguan", "竹里馆", "王维 · 竹里館"],
  ["lienv-zhuan", "列女传", "列女傳"],
  ["lunyu", "论语", "論語"],
  ["hanshu", "汉书", "漢書"],
  ["zuozhuan", "左传", "春秋左氏传 · 左傳"],
  ["chunqiu", "春秋", "春秋经"],
  ["guoyu", "国语", "國語"],
  ["kongzi-jiayu", "孔子家语", "孔子家語"],
  ["liezi", "列子", "列子 · 冲虚真经"],
  ["hanfeizi", "韩非子", "韓非子"],
  ["mengzi", "孟子", "孟子七篇"],
  ["pipa", "琵琶行", "白居易 · 琵琶引"],
  ["zhuangzi", "庄子", "莊子 · 南华经"],
  ["jiangbianliu", "赋得江边柳", "鱼玄机 · 賦得江邊柳"],
  ["chongzhen", "游崇真观南楼睹新及第题名处", "鱼玄机 · 遊崇真觀南樓，覩新及第題名處"],
  ["zenglin", "赠邻女", "鱼玄机 · 贈鄰女"],
  ["feiqing", "寄飞卿", "鱼玄机 · 寄飛卿"],
  ["ganhuai", "感怀寄人", "鱼玄机 · 感懷寄人"],
  ["quantangshi", "全唐诗", "全唐詩"],
  ["sanshui", "三水小牍", "三水小牘"],
  ["taiping", "太平广记", "太平廣記"],
  ["tangshi-jishi", "唐诗纪事", "唐詩紀事"],
] as const;

export const sinoJapaneseEntities: Entity[] = referenceWorks.map(([key, name, alias]) => ({
  id: "work:sj-" + key, name, alias, kind: "作品", country: "中国",
  language: "zh", originalLanguage: "zh",
}));

type EvidenceType = "引用" | "改编" | "用典" | "书中阅读" | "书中评论" | "列为参考";
type Passage = readonly [
  to: string, type: EvidenceType, section: string, search: string,
  evidence: string, referenceUrl?: string,
];
type Text = {
  from: string;
  card: number;
  colophon: string;
  title: string;
  author: string;
  url: string;
  passages: Passage[];
};

// Every search term is transcribed from the linked Aozora body without furigana.
// A second link, where present, identifies a comparison text or scholarly discussion.
const texts: Text[] = [
  {
    from: "work:kusamakura", card: 776, title: "草枕", author: "夏目漱石",
    colophon: "2011年5月21日修正",
    url: "https://www.aozora.gr.jp/cards/000148/files/776_14941.html",
    passages: [
      ["work:sj-yinjiu-v", "引用", "一 · 论东洋诗歌", "採菊東籬下",
        "叙述者引陶渊明《饮酒》其五的采菊、见山二句，借景讨论如何暂忘尘俗。",
        "https://zh.wikisource.org/wiki/飲酒_(陶淵明)"],
      ["work:sj-zhuliguan", "引用", "一 · 论东洋诗歌", "独坐幽篁裏",
        "上接陶诗，随即引王维《竹里馆》全诗，以二十字另造天地为例。",
        "https://zh.wikisource.org/wiki/竹里館_(王維)"],
      ["work:everlasting-sorrow", "引用", "七 · 温泉入浴", "温泉水滑洗凝脂",
        "画家点名白乐天，写每逢入浴便想到《长恨歌》华清池一段。",
        "https://zh.wikisource.org/wiki/長恨歌"],
    ],
  },
  {
    from: "work:aozora-56041", card: 56041, title: "たけくらべ", author: "樋口一葉",
    colophon: "2014年10月13日作成",
    url: "https://www.aozora.gr.jp/cards/000064/files/56041_54765.html",
    passages: [
      ["work:everlasting-sorrow", "用典", "八 · 谈女儿受宠", "長恨歌を引出すまでもなく",
        "叙述者点出《长恨歌》和杨家女儿的受宠，转入当地重视女孩的缘故。",
        "https://zh.wikisource.org/wiki/長恨歌"],
      ["work:sj-lienv-zhuan", "用典", "一 · 九月节庆模仿表演", "孟子の母やおどろかん",
        "借孟母会吃惊来笑说孩子模仿之快。典故可对读《母仪传·邹孟轲母》的环境与模仿故事，所据版本不详。",
        "https://zh.wikisource.org/wiki/列女傳/卷1"],
    ],
  },
  {
    from: "work:aozora-761", card: 761, title: "虞美人草", author: "夏目漱石",
    colophon: "2004年1月10日修正",
    url: "https://www.aozora.gr.jp/cards/000148/files/761_14485.html",
    passages: [
      ["work:tao-te-ching", "引用", "五 · 甲野默望船底", "言うものは知らず",
        "叙述者将“言者不知”译述为日语并归于老子，对应通行本第五十六章。",
        "https://zh.wikisource.org/wiki/道德經_(王弼本)"],
    ],
  },
  {
    from: "work:aozora-775", card: 775, title: "行人", author: "夏目漱石",
    colophon: "2004年2月26日修正",
    url: "https://www.aozora.gr.jp/cards/000148/files/775_14942.html",
    passages: [
      ["work:pg:23863", "用典", "兄 · 三 · 大阪见闻", "水滸伝のような趣",
        "谈话中用《水浒传》比拟兄长回忆的场景，没有点出特定回目。"],
    ],
  },
  {
    from: "work:aozora-1746", card: 1746, title: "それから", author: "夏目漱石",
    colophon: "2013年3月13日修正",
    url: "https://www.aozora.gr.jp/cards/000148/files/1746_18325.html",
    passages: [
      ["work:sj-lunyu", "用典", "三の四 · 父子论诚实", "御父さんは論語だの",
        "代助把父亲奉行的《论语》等教训比作吞下的金条，讽刺照搬道理。"],
    ],
  },
  {
    from: "work:aozora-785", card: 785, title: "門", author: "夏目漱石",
    colophon: "2015年3月7日修正",
    url: "https://www.aozora.gr.jp/cards/000148/files/785_14971.html",
    passages: [
      ["work:sj-lunyu", "书中阅读", "五末 · 宗助就寝前", "今夜は久し振に論語を読んだ",
        "宗助对御米说今晚久违地读了《论语》，未交代篇章。"],
    ],
  },
  {
    from: "work:aozora-38", card: 38, title: "戯作三昧", author: "芥川竜之介",
    colophon: "2004年1月11日修正",
    url: "https://www.aozora.gr.jp/cards/000879/files/38_14487.html",
    passages: [
      ["work:pg:23863", "书中阅读", "十 · 马琴回书房", "水滸伝を開いて見た",
        "小说中的马琴翻到林冲在山神庙遥望草料场起火一段。此处只记小说中的阅读。"],
    ],
  },
  {
    from: "work:aozora-3663", card: 3663, title: "薄紅梅", author: "泉鏡花",
    colophon: "2008年10月24日作成",
    url: "https://www.aozora.gr.jp/cards/000050/files/3663_33334.html",
    passages: [
      ["work:pg:23863", "书中阅读", "二十九 · 问一雪所学", "一雪の習ってるのは水滸伝",
        "对话澄清一雪所学是白文《水浒传》，未指明刻本。"],
      ["work:catalog:world_zh-honglou", "书中评论", "二十九 · 猜一雪所学", "清代第一の艶書",
        "人物以“清代第一”评《红楼梦》。随后澄清所学另有其书，不能据此说一雪读了《红楼梦》。"],
    ],
  },
  {
    from: "work:aozora-1737", card: 1737, title: "李陵", author: "中島敦",
    colophon: "2011年2月27日修正",
    url: "https://www.aozora.gr.jp/cards/000119/files/1737_14534.html",
    passages: [
      ["work:sj-hanshu", "引用", "三 · 苏武受伤后的施救", "漢書には誌されている",
        "叙述者明引《汉书》苏武传记中凿地置火救苏武的记载，对应卷五十四。",
        "https://zh.wikisource.org/wiki/漢書/卷054"],
      ["work:sj-zuozhuan", "书中评论", "二 · 司马迁构想史书", "左伝の叙事の巧妙さ",
        "小说中的司马迁赞赏《左传》的叙事技巧，同时追问史书能否交代事件中个人的身世。"],
      ["work:sj-chunqiu", "书中评论", "二 · 司马迁构想史书", "規準を示すものとしては春秋を推した",
        "小说写司马迁肯定《春秋》的道义标准，同时认为它在传达事实方面有所不足。"],
      ["work:sj-guoyu", "书中评论", "二 · 司马迁构想史书", "左伝や国語になると",
        "人物把《国语》与《左传》并论，承认记事之长，又感到缺少对个人的追索。"],
      ["work:sj-lunyu", "引用", "二 · 司马迁谈述与作", "内容を異にした述而不作",
        "以孔子的“述而不作”反观司马迁对史家职责的理解，对应《论语·述而》首章。",
        "https://zh.wikisource.org/wiki/論語/述而第七"],
    ],
  },
  {
    from: "work:aozora-1738", card: 1738, title: "弟子", author: "中島敦",
    colophon: "2004年9月25日作成",
    url: "https://www.aozora.gr.jp/cards/000119/files/1738_16623.html",
    passages: [
      ["work:sj-kongzi-jiayu", "用典", "一 · 子路初见孔子", "南山の竹は揉めずして",
        "子路以南山之竹能穿犀革反问何必学，孔子答以羽、镞。对读《孔子家语》卷五同一问答。",
        "https://zh.wikisource.org/wiki/孔子家語/卷五"],
      ["work:sj-lunyu", "引用", "八 · 子路问死", "いまだ生を知らず",
        "孔子的答语对应《论语·先进》季路问鬼神一章的“未知生，焉知死”。",
        "https://zh.wikisource.org/wiki/論語/先進第十一"],
      ["work:pg:23945", "用典", "十 · 叶公所好", "葉公の家に降り",
        "重述叶公好龙、真龙降临的反转，可对读《新序·杂事五》“叶公子高好龙”一段。",
        "https://www.gutenberg.org/cache/epub/23945/pg23945.txt"],
      ["work:catalog:world_zh-shiji", "用典", "十六 · 子路之死", "素速く纓を結んだ",
        "死前正冠结缨的情节见《史记》卷六十七仲尼弟子列传。此事亦见他书，不能据此认定唯一底本。",
        "https://zh.wikisource.org/wiki/史記/卷067"],
    ],
  },
  {
    from: "work:aozora-2521", card: 2521, title: "悟浄出世", author: "中島敦",
    colophon: "2011年3月20日修正",
    url: "https://www.aozora.gr.jp/cards/000119/files/2521_14527.html",
    passages: [
      ["work:pg:23962", "引用", "卷首 · 流沙河碑铭", "八百流沙界",
        "卷首题有《西游记》，节引第二十二回碑文，随后改从悟净一方叙事。",
        "https://www.gutenberg.org/cache/epub/23962/pg23962.txt"],
    ],
  },
  {
    from: "work:aozora-621", card: 621, title: "名人伝", author: "中島敦",
    colophon: "2004年2月2日修正",
    url: "https://www.aozora.gr.jp/cards/000119/files/621_14498.html",
    passages: [
      ["work:sj-liezi", "改编", "篇首 · 纪昌向飞卫学射", "虱を一匹探し出して",
        "纪昌系虱练眼、师徒对射取材于《列子·汤问》。参看论文《「名人」の存在論的構造》论原典一节。",
        "https://ypir.lib.yamaguchi-u.ac.jp/bg/523/files/135813#page=1"],
    ],
  },
  {
    from: "work:aozora-1742", card: 1742, title: "牛人", author: "中島敦",
    colophon: "2004年2月4日修正",
    url: "https://www.aozora.gr.jp/cards/000119/files/1742_14529.html",
    passages: [
      ["work:sj-zuozhuan", "改编", "篇首 · 叔孙豹之梦", "余を助けよ",
        "叔孙豹梦中呼牛相助，小说把《左传·昭公四年》“梦天压己”改写为天花板压下。",
        "https://catalog.lib.kyushu-u.ac.jp/opac_download_md/20620/p071.pdf#page=2"],
    ],
  },
  {
    from: "work:aozora-35", card: 35, title: "英雄の器", author: "芥川竜之介",
    colophon: "2004年3月10日修正",
    url: "https://www.aozora.gr.jp/cards/000879/files/35_15166.html",
    passages: [
      ["work:catalog:world_zh-shiji", "用典", "军帐对话 · 吕马通评项羽", "項羽を亡すものは天だ",
        "将二十八骑前项羽归败于天的说法置入吕马通的转述，对读《史记》卷七东城快战一节。",
        "https://zh.wikisource.org/wiki/史記/卷007"],
    ],
  },
  {
    from: "work:aozora-45224", card: 45224, title: "雁", author: "森鴎外",
    colophon: "2014年7月28日修正",
    url: "https://www.aozora.gr.jp/cards/000129/files/45224_19919.html",
    passages: [
      ["work:sj-zuozhuan", "引用", "弐拾弐 · 池畔对话", "目迎えて而してこれを送る",
        "人物明言引《左传》，把女子目送背影比作桓公元年“目逆而送之”。",
        "https://zh.wikisource.org/wiki/春秋左氏傳/桓公"],
    ],
  },
  {
    from: "work:aozora-2522", card: 2522, title: "青年", author: "森鴎外",
    colophon: "2013年7月25日修正",
    url: "https://www.aozora.gr.jp/cards/000129/files/2522_5002.html",
    passages: [
      ["work:sj-lunyu", "书中评论", "十六 · 回忆圣堂寄宿", "人間に論語さえ読ませて",
        "人物回忆夜间翻墙，借此反驳读《论语》就能循规蹈矩的看法。"],
    ],
  },
  {
    from: "work:aozora-695", card: 695, title: "ヰタ・セクスアリス", author: "森鴎外",
    colophon: "2006年4月25日修正",
    url: "https://www.aozora.gr.jp/cards/000129/files/695_22806.html",
    passages: [
      ["work:sj-hanfeizi", "书中阅读", "十五岁 · 回忆同窗赠诗", "竹窓夜静にして韓非を読む",
        "写鳄口常在桌上放《韩非子》，又引同学赠他的诗句描绘夜读韩非。仅据诗中形象。"],
    ],
  },
  {
    from: "work:aozora-68", card: 68, title: "神神の微笑", author: "芥川竜之介",
    colophon: "2004年3月10日修正",
    url: "https://www.aozora.gr.jp/cards/000879/files/68_15177.html",
    passages: [
      ["work:sj-mengzi", "用典", "老人谈儒学渡海", "孟子の著書は",
        "人物借载《孟子》的船会倾覆这一传说谈儒学入日。参看国际日本文化研究中心《桂林漫录》传说条目。",
        "https://www.nichibun.ac.jp/cgi-bin/YoukaiDB3/youkai_card.cgi?ID=4250002"],
    ],
  },
  {
    from: "work:aozora-2051", card: 2051, title: "魚玄機", author: "森鴎外",
    colophon: "2006年4月27日修正",
    url: "https://www.aozora.gr.jp/cards/000129/files/2051_22886.html",
    passages: [
      ["work:everlasting-sorrow", "书中评论", "篇首 · 唐诗流传", "長恨歌や琵琶行",
        "叙述者以《长恨歌》和《琵琶行》说明白居易诗流传之广。只记录叙述者的判断。"],
      ["work:sj-pipa", "书中评论", "篇首 · 唐诗流传", "琵琶行は戸ごとに",
        "叙述者称《琵琶行》家家传诵，未提供实际流通数字。"],
      ["work:sj-zhuangzi", "用典", "温庭筠应对令狐绹", "それは荘子に出ている事",
        "小说中令狐绹问典故，温庭筠答出自南华。叙述者点明是《庄子》，未交代具体篇名。"],
      ["work:sj-jiangbianliu", "引用", "温庭筠命题 · 赋得江边柳", "翠色連荒岸",
        "小说写温庭筠以江边柳命题，接引鱼玄机五律。可核题名和诗句，命题场景属小说叙事。",
        "https://zh.wikisource.org/wiki/賦得江邊柳"],
      ["work:sj-chongzhen", "引用", "崇真观南楼 · 观新进士题名", "自恨羅衣掩詩句",
        "写玄机见进士题名而赋诗，题名和末联可与《全唐诗》卷八〇四对读。",
        "https://zh.wikisource.org/wiki/全唐詩/卷804"],
      ["work:sj-zenglin", "引用", "与采蘋同修 · 赠邻女", "易求無価宝",
        "引《赠邻女》的宝与有心郎一联。采蘋是小说交代的受赠者，诗题另有异文。",
        "https://zh.wikisource.org/wiki/全唐詩/卷804"],
      ["work:sj-feiqing", "引用", "夜寄旅中的温庭筠 · 寄飞卿", "庭柯烟露清",
        "引出《寄飞卿》诗后写等待来信，对读《全唐诗》卷八〇四同题诗。",
        "https://zh.wikisource.org/wiki/全唐詩/卷804"],
      ["work:sj-ganhuai", "引用", "灯下写诗 · 感怀寄人", "歌声竹院深",
        "以《感怀寄人》引出陈某到访。两处诗文有异字，收信人的身份只据小说。",
        "https://zh.wikisource.org/wiki/全唐詩/卷804"],
      ["work:pg:25173", "列为参考", "篇末参照 · 其一与其二", "北夢瑣言",
        "《北梦琐言》同时列在鱼玄机与温飞卿两栏，合记一次。"],
      ["work:pg:28714", "列为参考", "篇末参照 · 其一第三行右", "唐才子伝",
        "篇末在鱼玄机条下列《唐才子传》，未说明采纳的具体段落。"],
      ["work:sj-quantangshi", "列为参考", "篇末参照 · 其一第四行右", "全唐詩（姓名下小伝）",
        "《全唐诗》条明确限定为姓名下小传，不能据此认定所有引诗都据该版本。"],
      ["work:sj-sanshui", "列为参考", "篇末参照 · 其一第一行左", "三水小牘",
        "《三水小牍》列在鱼玄机参考书首行。此条只记录列目。"],
      ["work:sj-taiping", "列为参考", "篇末参照 · 其一第二行左", "太平広記",
        "《太平广记》列作鱼玄机参考书，未标明具体卷次。"],
      ["work:sj-tangshi-jishi", "列为参考", "篇末参照 · 其一与其二", "唐詩紀事",
        "《唐诗纪事》列在鱼玄机与温飞卿两栏，不重计书目。"],
    ],
  },
];

const limits: Record<EvidenceType, string> = {
  引用: "引文可核，含训读或译述",
  改编: "原文与研究文献互证，限所列情节",
  用典: "典故可定位，具体底本未定",
  书中阅读: "书中阅读场景可核",
  书中评论: "书中评论可核，仅归说话者",
  列为参考: "篇末书目可核，取材范围未定",
};

export const sinoJapaneseSources: Source[] = texts.map(({ card, title, author, url, colophon, passages }) => ({
  id: "sj-aozora-" + card, title, editor: author, publisher: "青空文庫",
  language: "ja", year: colophon.slice(0, 4), url, accessedAt: "2026-12-29",
  version: "青空文庫 図書カード No. " + card + " · 电子本 " + colophon,
  locator: [...new Set(passages.map(([, , section]) => section))].join(" / "),
  note: "日文正文见所附电子本。各条关系单列检索词，略去振假名。原典对照不等于作者所用版本。",
}));

export const sinoJapaneseRelations: Relation[] = texts.flatMap(({ from, card, passages }) =>
  passages.map(([to, type, section, search, evidence, referenceUrl]): Relation => ({
    from, to, type, source: "sj-aozora-" + card,
    locator: section + " · 检索「" + search + "」",
    evidence, status: limits[type], review: "source-checked",
    ...(referenceUrl ? { referenceUrl } : {}),
  })),
);

export const sinoJapaneseBridges = sinoJapaneseRelations.map(({ from, to, type }) =>
  ["ja", "zh", from, to, type] as const,
);
