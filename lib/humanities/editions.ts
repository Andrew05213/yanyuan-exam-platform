'use strict'
// Curated excerpts with independent locators. These rows do not add a
// translation or an inferred relation to the existing literary graph.
export type Edition = {
  id: string
  language: 'zh' | 'ja'
  label: string
  role: '原文' | '日译' | '中译' | '日文训读'
  credit: string
  publication: string
  base: string
  edition: string
  reference: string
  entity?: string
  sourceId?: string
  locator: string
  rights: string
} & ({ fragments: [string, string][]; source: string } | { fragments?: undefined; source?: undefined })
export type ReadingPair = {
  id: string
  work: string
  creator: string
  entity?: string
  question: string
  scope: string
  note: string
  versions: Edition[]
}
export const catalogVersion = 1
export const checkedOn = '2026-12-29'
export const editions: ReadingPair[] = [
  {
    id: 'hana',
    work: '鼻',
    creator: '芥川龙之介',
    entity: 'work:catalog:akutagawa',
    question: '开篇如何把一个人的鼻子写成全镇都知道的事？',
    scope: '首段第一句。原作与译文各分为两个短语，分界用于导航。',
    note: '原作 1916 年 2 月初刊。青空文库使用后出的全集，鲁迅读到的具体印本仍待核实。',
    versions: [
      {
        id: 'hana-aozora-42',
        language: 'ja',
        label: '鼻',
        role: '原文',
        credit: '芥川龍之介',
        publication: '《新思潮》1916 年 2 月初刊',
        base: '筑摩书房《芥川龍之介全集 1》1997 年第 14 刷，青空文库新字新假名版',
        edition: '青空文库 42 · XHTML 2011-05-21 修正',
        source: 'https://www.aozora.gr.jp/cards/000879/files/42_15228.html',
        reference: 'https://www.aozora.gr.jp/cards/000879/card42.html',
        entity: 'edition:aozora:42',
        sourceId: 'aozora:42',
        locator: '正文首段首句',
        rights: '原作公版节选。录入为平山誠、野口英司，校对为もりみつじゅんじ。省略注音与段首缩进。',
        fragments: [
          ['a', '禅智内供の鼻と云えば、'],
          ['b', '池の尾で知らない者はない。'],
        ],
      },
      {
        id: 'hana-ws-2150454',
        language: 'zh',
        label: '鼻子',
        role: '中译',
        credit: '鲁迅 译',
        publication: '收入《现代日本小说集》',
        base: '中文维基文库繁体文本，未据纸本逐页对校',
        edition: '维基文库修订 2150454',
        source: 'https://zh.wikisource.org/w/index.php?title=鼻子&oldid=2150454',
        reference: 'https://zh.wikisource.org/wiki/鼻子',
        locator: '正文首段首句',
        rights: '原作及译文公版说明见本页页尾，保留原字形与标点。',
        fragments: [
          ['a', '一說起禪智內供的鼻子，'],
          ['b', '池尾地方是沒一個不知道的。'],
        ],
      },
    ],
  },
  {
    id: 'xue-er',
    work: '论语·学而',
    creator: '先秦典籍',
    question: '训读如何处理“时习之”的语序？',
    scope: '《学而》第一章开头至第一个反问。日文按训读读法呈现，保留历史假名。',
    note: '所选中文和日文版本的章句可供核对。两侧页面的汉文相同，不能据此确定译者使用的底本。',
    versions: [
      {
        id: 'xueer-ws-12807585',
        language: 'zh',
        label: '學而第一',
        role: '原文',
        credit: '《论语》',
        publication: '先秦文献',
        base: '中文维基文库《論語》分篇本，纸本依据未核',
        edition: '维基文库修订 12807585',
        source: 'https://zh.wikisource.org/w/index.php?title=論語/學而第一&oldid=12807585',
        reference: 'https://zh.wikisource.org/wiki/論語/學而第一',
        locator: '学而第一 · 首章第一问',
        rights: '先秦公版文本节选。切口位于引语之内，末尾保留原标点。',
        fragments: [
          ['a', '子曰：「學而時習之，'],
          ['b', '不亦說乎？'],
        ],
      },
      {
        id: 'xueer-ja-214057',
        language: 'ja',
        label: '學而第一',
        role: '日文训读',
        credit: '服部宇之吉 译',
        publication: '《國譯漢文大成》1922 年',
        base: '日文维基文库《論語（國譯漢文大成）》上論，首段汉文下的训读',
        edition: '日文维基文库修订 214057',
        source: 'https://ja.wikisource.org/w/index.php?title=論語_(國譯漢文大成)/上論&oldid=214057',
        reference: 'https://ja.wikisource.org/w/index.php?title=論語_(國譯漢文大成)&oldid=214065',
        locator: '上論 · 學而第一 · 首章训读第一问',
        rights: '原文及译文公版说明见书目页。省略注音与外层括号，保留送假名。',
        fragments: [
          ['a', '子曰く、學びて時に之を習ふ、'],
          ['b', '亦說ばしからずや。'],
        ],
      },
    ],
  },
  {
    id: 'guxiang',
    work: '故乡',
    creator: '鲁迅',
    entity: 'work:lu-xun-home',
    question: '两种日译分别如何表达地理距离与离乡时间？',
    scope: '原文开篇第一句，两个日译本仅提供版本与来源。',
    note: '原文有节选。译本正文再分发范围尚未核清，可打开青空文库书目卡核对版本。空白只表示此处未收正文。',
    versions: [
      {
        id: 'guxiang-pg-27166',
        language: 'zh',
        label: '故鄉',
        role: '原文',
        credit: '鲁迅',
        publication: '《吶喊》',
        base: '古登堡计划 27166 号《吶喊》电子本，所据印本未核',
        edition: 'Project Gutenberg 27166 · HTML',
        source: 'https://www.gutenberg.org/cache/epub/27166/pg27166-images.html',
        reference: 'https://www.gutenberg.org/ebooks/27166',
        sourceId: 'pg:27166',
        locator: '故鄉 · 首段首句',
        rights: '公版原作节选。保留电子本繁简字形及标点。',
        fragments: [
          ['a', '我冒了嚴寒，回到相隔二千余里，'],
          ['b', '別了二十余年的故鄉去。'],
        ],
      },
      {
        id: 'guxiang-sato-59433',
        language: 'ja',
        label: '故郷',
        role: '日译',
        credit: '佐藤春夫 译',
        publication: '《中央公論》1932 年 1 月 1 日初刊',
        base: '新学社教友馆《故郷・孤独者》1976 年重版',
        edition: '青空文库 59433',
        reference: 'https://www.aozora.gr.jp/cards/001124/card59433.html',
        entity: 'translation:aozora:59433',
        sourceId: 'aozora:59433',
        locator: '作品データ、作家データ、底本データ',
        rights: '青空文库书目卡元数据 CC BY 4.0。本站未收录译文。',
      },
      {
        id: 'guxiang-inoue-42939',
        language: 'ja',
        label: '故郷',
        role: '日译',
        credit: '井上紅梅 译',
        publication: '改造社《魯迅全集》1932 年 11 月 18 日',
        base: '改造社 1932 年印本，电子版整理为新字旧假名',
        edition: '青空文库 42939',
        reference: 'https://www.aozora.gr.jp/cards/001124/card42939.html',
        entity: 'translation:aozora:42939',
        sourceId: 'aozora:42939',
        locator: '作品データ、作家データ、底本データ',
        rights: '青空文库书目卡元数据 CC BY 4.0。本站未收录译文。',
      },
    ],
  },
]
export const readingPair = (key: string) => editions.find((item) => item.id === key)
export function editionLocation(pair: string, edition: string, fragment = '', alongside = '') {
  const item = readingPair(pair)
  const target = item?.versions.find((x) => x.id === edition)
  if (!item || !target) return
  if (fragment && !target.fragments?.some(([key]) => key === fragment)) return
  const query = new URLSearchParams({ pair, edition })
  if (fragment) query.set('fragment', fragment)
  if (alongside) {
    if (target !== item.versions[0] || !item.versions.slice(1).some((v) => v.id === alongside)) return
    query.set('alongside', alongside)
  }
  return '/literature?' + query + '#editions'
}
export function citation(pair: ReadingPair, v: Edition, fragment = '') {
  const i = fragment ? v.fragments?.findIndex(([key]) => key === fragment) : undefined
  if (fragment && (i === undefined || i < 0)) throw Error('该版本没有指定选段')
  return [
    v.credit,
    '《' + v.label + '》',
    v.role,
    v.publication,
    v.base,
    v.edition,
    v.locator,
    i === undefined ? '' : '选段 ' + (i + 1),
    v.source || v.reference,
    '核对日期 ' + checkedOn,
  ]
    .filter(Boolean)
    .join(' · ')
}
export function relatedEditions(entity: string) {
  if (!entity) return []
  return editions.filter((p) => p.entity === entity || p.versions.some((v) => v.entity === entity))
}
