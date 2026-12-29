import type { Entity, Relation, Source } from './network.ts'

// The two directions follow the existing catalogue: story → Japanese volume,
// English selection or translation → original. No inferred work-to-work edges.
export const editionEvidenceDefinitions: Record<string, string> = {
  人物书写: '题名或文献指定的传记性书写对象，由作品指向实有其人，不推定两人交往或影响。',
  选本收录: '由单篇指向具名选本，目录或出版说明明确列出该篇。限于收录事实，不能据此推断创作先后或影响。',
}
export const editionEvidenceEntities: Entity[] = []
export const editionEvidenceRelations: Relation[] = []
export const editionEvidenceSources: Source[] = []
type Bridge = readonly [string, string, string, string, string]
const bridges: Bridge[] = []
export const editionEvidenceBridges: readonly Bridge[] = bridges

const nii = (ncid: string) => 'https://ci.nii.ac.jp/ncid/' + ncid
const shin = (book: string) => 'https://www.shinchosha.co.jp/book/' + book + '/'
const ndl = (id: string) => 'https://ndlsearch.ndl.go.jp/books/R100000002-I' + id
const card = (id: number) => 'work:aozora-' + id
const selected = (id: number) => 'work:catalog:research_' + id

function source(key: string, title: string, imprint: string, year: string, url: string, locator: string) {
  const publisher = url.startsWith(nii('')) ? 'CiNii Books · 国立情報学研究所'
    : url.startsWith(ndl('')) ? 'NDLサーチ · 国立国会図書館'
    : url.startsWith('https://iucat.iu.edu/') ? 'Indiana University Libraries' : imprint
  const id = 'ee-' + key
  editionEvidenceSources.push({
    id, title, publisher, editor: imprint, year, url, locator,
    language: url.startsWith('https://www.penguin') || publisher === 'Indiana University Libraries' ? 'en' : 'ja',
    note: '核对所列出版物的篇目或署名。年代随书目登记，未据此推定作品初刊或初译时间。',
  })
  return id
}

function cite(from: string, to: string, type: string, source: string, locator: string, evidence: string) {
  editionEvidenceRelations.push({ from, to, type, source, locator, evidence, status: '出处已核对', review: 'source-checked' })
  if (type === '译自' || type === '选译收录') bridges.push(['en', 'ja', from, to, type])
}

// Indices refer to the named contents list in the specific edition. An
// author bio on the same page is never treated as a list of included works.
type Part = readonly [original: string, printed: string, at: string]
function volume(key: string, title: string, imprint: string, year: string, url: string, contents: Part[],
  type: '选本收录' | '结集收录' = '选本收录') {
  const src = source(key, title, imprint, year, url, contents.map(([, name, at]) => at + '「' + name + '」').join('、'))
  const id = 'work:' + src
  editionEvidenceEntities.push({
    id, name: title + '（' + imprint + '，' + year + '）', alias: title, kind: '作品', country: '日本',
    language: 'ja', originalLanguage: 'ja', genre: type === '结集收录' ? '日文短篇集' : '日文选本',
  })
  for (const [work, name, at] of contents)
    cite(work, id, type, src, at + '「' + name + '」', imprint + '的《' + title + '》列有单篇《' + name + '》。')
}

