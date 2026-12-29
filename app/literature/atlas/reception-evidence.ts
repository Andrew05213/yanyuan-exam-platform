import type { Entity, Relation, Source } from './network.ts'

// Companion texts, kept separate from the original 600-work reading sample.
export const receptionEntities: Entity[] = [
  { id: 'work:rx-how', name: '我怎么做起小说来？', alias: '我怎麼做起小說來？', kind: '作品', genre: '创作谈', language: 'zh', country: '中国' },
  { id: 'work:rx-notes', name: '现代日本小说集 · 关于作者的说明', alias: '現代日本小說集 附錄 關於作者的說明', kind: '作品', genre: '译集附录', language: 'zh', country: '中国' },
  { id: 'work:rx-history', name: '中国小说史略', alias: '中國小說史略', kind: '作品', genre: '文学史', language: 'zh', country: '中国' },
  { id: 'translation:rx-history-1935', name: '支那小説史（增田涉译，1935）', alias: '中国小说史略 増田渉 サイレン社', kind: '译本', versionLanguage: 'ja', language: 'ja', country: '日本' },
  { id: 'author:rx-masuda', name: '增田涉', alias: '増田渉 Masuda Wataru', kind: '作家', country: '日本' },
  { id: 'author:rx-shionoya', name: '盐谷温', alias: '塩谷温 鹽谷溫 塩谷節山', kind: '作家', country: '日本' },
]

const editions = [
  ["7", "中国小说史略/第七篇", "1305640", "中國小說史略/第七篇", "未载"],
  ["8", "中国小说史略/第八篇", "2146730", "中國小說史略/第八篇", "未载"],
  ["15", "中国小说史略/第十五篇", "14219793", "中國小說史略/第十五篇", "未载"],
  ["17", "中国小说史略/第十七篇", "843113", "中國小說史略/第十七篇", "未载"],
  ["21", "中国小说史略/第二十一篇", "2592864", "中國小說史略/第二十一篇", "未载"],
  ["22", "中国小说史略/第二十二篇", "2646314", "中國小說史略/第二十二篇", "未载"],
  ["23", "中国小说史略/第二十三篇", "833690", "中國小說史略/第二十三篇", "未载"],
  ["24", "中国小说史略/第二十四篇", "966438", "中國小說史略/第二十四篇", "未载"],
  ["28", "中国小说史略/第二十八篇", "1305666", "中國小說史略/第二十八篇", "未载"],
  ["how", "我怎么做起小说来？", "842618", "我怎麼做起小說來？", "1933"],
  ["nan", "南腔北调集", "1952935", "南腔北調集", "1934"],
  ["index", "中国小说史略", "2572006", "中國小說史略", "1924"],
  ["jpintro", "《中国小说史略》日本译本序", "348566", "《中國小說史略》日本譯本序", "1935"],
  ["modern", "现代日本小说集", "2140112", "現代日本小說集", "1923"],
] as const
export const receptionSources: Source[] = editions.map(([id, title, version, page, year]) => ({
  id: 'rx-' + id, title, publisher: '维基文库', editor: id === 'modern' ? '鲁迅、周作人译' : id === 'nan' ? '鲁迅等' : '鲁迅',
  language: 'zh', year, version: '维基文库修订 ' + version,
  url: 'https://zh.wikisource.org/zh-hans/' + page,
  locator: title + ' · 正文及题署',
  note: '关系所附短语按简体显示定位。文学史条目记录鲁迅的论述，不裁定版本争议。',
}))
receptionSources.push({
  id: 'rx-cinii', title: '支那小説史', publisher: '国立情報学研究所', editor: 'CiNii Books',
  year: '1935', language: 'ja', url: 'https://ci.nii.ac.jp/ncid/BN05107754',
  locator: 'NCID BN05107754 · 書誌事項', note: 'サイレン社刊本。书目年份指该版。',
})

type Reading = readonly [from: string, to: string, type: string, source: string, phrase: string,
  evidence: string, year?: number | null, fromLanguage?: 'ja' | 'zh']
