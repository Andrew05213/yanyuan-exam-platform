import type { Entity, Relation, Source } from "./network.ts";

// Edition identity belongs to the containing book. Two translations bearing the
// same title must never acquire the same node by title normalization.
const chineseBook = "translation:ct-modern-japanese-1923";
const takeuchiBook = "translation:ct-takeuchi-1955";
const fujiiBook = "translation:ct-fujii-2009";
const chinese = "ct-modern-japanese-1923";
const iwanami = "ct-iwanami-1955";
const kobunsha = "ct-kobunsha-2009";
const preface = "周作人序末段（1922 年 5 月 20 日）";
const authorshipCheck = "https://www.chinawriter.com.cn/n1/2021/1122/c404064-32288451.html";
const nahan = "https://zh.wikisource.org/wiki/%E5%90%B6%E5%96%8A";

export const chineseTranslationDefinitions = {
  译篇收录: "具名译集的目录列有这一版单篇译文，方向由译集指向译篇",
};
export const chineseTranslationSources: Source[] = [
  {
    id: chinese, title: "《现代日本小说集》目录、序及附录", publisher: "维基文库（转录）",
    editor: "鲁迅、周作人译", language: "zh", year: "1923",
    url: "https://zh.wikisource.org/wiki/%E7%8F%BE%E4%BB%A3%E6%97%A5%E6%9C%AC%E5%B0%8F%E8%AA%AA%E9%9B%86",
    locator: "题头 1923 年 6 月、目录各作者分组、" + preface + "、附录〈关于作者的说明〉",
    note: "序末列出六姓却称五人。按所列姓名及其余归周作人的分工，另核中国作家网所列鲁迅六家十一篇。目录题名保留异体。",
  },
  {
    id: iwanami, title: "阿Q正伝・狂人日記 他十二篇（吶喊）", publisher: "岩波書店",
    editor: "魯迅 作、竹内好 訳", year: "1955", language: "ja",
    url: "https://www.iwanami.co.jp/book/b247366.html",
    locator: "岩波文庫 赤25-2，著者、刊行日、内容介绍及目次",
    note: "书店说明为《呐喊》全译。按目次自序后的十四篇与中文目录逐项校对。年份为本册刊行年。",
  },
  {
    id: kobunsha, title: "故郷／阿Q正伝", publisher: "光文社古典新訳文庫",
    editor: "魯迅、藤井省三 訳", year: "2009", language: "ja",
    url: "https://www.kotensinyaku.jp/books/book79/",
    locator: "ISBN 978-4-334-75179-1，题头及収録作品下的吶喊、付録『吶喊』より",
    note: "选集只连本次核过的九篇。保留附录位置，不标作整部《呐喊》全译。",
  },
];

type Language = "zh" | "ja";
type Bridge = readonly [Language, Language, string, string, "译自"];
const bridges: Bridge[] = [];
export const chineseTranslationBridges: readonly Bridge[] = bridges;
export const chineseTranslationEntities: Entity[] = [];
export const chineseTranslationRelations: Relation[] = [];

function entity(id: string, name: string, kind: "作家" | "作品" | "译本", language: Language, alias = "") {
  chineseTranslationEntities.push({
    id, name, kind, language, alias, country: kind === "作家" ? (language === "zh" ? "中国" : "日本") : "",
    ...(kind === "作品" && { originalLanguage: language }),
    ...(kind === "译本" && { versionLanguage: language }),
  });
}

function record(from: string, to: string, type: string, source: string, locator: string,
                evidence: string, referenceUrl?: string) {
  chineseTranslationRelations.push({
    from, to, type, source, locator, evidence, status: "出处已核对", review: "source-checked",
    ...(referenceUrl && { referenceUrl }),
  });
}

function original(from: string, to: string, source: string, locator: string, evidence: string, url: string) {
  record(from, to, "译自", source, locator, evidence, url);
  bridges.push(source === chinese ? ["zh", "ja", from, to, "译自"] : ["ja", "zh", from, to, "译自"]);
}