volume('kumo', '蜘蛛の糸・杜子春', '新潮社', '1968', shin('102503'), [
  [card(92), '蜘蛛の糸', '目次 1'], [card(170), '杜子春', '目次 5'], [card(43014), 'アグニの神', '目次 6'],
])
volume('gesaku', '戯作三昧・一塊の土', '新潮社', '1968', shin('102505'), [
  [card(122), '或日の大石内蔵之助', '目次 1，站内篇名作「或日の大石内蔵助」'],
  [card(38), '戯作三昧', '目次 2'],
])
volume('hokyonin', '奉教人の死', '新潮社', '1968', shin('102504'), [
  [card(68), '神神の微笑', '目次 7'], [card(116), 'おぎん', '目次 9'],
])
volume('konan', '湖南の扇：他', '中央公論社', '1954', nii('BA86498339'), [
  [card(116), 'おぎん', '収録内容 5'], [card(174), '馬の脚', '収録内容 16'], [card(175), '海のほとり', '収録内容 17'],
])
volume('rashomon', '羅生門', '春陽堂書店', '1966', nii('BA86629200'), [
  [selected(17), '羅生門', '収録内容 1'], ['work:catalog:akutagawa', '鼻', '収録内容 2'],
  [card(176), '運', '収録内容 4'], [selected(4), '地獄変', '収録内容 8'], [card(179), '藪の中', '収録内容 13'],
])
volume('lemon', '檸檬', '勉誠社', '1983', nii('BN0936670X'), [
  [card(424), '檸檬', '収録内容 1'], [card(429), '城のある町にて', '収録内容 2'],
  [card(427), '桜の樹の下には', '収録内容 10'], [card(416), '冬の蠅', '収録内容 14'], [card(423), '交尾', '収録内容 18'],
])
volume('sangetsuki', '山月記・李陵：他九篇', '岩波書店', '2003', nii('BA61218589'), [
  [card(1737), '李陵', '収録内容 1'], [card(1738), '弟子', '収録内容 2'], [card(621), '名人伝', '収録内容 3'],
  [card(624), '山月記', '収録内容 4'], [card(622), '文字禍', '収録内容 5'], [card(2521), '悟浄出世', '収録内容 6'],
])
volume('joseito', '女生徒：短篇集', '砂小屋書房', '1939', nii('BA38707132'), [
  [card(2256), '姥捨', '注記所据 1941 年本，収録内容 6'], [card(2257), '黄金風景', '注記所据 1941 年本，収録内容 7'],
], '结集收录')
volume('mystery', '生きてしまった：太宰治×ミステリ', '河出書房新社', '2022', nii('BC14383686'), [
  [card(2256), '姥捨', '新装改題版・収録内容 5'], [card(1578), '愛と美について', '新装改題版・収録内容 7'],
])
volume('villon', 'ヴィヨンの妻', '新潮社', '1950', shin('100603'), [
  [card(2253), 'ヴィヨンの妻', '目次 5'], [card(308), '桜桃', '目次 8'],
])
volume('melos', '走れメロス', '新潮社', '1954', shin('100606'), [
  [card(1567), '走れメロス', '内容紹介，列举九篇短集的同名篇'],
  [card(277), '駈込み訴え', '石川セリ「タイトルに惹かれる。」谈本集所收犹大独白'],
])
volume('ichiyo', 'にごりえ・たけくらべ', '新潮社', '1949', shin('101601'), [
  [card(56042), 'にごりえ', '内容紹介首句，お力一篇'], [card(56041), 'たけくらべ', '内容紹介第二句，美登利一篇'],
])
volume('mai', '阿部一族・舞姫', '新潮社', '1968', shin('102004'), [
  [card(673), '阿部一族', '内容紹介首句'], [selected(13), '舞姫', '内容紹介第二句'],
  [card(2547), '堺事件', '内容紹介末段并列篇目'], [card(1071), '寒山拾得', '内容紹介末段并列篇目'],
])
volume('sansho', '山椒大夫・高瀬舟', '新潮社', '1968', shin('102005'), [
  [card(689), '山椒大夫', '内容紹介，母子离散一篇'], [card(45245), '高瀬舟', '内容紹介，船上对话一篇'],
  [card(45209), '興津弥五右衛門の遺書', '内容紹介末句'], [card(45244), '最後の一句', '内容紹介末句'],
])
volume('kenji', '宮沢賢治作品選', '信山社', '2000', nii('BA46799668'), [
  [card(1085), 'おきなぐさ', '収録内容 4'], [card(1924), 'グスコーブドリの伝記', '収録内容 13'],
  [card(460), 'インドラの網', '収録内容 16'],
])
volume('ginkgo', 'おきなぐさ・いちょうの実', '偕成社', '1992', nii('BN0960636X'), [
  [card(1085), 'おきなぐさ', '内容説明列两篇之首'], [card(51156), 'いちょうの実', '内容説明列两篇之二'],
])
volume('ginga', '銀河鉄道の夜', '岩波書店', '1963', nii('BA83840374'), [
  [card(1942), '貝の火', '宮沢賢治童話集 2，収録内容 3'], [card(1918), 'カイロ団長', '宮沢賢治童話集 2，収録内容 8'],
  [selected(19), '銀河鉄道の夜', '宮沢賢治童話集 2，収録内容 11'], [card(1924), 'グスコーブドリの伝記', '宮沢賢治童話集 2，収録内容 12'],
])
volume('niimi', '新美南吉童話集', '岩波書店', '1996', ndl('000002523855'), [
  [card(627), '赤い蝋燭', '内容細目 3'], [card(638), '牛をつないだ椿の木', '内容細目 10'],
])
volume('gyuniku', '牛肉と馬鈴薯・酒中日記', '新潮社', '1970', shin('103502'), [
  [card(323), '牛肉と馬鈴薯', '内容紹介，理想与现实一篇'],
  [card(336), '運命論者', '内容紹介末段列举篇目'], [card(328), '窮死', '内容紹介末段列举篇目'],
])
volume('musashino', '武蔵野：他十一篇', '河出書房', '1954', nii('BA58796394'), [
  [card(42200), '河霧', '注記・内容 4'], [card(1044), 'あの時分', '注記・内容 11'],
])
volume('musashino-poplar', '武蔵野', 'ポプラ社', '1966', nii('BA63131266'), [
  [card(42198), '置土産', '収録内容 8'], [card(323), '牛肉と馬鈴薯', '収録内容 9'],
])
volume('oda-2', '織田作之助選集 第2巻', '中央公論社', '1947–1949', nii('BN07535249'), [
  [card(46302), '郷愁', '収録内容，第 2 卷第 6 篇'], [card(452), '競馬', '収録内容，第 2 卷第 7 篇'],
])
volume('oda-13', '織田作之助名作選集 第13巻 漂流 他', '現代社', '1956', ndl('000000986140'), [
  [card(47505), '秋深き', '内容細目，第 13 卷第 3 篇'],
])
volume('kyoka', '泉鏡花集', '講談社', '1980', nii('BN01503534'), [
  [card(3587), '歌行燈', '収録内容 8，站内作「歌行灯」'], [card(3663), '薄紅梅', '収録内容 10'],
])
volume('kyoka-4', '泉鏡花集成 4', '筑摩書房', '1995', 'https://www.chikumashobo.co.jp/product/9784480031747/', [
  [card(4563), '悪獣篇', '目次 6'],
])