const readings: readonly Reading[] = [
  ["author:lu-xun", "work:rx-how", "创作", "how", "作者：鲁迅", "篇首署名和文末日期相互参照，鲁迅以第一人称回顾写作经历。",1933],
  ["work:rx-how", "work:pg:25346", "结集收录", "nan", "我怎么做起小说来", "《南腔北调集》目录列此篇，可由目录回到全文。"],
  ["author:soseki", "work:rx-how", "文学接受", "how", "日本的，是夏目漱石和森鸥外", "鲁迅回忆为译介搜集材料时最爱读的日本作家，点名夏目漱石。没有指定某篇小说为写作来源。",1933,"ja"],
  ["author:catalog:research_13", "work:rx-how", "文学接受", "how", "记得当时最爱看的作者", "鲁迅在同段将森鸥外列为当时最爱读的日本作家之一。只记录阅读偏好。",1933,"ja"],
  ["work:rx-how", "work:pg:27166", "提及篇目", "how", "已经在《呐喊》的序文上", "开头指读者回看《呐喊》序文，接续说明自己写作小说的来由。",1933],
  ["work:rx-how", "work:lu-xun:狂人日记", "创作自述", "how", "这就是《狂人日记》", "鲁迅回忆在北京会馆动笔写《狂人日记》的情形。不能由同文的阅读清单推断其具体底本。",1933],
  ["author:lu-xun", "work:rx-history", "创作", "index", "作者：鲁迅", "总目署鲁迅，以下评论按篇章单独定位。"],
  ["translation:rx-history-1935", "work:rx-history", "译自", "jpintro", "日本译《支那小说史》", "鲁迅在日译本序首段将《支那小説史》明确称作《中国小说史略》的日本译本。",1935,"ja"],
  ["author:rx-masuda", "translation:rx-history-1935", "翻译", "cinii", "書誌事項 · 魯迅著 / 増田渉訳", "日本国立信息学研究所联合目录列出增田涉译、サイレン社 1935 年本。只指该版。",1935],
  ["author:lu-xun", "translation:rx-history-1935", "作序", "jpintro", "一九三五年六月九日灯下", "日译本序署鲁迅及写作日期，序中向译者和出版人致谢。",1935,"zh"],
  ["author:lu-xun", "author:rx-masuda", "文学交往", "jpintro", "几乎每天到寓斋来商量这一本书", "鲁迅追述增田涉到访商量此书并谈论文坛。1935 年是序文署年，不能据此确定每次会面的日期。",null,"zh"],
  ["work:rx-history", "author:rx-shionoya", "征引研究", "21", "见盐谷温", "论《警世通言》所收旧作时，鲁迅明引盐谷温对“三言”的考察及流传表。",null,"zh"],
  ["work:rx-history", "work:pg:24047", "评论与推介", "7", "今存者三卷曰《世说新语》", "第七篇比较著录卷数与传世本，并讨论删并和注文。"],
  ["work:rx-history", "work:pg:24295", "评论与推介", "8", "日本有《游仙窟》一卷", "第八篇论张鷟，特记日本所存《游仙窟》及题署。未指定现存哪一种刊本。"],
  ["work:rx-history", "work:pg:52238", "评论与推介", "8", "录其《枕中记》", "叙沈既济《枕中记》的著录、异题和卢生梦中经历。"],
  ["work:rx-history", "work:pg:24051", "评论与推介", "8", "传奇文一篇曰《李娃传》", "以荥阳公子、李娃的遭际概括《李娃传》的叙事。"],
  ["work:rx-history", "work:pg:23863", "评论与推介", "15", "现存之《水浒传》", "比较各本回数、题署与繁简，另具体说明日本翻刻的分回情况。"],
  ["work:rx-history", "work:pg:23962", "评论与推介", "17", "《西游记》全书次第", "叙百回本各部分，与四十一回本作比较。这里只标示鲁迅的论述。"],
  ["work:rx-history", "work:pg:27582", "评论与推介", "21", "《明言》二十四卷", "鲁迅讨论《喻世明言》所收篇目与《古今小说》的重合，保留其对底本的推测语气。"],
  ["work:rx-history", "work:pg:24141", "评论与推介", "21", "《通言》则四十卷", "论《警世通言》所采旧作并援引盐谷温研究。"],
  ["work:rx-history", "work:pg:24239", "评论与推介", "21", "三即《醒世恒言》", "据卷首序讨论《醒世恒言》与前两部的先后次第。"],
  ["work:rx-history", "work:pg:57248", "评论与推介", "21", "时又有《拍案惊奇》", "转论《拍案惊奇》初刻，统计取材时代并引即空观主人序。"],
  ["work:rx-history", "work:pg:26729", "评论与推介", "21", "既而有《二刻》", "分列《二刻》篇目的取材时代和所附杂剧，并引崇祯壬申自序。"],
  ["work:rx-history", "work:pg:51828", "评论与推介", "22", "《聊斋志异》虽亦如当时同类之书", "评蒲松龄运用传奇手法描写志怪故事及表现人情的特点。"],
  ["work:rx-history", "work:pg:25245", "评论与推介", "22", "初名《子不语》", "介绍袁枚改书名为《新齐谐》的缘由，评其叙事风格。"],
  ["work:rx-history", "work:pg:23817", "评论与推介", "22", "《阅微草堂笔记》虽", "分析纪昀的叙述立法，并与前文所论《聊斋志异》区分。"],
  ["work:rx-history", "work:pg:24032", "评论与推介", "23", "迨吴敬梓《儒林外史》出", "由吴敬梓对士林时弊的讽刺讨论全书的写法。"],
  ["work:rx-history", "work:catalog:world_zh-honglou", "评论与推介", "24", "改名《红楼梦》", "追述百二十回排印本与程伟元序，辨析书名和文字异同。"],
  ["work:rx-history", "work:pg:25379", "评论与推介", "28", "斥责时弊者曰《文明小史》", "论李宝嘉创作，说明《文明小史》的题旨和连载出处。"],
  ["work:rx-history", "work:pg:24138", "评论与推介", "28", "《官场现形记》已成者六十回", "引第三编自序，继论《官场现形记》流行及其书名被仿用。"],
  ["work:rx-history", "work:pg:24113", "提及篇目", "28", "曰《九命奇冤》", "列举吴趼人给《新小说》投稿的长篇，其中有《九命奇冤》。"],
  ["work:rx-history", "work:pg:24099", "评论与推介", "28", "《二十年目睹之怪现状》本连载", "介绍刊载、单行本回数和第一人称叙事。"],
  ["work:rx-history", "work:pg:23865", "评论与推介", "28", "惟《恨海》", "鲁迅记吴趼人将《恨海》等自称为写情小说。"],
  ["work:rx-history", "work:pg:23850", "评论与推介", "28", "又有《老残游记》", "考述题署与作者，讨论小说揭示官场的角度。"],
  ["work:rx-history", "work:pg:25128", "评论与推介", "28", "《孽海花》以光绪", "核述《小说林》刊载与署名，再论故事人物。"],
  ["work:rx-notes", "author:soseki", "评论与推介", "modern", "低徊趣味", "附录从《鸡头》序介绍夏目所谈小说趣味。",null,"zh"],
  ["work:rx-notes", "author:catalog:research_13", "评论与推介", "modern", "他的作品，批评家都说", "附录述及森鸥外作品所受批评及他本人在《游戏》中的回应。",null,"zh"],
  ["work:rx-notes", "author:akutagawa", "评论与推介", "modern", "田中纯评论他说", "附录引田中纯的评价及芥川谈创作材料的文字。",null,"zh"],
  ["work:rx-notes", "work:aozora-752", "评论与推介", "modern", "《哥儿》（Bocchan）", "附录以中译名《哥儿》和罗马字标识《坊っちゃん》，评其早年文风。没有说该篇收入选集译文。",null,"zh"],
  ["work:rx-notes", "work:soseki:我是猫", "评论与推介", "modern", "《我是猫》", "在夏目条下，附录并举《哥儿》和《我是猫》论其机智轻快的风格。",null,"zh"],
  ["work:rx-notes", "work:catalog:akutagawa", "评论与推介", "modern", "《鼻子》（Hana）", "在芥川条下，附录说明《鼻》的发表、结集及传说题材。",null,"zh"],
  ["work:rx-notes", "work:catalog:research_17", "评论与推介", "modern", "《罗生门》（Rashōmon）", "附录指明《罗生门》的旧故事出处，属于中文评介。",null,"zh"],
  ["work:rx-notes", "work:konjaku-monogatari", "评论与推介", "modern", "故事集《今昔物语》", "附录在《罗生门》条下点出《今昔物语》这一故事集。",null,"zh"],
  ["work:rx-notes", "translation:ct-modern-japanese-1923", "附录收录", "modern", "附录　关于作者的说明", "译集序后列附录，依次分述日本作家。此处不从译者分工推断附录执笔人。",1923],
]
const documents = new Map(receptionSources.map(source => [source.id, source]))
const revisions = new Map<string, string>(editions.map(([id, , version]) => [id, version]))
export const receptionRelations: Relation[] = readings.map(([from, to, type, id, phrase, evidence, year]) => {
  const source = documents.get('rx-' + id)!
  const revision = revisions.get(id)
  return {
    from, to, type, evidence, source: source.id, review: 'source-checked',
    status: id === 'cinii' ? '联合目录题署已核' : '篇章原文已核',
    locator: source.title + ' · ' + phrase,
    ...(revision ? { referenceUrl: 'https://zh.wikisource.org/w/index.php?oldid=' + revision } : {}),
    ...(year ? { year } : {}),
  }
})
export const receptionBridges = readings.flatMap(([from, to, type, , , , , lang]) =>
  lang ? [[lang, lang === 'ja' ? 'zh' : 'ja', from, to, type] as const] : [])
export const receptionDefinitions = {
  征引研究: '文中指名援引研究者的具体考证或成果。',
  提及篇目: '正文明确点出篇目，未必包含评价。',
  创作自述: '作者直接叙述该作的写作经过。',
  附录收录: '附录文本指向可核对的收录书目。',
}