const lu = "author:lu-xun";
const zhou = "author:ct-zhou-zuoren";
const takeuchi = "author:ct-takeuchi-yoshimi";
const fujii = "author:ct-fujii-shozo";
entity(zhou, "周作人", "作家", "zh");
entity(takeuchi, "竹内好", "作家", "ja", "竹内 好");
entity(fujii, "藤井省三", "作家", "ja");
entity(chineseBook, "现代日本小说集（鲁迅、周作人译，1923）", "译本", "zh", "現代日本小說集");
record(lu, chineseBook, "翻译", chinese, "题头译者栏、" + preface, "鲁迅负责选集中夏目等六家十一篇。", authorshipCheck);
record(zhou, chineseBook, "翻译", chinese, "题头译者栏、" + preface, "周作人署名说明，除列给鲁迅的作品外，其余篇目由自己翻译。");

type Story = readonly [
  key: string, title: string, japaneseTitle?: string, japaneseSource?: string,
  japaneseLocator?: string, existingId?: string,
];
function selections(writer: string, author: string | null, translator: typeof lu | typeof zhou, stories: Story[]) {
  const by = translator === lu ? "鲁迅" : "周作人";
  if (author?.startsWith("author:ct-")) entity(author, writer, "作家", "ja");
  for (const [key, title, ja, url, where, existing] of stories) {
    const id = "translation:ct-modern-" + key;
    const entry = "目录 · " + writer + " · " + title;
    entity(id, title + "（" + by + "中译，1923 年集本）", "译本", "zh", writer + " · " + title);
    record(translator, id, "翻译", chinese, entry + "、" + preface,
      by + "负责所列" + writer + "作品中的《" + title + "》。", translator === lu ? authorshipCheck : undefined);
    record(chineseBook, id, "译篇收录", chinese, entry, "选集将《" + title + "》列在" + writer + "名下。");
    // A translated title alone cannot establish a canonical Japanese work.
    if (!author || !ja || !url || !where) continue;
    const work = existing ?? "work:ct-" + key;
    const locator = entry + (translator === lu ? "、附录 · " + writer : "") + "；对照 " + where;
    if (!existing) {
      entity(work, ja, "作品", "ja", title);
      record(author, work, "创作", chinese, locator, writer + "的《" + ja + "》见日文题录及该选集署名。", url);
    }
    original(id, work, chinese, locator, by + "译《" + title + "》对应" + writer + "的《" + ja + "》。", url);
  }
}