volume('soseki-selection', '漱石名作選集 第20版', '坂東三弘社', '1934', ndl('000000647403'), [
  [card(794), '三四郎', '東洋文芸研究会编，目次第 2 项，第 81 页起'],
  [card(1746), 'それから', '目次第 3 项，第 165 页起'], [card(785), '門', '内容細目 4'],
  [card(752), '坊つちやん', '内容細目 5，旧字题名'], [card(761), '虞美人草', '内容細目 6'],
])

type Person = readonly [id: string, name: string]
function person(key: string, name: string, alias = ''): Person {
  const id = 'author:ee-' + key
  editionEvidenceEntities.push({ id, name, alias, kind: '作家', country: '' })
  return [id, name]
}
const seidensticker: Person = ['author:edward-seidensticker', 'Edward G. Seidensticker']
const keene: Person = ['author:donald-keene', 'Donald Keene']
const rubin = person('jay-rubin', 'Jay Rubin', '杰伊·鲁宾')
const murakami: Person = ['author:catalog:research_9', '村上春树']
const tsunematsu = person('tsunematsu', '恒松郁生', 'Sammy Tsunematsu · Sammy I. Tsunematsu')
const marcus = person('marcus', 'Marvin Marcus')
const weatherby = person('weatherby', 'Meredith Weatherby')
const mckinney = person('mckinney', 'Meredith McKinney')
const cohn = person('cohn', 'J. Cohn')
const yu = person('yu', 'Beongcheon Yu')
const harper = person('harper', 'Thomas J. Harper')
const byTranslator = '書誌事項・译者署名，タイトル別名'
const penguin = 'Penguin Classics'

function edition(key: string, original: string, japanese: string, title: string, imprint: string, year: string,
  url: string, translators: Person[], locator = byTranslator, introductions: Person[] = []) {
  const src = source(key, key === 'izu' ? 'The Izu Dancer and Other Stories' : title, imprint, year, url, locator)
  const id = 'translation:' + src
  const credit = translators.map(([, name]) => name).join('、')
  editionEvidenceEntities.push({
    id, name: title + '（' + credit + ' 英译）', kind: '译本', country: '',
    alias: japanese + ' · ' + title, language: 'en', versionLanguage: 'en', genre: '英译本',
  })
  cite(id, original, '译自', src, locator, '书目将《' + title + '》对应到日文《' + japanese + '》，英译署名为 ' + credit + '。')
  for (const [who, name] of translators)
    cite(who, id, '翻译', src, locator, name + (translators.length > 1 ? ' 是《' : ' 译出《') + title +
      (translators.length > 1 ? '》列名的合译者之一。' : '》，所据书目为 ' + imprint + ' 本。'))
  for (const [who, name] of introductions)
    cite(who, id, '作序', src, locator + '，Introduction', '该版将《' + title + '》的导言署给 ' + name + '。')
}

// Keep both named English versions of Kappa. Publisher dates do not date the
// translation itself. The brackets around uncertain catalogue dates are retained.
edition('kappa-shiojiri', card(69), '河童', 'Ryunosuke Akutagawa’s Kappa', 'Hokuseido', '1949',
  nii('BA06658922'), [person('shiojiri', '塩尻清市', 'Seiichi Shiojiri')])
edition('kappa-bownas', card(69), '河童', 'Kappa', 'P. Owen', '2009', nii('BB28759410'),
  [person('bownas', 'Geoffrey Bownas')], byTranslator, [person('healey', 'G. H. Healey')])
edition('light', card(1743), '光と風と夢', 'Light, Wind, and Dreams', 'Hokuseido Press', '1962',
  nii('BA06868368'), [person('miwa', '三輪明', 'Akira Miwa')], '書誌事項、注記 Original title: 光と風と夢')
edition('vita', card(695), 'ヰタ・セクスアリス', 'Vita Sexualis: A Novel', 'Tuttle Publishing', '2001',
  nii('BA59377728'), [person('ninomiya', 'Kazuji Ninomiya'), person('goldstein', 'Sanford Goldstein')])
edition('wayfarer', card(775), '行人', 'The Wayfarer', 'C.E. Tuttle', '1969', nii('BA7287106X'),
  [yu], '書誌事項，注記 Translation of: 行人', [yu])
edition('typhoon', card(751), '二百十日', 'The 210th Day', 'Tuttle', '2002', nii('BA60579402'),
  [tsunematsu], '著者 恒松郁生、書誌事項 Sammy Tsunematsu、タイトル別名', [marcus])
edition('doors', card(760), '硝子戸の中', 'Inside My Glass Doors', 'Tuttle', '2002', nii('BA59643832'),
  [tsunematsu], '著者 恒松郁生、書誌事項 Sammy I. Tsunematsu、タイトル別名', [marcus])