const doppo = "https://ndlsearch.ndl.go.jp/books/R100000001-I23111100059160";
const eijitsu = "https://www.aozora.gr.jp/cards/000148/files/758_14936.html";
const saneatsu = "https://ci.nii.ac.jp/ncid/BA43838898?l=ja";
const shiga = "https://www.shinchosha.co.jp/book/103004/";
selections("國木田獨步", "author:catalog:research_14", zhou, [
  ["boy", "少年的悲哀", "少年の悲哀", doppo, "国木田独歩作品集 第1巻 · 内容細目"],
  ["patrol", "巡查", "巡査", doppo, "国木田独歩作品集 第1巻 · 内容細目"],
]);
selections("夏目漱石", "author:soseki", lu, [
  ["scroll", "掛幅"],
  ["craig", "克萊喀先生", "クレイグ先生", eijitsu, "永日小品 · クレイグ先生"],
]);
selections("森鷗外", "author:catalog:research_13", lu, [
  ["play", "遊戲", "あそび", "https://www.aozora.gr.jp/cards/000129/card2595.html", "青空文庫 No.2595 · 作品名、著者名", "work:aozora-2595"],
  ["tower", "沉默之塔", "沈黙の塔", "https://www.aozora.gr.jp/cards/000129/card3336.html", "青空文庫 No.3336 · 作品名、著者名"],
]);
selections("鈴木三重吉", "author:ct-suzuki", zhou, [
  ["goldfish", "金魚", "金魚", "https://www.aozora.gr.jp/cards/000107/files/50446_39679.html", "青空文庫 · 金魚题头署名"],
  ["twilight", "黃昏"], ["photo", "照相"],
]);
selections("武者小路實篤", "author:mushanokoji", zhou, [
  ["mother", "第二的母親", "第二の母", saneatsu, "武者小路実篤全集 第5巻 第1部"],
  ["kume", "久米仙人", "久米仙人", saneatsu, "武者小路実篤全集 第5巻 第2部"],
]);
selections("有島武郎", "author:ct-arishima", lu, [
  ["children", "與幼小者", "小さき者へ", "https://www.aozora.gr.jp/cards/000025/card206.html", "青空文庫 No.206 · 作品名、著者名"],
  ["osue", "阿末的死", "お末の死", "https://www.aozora.gr.jp/cards/000025/card49934.html", "附录异题《阿末之死》、青空文庫 No.49934"],
]);
selections("長與善郎", null, zhou, [["sister", "亡姊"], ["kannon", "山上的觀音"]]);
selections("志賀直哉", "author:catalog:research_16", zhou, [
  ["abashiri", "到網走去", "網走まで", shiga, "新潮社《清兵衛と瓢箪・網走まで》书名及著者"],
  ["seibei", "清兵衛與壺盧", "清兵衛と瓢箪", shiga, "新潮社《清兵衛と瓢箪・網走まで》书名及著者"],
]);
selections("千家元麿", null, zhou, [["bugle", "深夜的喇叭"], ["roses", "薔薇花"]]);
selections("江馬修", null, zhou, [["little-person", "小小的一個人"]]);
selections("江口渙", "author:ct-eguchi", lu, [
  ["gorge", "峽谷的夜", "峡谷の夜", "https://j-dac.jp/infolib/meta_pub/CsvSearch.cgi?DB_ID=G0000017MLMDB&DEF_XSL=MLMDetailSearchTop&GRP_ID=G0000017&IS_DB=G0000017MLMDB&IS_EXTSCH=&IS_KEY_S4=%E6%B1%9F%E5%8F%A3%E6%B8%99&IS_KIND=MLMDetailSearch&IS_MAP_S4=map&IS_NUMBER=100&IS_SCH=CSV&IS_START=1&IS_STYLE=default&IS_TAG_S4=Cul8&IS_TYPE=csv&META_KIND=NOFRAME&SUM_KIND=&SUM_NUMBER=&SUM_TYPE=normal", "三田文学 1918 年 12 月号 · 江口渙"],
]);
selections("菊池寬", "author:aozora-83", lu, [
  ["miura", "三浦右衛門的最後", "三浦右衛門の最後", "https://www.aozora.gr.jp/cards/000083/card490.html", "青空文庫 No.490 · 作品名、著者名"],
  ["revenge", "復仇的話", "ある敵討の話", "https://www.kodansha.co.jp/book/products/0000196643", "附录异题《報仇的話》、講談社《仇討小説全集》目录"],
]);
selections("芥川龍之介", "author:akutagawa", lu, [
  ["nose", "鼻子", "鼻", "https://zh.wikisource.org/zh-hant/%E9%BC%BB%E5%AD%90", "译文题头与附录 Hana", "work:catalog:akutagawa"],
  ["rashomon", "羅生門", "羅生門", "https://zh.wikisource.org/wiki/%E7%BE%85%E7%94%9F%E9%96%80", "译文题头与附录 Rashōmon", "work:catalog:research_17"],
]);
selections("佐藤春夫", "author:aozora-1763", zhou, [
  ["cranes", "我的父親與父親的鶴的故事"], ["dusk", "「黃昏的人」"],
  ["shadow", "形影問答", "形影問答", "https://www.aozora.gr.jp/index_pages/person1763.html", "青空文庫佐藤春夫作品表 · 作品 ID 60736"],
  ["pheasant", "雉雞的燒烤"],
]);
selections("加藤武雄", null, zhou, [["nostalgia", "鄉愁"]]);