edition('miner', card(774), '坑夫', 'The Miner', 'Aardvark Bureau', '2015', nii('BB20302681'),
  [rubin], byTranslator, [murakami])
edition('sanshiro', card(794), '三四郎', 'Sanshiro', penguin, '2009',
  'https://www.penguin.co.uk/books/35625/sanshiro-by-soseki-natsume/9780140455625',
  [rubin], '题头 Translator / Introducer，ISBN 9780140455625', [murakami])
edition('botchan', card(752), '坊っちゃん', 'Botchan', penguin, '2013',
  'https://www.penguinrandomhouse.com/books/312614/botchan-by-natsume-soseki-translated-with-an-introduction-by-j-cohn/',
  [cohn], 'Translated by / Introduction by，ISBN 9780141391885', [cohn])
edition('kokoro', 'work:soseki:心', 'こころ', 'Kokoro', penguin, '2010',
  'https://www.penguinrandomhouse.com/books/302596/kokoro-by-natsume-soseki-translated-with-an-introduction-and-notes-by-meredith-mckinney/9780143106036/',
  [mckinney], 'Translated by / Introduction by / Notes by，ISBN 9780143106036', [mckinney])
edition('shadows', selected(8), '陰翳礼讃', 'In Praise of Shadows', 'C.E. Tuttle', '1984',
  nii('BA00315322'), [harper, seidensticker])
edition('confessions', 'work:mishima:confessions', '仮面の告白', 'Confessions of a Mask', 'New Directions',
  '[c1958]', nii('BA12050542'), [weatherby])
edition('waves', 'work:mishima:sound-of-waves', '潮騒', 'The Sound of Waves', 'C.E. Tuttle',
  '[1970]', nii('BA12006970'), [weatherby])
edition('sade', 'work:mishima:madame-de-sade', 'サド侯爵夫人', 'Madame de Sade: A Play', 'P. Owen',
  '1968', nii('BA13536867'), [keene], '書誌事項，注記 Translation of: サド侯爵夫人')
edition('temple', selected(6), '金閣寺', 'The Temple of the Golden Pavilion', 'Everyman’s Library', '1995',
  'https://www.penguinrandomhouse.com/books/115353/the-temple-of-the-golden-pavilion-by-yukio-mishima-translated-by-ivan-morris-introduction-by-donald-keene/',
  [person('ivan-morris', 'Ivan Morris')], '内容简介末段、署名，ISBN 9780679433156', [keene])
edition('capital', selected(20), '古都', 'The Old Capital', 'C.E. Tuttle', '1988', nii('BA06602746'),
  [person('holman', 'J. Martin Holman')])
edition('go', 'work:kawabata:master-go', '名人', 'The Master of Go', 'Penguin', '1976', nii('BA20331263'), [seidensticker])
edition('mountain', 'work:kawabata:mountain-sound', '山の音', 'The Sound of the Mountain', 'C.E. Tuttle', '1971',
  nii('BA00045410'), [seidensticker])
edition('izu', 'work:kawabata:伊豆的舞女', '伊豆の踊子', 'The Izu Dancer', 'Tuttle', '2000', nii('BA61187521'),
  [seidensticker], 'The Izu Dancer and Other Stories，収録内容第 1 篇译者 Edward Seidensticker，タイトル別名「伊豆の踊り子」')
edition('beauty', 'work:kawabata:beauty-sadness', '美しさと哀しみと', 'Beauty and Sadness', 'Penguin Books', '1979',
  nii('BA10851041'), [person('hibbett', 'Howard Hibbett')])
const nipBuds = [person('mackintosh', 'Paul St. John Mackintosh'), person('sugiyama', 'Maki Sugiyama')]
edition('buds', 'work:oe:nip-buds', '芽むしり仔撃ち', 'Nip the Buds, Shoot the Kids', 'Picador', '1996',
  nii('BA55443059'), nipBuds, '書誌事項 translated and introduced by，タイトル別名「芽むしり仔撃ち」', nipBuds)

// In a multi-translator volume only name the credited translator of each
// selected item in its locator. Never attribute the whole book to that person.
function englishSelection(key: string, title: string, year: string, url: string, contents: Part[], allByRubin: boolean) {
  const id = 'translation:ee-' + key
  const src = source(key, title, 'Penguin Books', year, url, allByRubin ? 'Title，Contents' : '書誌事項、収録内容')
  editionEvidenceEntities.push({ id, name: title, alias: allByRubin ? '芥川龙之介英译十八篇' : '企鹅日本短篇小说英译选',
    kind: '译本', language: 'en', versionLanguage: 'en', country: '', genre: '英译选本' })
  for (const [original, name, at] of contents)
    cite(id, original, '选译收录', src, at + ' · ' + name, '该英译选本以《' + name + '》为题列入此作，未核全文范围。')
  const roles = allByRubin ? 'Title / selected and translated with notes by' : '書誌事項 / edited and with notes by'
  cite(rubin[0], id, '编纂', src, roles, '书目明确列 Jay Rubin 为这部英语选集的编选者。')
  if (allByRubin) cite(rubin[0], id, '翻译', src, roles, '题名责任项列 Jay Rubin 为此芥川选集的译者。')
  cite(murakami[0], id, '作序', src, allByRubin ? 'Title / with an introduction by' : '書誌事項 / introduced by',
    '书目列村上春树为《' + title + '》的导言作者。')
}

englishSelection('rashomon-rubin', 'Rashōmon and Seventeen Other Stories', '2006', 'https://iucat.iu.edu/iui/10776110', [
  [selected(17), 'Rashōmon', 'Contents · World in decay'], [card(179), 'In a bamboo grove', 'Contents · World in decay'],
  ['work:catalog:akutagawa', 'Nose', 'Contents · World in decay'], [card(92), 'Spider thread', 'Contents · World in decay'],
  [selected(4), 'Hell screen', 'Contents · World in decay'], [card(116), 'O-gin', 'Contents · Under the sword'],
  [card(174), 'Horse legs', 'Contents · Under the sword'],
], true)
englishSelection('penguin-japan', 'The Penguin Book of Japanese Short Stories', '2018', nii('BB26828691'), [
  [card(794), 'Sanshirō', '収録内容 3，Jay Rubin 译'],
  [card(45209), 'The last testament of Okitsu Yagoemon', '収録内容 4，Richard Bowring 译'],
  [selected(4), 'Hell screen', '収録内容 22，Jay Rubin 译'],
], false)

const [stevenson] = person('stevenson', '罗伯特·路易斯·史蒂文森', 'Robert Louis Stevenson')
cite(card(1743), stevenson, '人物书写', 'ee-light', '書誌事項副题及注记 Original title',
  '《光と風と夢》的英译本副标题明示作品对 Robert Louis Stevenson 生平与内心的诠释。')
cite(card(323), 'school:japan-naturalism', '先驱', 'ee-gyuniku', '著者プロフィール，提到《牛肉と馬鈴薯》和《春の鳥》处',
  '新潮社作者小传将《牛肉と馬鈴薯》列为当时被视为自然主义文学先驱的作品之一。')
cite(person('ozaki', '尾崎红叶', '尾崎紅葉 · Ozaki Kōyō')[0], 'author:catalog:research_15', '师承', 'ee-kyoka-4',
  '著作者プロフィール，泉鏡花条，明治 24 年处', '筑摩书房的泉镜花小传记载他于明治二十四年（1891）进入尾崎红叶门下。')
cite(person('nakarai', '半井桃水', 'Nakarai Tōsui')[0], 'author:aozora-64', '师承', 'ee-ichiyo',
  '著者プロフィール，樋口一葉条，1891 年处', '新潮社的樋口一叶小传明记她在 1891 年师从半井桃水。')