entity(takeuchiBook, "阿Q正伝・狂人日記 他十二篇（竹内好译，1955）", "译本", "ja", "吶喊");
entity(fujiiBook, "故郷／阿Q正伝（藤井省三译，2009）", "译本", "ja");
record(takeuchi, takeuchiBook, "翻译", iwanami, "著者栏、刊行日", "岩波文库赤25-2 署鲁迅作、竹内好译。");
record(fujii, fujiiBook, "翻译", kobunsha, "题头、ISBN", "光文社该选集题头署藤井省三译。");
original(takeuchiBook, "work:pg:27166", iwanami, "内容介绍 · 吶喊の全訳、中文《呐喊》目录",
  "岩波书店说明本书全译鲁迅《呐喊》，仅定位作品，不推定采用哪一印本。", nahan);

// Chinese title, canonical work ID, Iwanami title, optional Kobunsha location.
// The appendix in the second book has its own numbering (including 自序).
const stories: readonly (readonly [string, string, string, string, string?])[] = [
  ["madman", "狂人日记", "work:lu-xun:狂人日记", "狂人日記", "付録『吶喊』より · 3"],
  ["kong", "孔乙己", "work:lu-xun-kong", "孔乙己", "吶喊 · 1"],
  ["medicine", "药", "work:lu-xun-medicine", "薬", "吶喊 · 2"],
  ["tomorrow", "明天", "work:lu-xun-tomorrow", "明日"],
  ["incident", "一件小事", "work:lu-xun-small-incident", "小さな出来事", "吶喊 · 3"],
  ["hair", "头发的故事", "work:lu-xun-hair", "髪の話"],
  ["storm", "风波", "work:lu-xun-storm", "から騒ぎ"],
  ["home", "故乡", "work:lu-xun-home", "故郷", "吶喊 · 4"],
  ["aq", "阿Q正传", "work:lu-xun-aq", "阿Ｑ正伝", "吶喊 · 5"],
  ["festival", "端午节", "work:lu-xun-dragon-boat", "端午の節季", "吶喊 · 6"],
  ["light", "白光", "work:lu-xun-light", "白光"],
  ["rabbits", "兔和猫", "work:lu-xun-rabbits", "兎と猫", "付録『吶喊』より · 2"],
  ["ducks", "鸭的喜剧", "work:lu-xun-ducks", "あひるの喜劇", "吶喊 · 7"],
  ["opera", "社戏", "work:lu-xun-opera", "宮芝居（村芝居）"],
];
for (const [index, [key, zh, work, ja, section]] of stories.entries()) {
  function translatedStory(book: string, source: string, translator: string, by: string, place: string) {
    const id = book + "-" + key;
    const locator = "译者栏、" + place + " · " + ja;
    entity(id, ja + "（" + by + "日译，" + (source === iwanami ? "岩波 1955" : "光文社 2009") + "）", "译本", "ja", zh);
    record(translator, id, "翻译", source, locator, by + "署名译本列有《" + ja + "》。");
    record(book, id, "译篇收录", source, locator, "该册所列《" + ja + "》为" + by + "译文。");
    original(id, work, source, locator + "、中文《呐喊》目录 · " + zh,
      by + "译《" + ja + "》对应鲁迅《" + zh + "》。", nahan);
  }
  translatedStory(takeuchiBook, iwanami, takeuchi, "竹内好", "目次 · 自序后第 " + (index + 1) + " 篇");
  if (section) translatedStory(fujiiBook, kobunsha, fujii, "藤井省三", "収録作品 · " + section);
}
