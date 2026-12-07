# 文学星图原作语种盘点与扩容验收

基线为已合并的 main `e96077ed623f2aa566d43ed3cbfe24860b768b38`，含 **1,140 部原作、7,573 条去重事实关系**。独立内容分支为 **1,671 部原作、10,383 条去重事实关系**，净增 **531 部原作、2,810 条关系**。同期增加 270 个译本、815 个版本、654 项来源。原作、译本和版本各按本图的实体类型分别计数。新版共有 413 个译本、3,550 个版本、2,264 项来源。具有创作或传统署名的作者节点为 786，具名译者节点为 130，重叠 3 个。人物节点按图内已归并的身份统计，仍可能有待对照的跨目录别名。

## 按原作语种盘点

「有译介定位」按原作 ID 去重，只数明确挂接的译本、译介版本书目。统计包含版本目录，具名译者覆盖以对应边另计。「原作待核」表示语言字段未确定。

| 原作语种 | main 原作 | 内容分支原作 | main 有译介定位 | 内容分支有译介定位 |
|---|---:|---:|---:|---:|
| 西班牙语 | 394 | 394 | 1 | 1 |
| 日语 | 183 | 183 | 1 | 1 |
| 英语 | 151 | 160 | 76 | 76 |
| 中文 | 136 | 136 | 16 | 16 |
| 德语 | 126 | 126 | 29 | 29 |
| 法语 | 118 | 118 | 75 | 80 |
| 古希腊语 | 1 | 155 | 1 | 84 |
| 巴利语 | 1 | 105 | 1 | 99 |
| 葡萄牙语 | 0 | 94 | 0 | 0 |
| 罗马尼亚语 | 0 | 81 | 0 | 0 |
| 匈牙利语 | 0 | 24 | 0 | 0 |
| 梵语 | 1 | 19 | 1 | 2 |
| 俄语 | 4 | 30 | 0 | 28 |
| 阿拉伯语 | 2 | 5 | 1 | 4 |
| 韩语 | 2 | 15 | 0 | 14 |
| 希伯来语 | 1 | 3 | 0 | 3 |
| 意第绪语 | 0 | 2 | 0 | 2 |
| 乌尔都语 | 2 | 2 | 0 | 0 |
| 印地语 | 1 | 1 | 0 | 0 |
| 犹太阿拉伯语 | 1 | 1 | 1 | 1 |
| 原作语种待核 | 16 | 17 | 0 | 1 |
| **合计** | **1,140** | **1,671** | | |

- **西语 394 部分布为拉美 392、西班牙 2、地区待核 0**。原图已有 390 部标为拉美，另外四部逐项对照书目和作者文学语境。《堂吉诃德》《贝尔纳达·阿尔瓦之家》归西班牙，《虚构集》《百年孤独》归拉美。《贝尔纳达·阿尔瓦之家》首版在布宜诺斯艾利斯，报告的地区字段描述文学语境。既有覆盖集中于阿根廷、古巴、墨西哥的 237 部 conha19 小说和 139 首横跨 14 个出生地区的 DISCO 十四行诗，另有短篇集、叙事诗、传统故事集等。二十世纪其他地区和具名外译仍薄。 [《堂吉诃德》馆藏](https://www.bne.es/es/colecciones/cervantes/ingenioso-hidalgo-don-quixote-mancha) · [洛尔迦文学档案](https://www.bne.es/es/autores/garcia-lorca-federico) · [阿根廷国家图书馆博尔赫斯记录](https://www.bn.gov.ar/agenda-cultural/borges-libros-y-lecturas) · [诺贝尔档案的加西亚·马尔克斯条目](https://www.nobelprize.org/prizes/literature/1982/marquez/facts/)
- **中文 136 部**。包括古典诗词、戏曲、文言小说与笔记、明清白话长短篇和近现代小说、散文诗。主分支有 16 部挂明确译本，包括鲁迅作品的多个日译。晚近诗歌、当代小说、外语接受及不同语言的具名译本仍有缺口。本批没有增加中文或西语原作。
- **古希腊语 155 部**。新增戏剧、史诗、诗歌、演说、史学及哲学。代表路径包括《伊利亚特》Murray 英译和《伯罗奔尼撒战争史》Crawley 英译、Wahrmund 德译、Zévort 法译、Haase 拉丁译本。大部分译介版本仍是英译，同一作品其他语种需独立核对。
- **巴利语 105 部，梵语 19 部**。巴利按稳定经号收录六个经集中的 98 篇，另有旧《法句经》。英语 Sujato 直译和 Sabbamitta 以英译为主要参照的德译有分开的边。梵语新增诗学、戏剧理论、叙事、史诗及哲学。Cowell《佛所行赞》电子校注的范围仅至前十四章，并登记 Johnston 补入的段落。梵语的多语接受和巴利其他直接译本仍少。
- **阿拉伯语 5 部**。新增马阿里《宽恕书》、哈里里的玛卡梅和贾乌巴里轶事文献的具名英译。已有《一千零一夜》《开罗三部曲》。现代诗歌、安达卢斯与北非文学、非英语译介仍薄。**犹太多语传统**分列现代希伯来语小说与短篇、意第绪语小说与回忆录、犹太阿拉伯语《迷途指津》与其希伯来语译本。
- **俄语 30 部**。原有《奥涅金》新增 Spalding 英译，另收《上尉的女儿》《死魂灵》与单首《纪念碑》及具名英译。另补《樱桃园》神西清日译。后续可补独立诗集与更多译入语种。**韩语 15 部**。旧《春香传》连到 Allen 的英语译述及其选集，新收古典《洪吉童传》与近现代诗集《金达莱花》《天空、风、星星和诗》。许筠的署名标为传统归属，Allen 路径不推定特定韩文底本。
- **《九云梦》单一作品身份**。韩国文学翻译院记录韩文与汉文均有传本，俄译书目明确标注译自韩语。原初写作语种保留待核，按同一作品登记 1961 年双人俄译、1975 年洪相圭日译和 2019 年 Fenkl 英译。日期、版本和译者有档案，未推定韩文与汉文传本的先后。 [原作档案](https://library.ltikorea.or.kr/originalworks/100391) · [俄译](https://library.ltikorea.or.kr/translatedbooks/414250) · [日译](https://ndlsearch.ndl.go.jp/books/R100000002-I000001271818) · [英译](https://library.ltikorea.or.kr/translatedbooks/27390)
- **英语、法语与其他语种**。济慈 1820 年诗集及八首独立诗分别著录，维持 1820 版、1909 校注本及 Gutenberg 电子本关系。法语五个既有流派各补其代表作英语译本，阿波利奈尔诗集的法英合印版与 Revell 英译分别编码。葡、罗、匈批次为原文小说和书目关系，已有它们作为翻译语种的记录，本批没有宣称新小说的外译覆盖。日、德、乌尔都、印地及另 16 部待核作品维持上述基线。
- **日语与德语**。日语既有《源氏物语》等古典叙事，以及近现代短篇和小说；青空文库的外语作品日译单独计作译本，未增日语原作数。当前狭义直连译介统计主要代表少数可定位的日语原作外译，日译入边更丰富。德语原作主要覆盖 ELTeC 十九世纪至二十世纪初小说和一批既有经典，已有 29 部连具名日译等译本，现代诗歌、戏剧及日语之外的译介仍少。

## 新增事实的类型

以「起点、关系类型、终点」去重。另有 8 条补充出处、82 条编者导读与主题对读、189 条待核记录、0 条合成记录，均不进入 10,383 条。新批共新增 2,810 条合格关系，旧合格关系删除为 0。

| 类型 | 新增 |
|---|---:|
| 创作、传统署名及选编署名 | 429 |
| 具名译者署名 | 277 |
| 译本对应原作 | 244 |
| 参考或中介译本 | 26 |
| 单篇结集关系 | 106 |
| 版本收录、数字化及纸本依据 | 1,005 |
| 出版机构、发行机构及出版地 | 723 |

## 固定书目、许可与复验

| 来源 | 版本 | 本批采用 |
|---|---|---|
| Perseus Digital Library CTS | [`cc8a039`](https://github.com/PerseusDL/canonical-greekLit/tree/cc8a039fd0cecbf2d03738b8bf013f0335595303) · [CC BY-SA 4.0](https://github.com/PerseusDL/canonical-greekLit/blob/cc8a039fd0cecbf2d03738b8bf013f0335595303/license.md) | 固定古希腊作品、作者组、原文版本与文献明示的译者。样本按作者组轮取，每组最多八条。排除残篇标签、同组同名和不明来源。仅投影每部作品的一个原文见证，每种外语最多一个具名译介版本。|
| SuttaCentral Bilara | [`7a22a3a`](https://github.com/suttacentral/bilara-data/tree/7a22a3a7a610be631b2e4fed1caf08867138c74d) · [CC0](https://github.com/suttacentral/bilara-data/blob/7a22a3a7a610be631b2e4fed1caf08867138c74d/LICENSE.md) | 只保留题名、标准经号和目录层级、项目出版记录及具名翻译事实。排除范围号和同组同题。德译仅在出版说明可追到英译且有独立版本文件时加入。|
| SARIT | [`1eac9ee`](https://github.com/sarit/SARIT-corpus/tree/1eac9ee0b055c8d11147edac4a75c76008ccc363) | 逐文件确认梵语正文标记和 CC BY-SA 3.0 或 4.0，编纂、传统署名、正文作者与注释者分开。两条缺可解析的文件级许可暂缓。快照各行遵循其来源许可。|
| ELTeC-por、rom、hun | [葡语 v2.0.0](https://github.com/COST-ELTeC/ELTeC-por/tree/62d63f4a0b3358e62b99b5bce060d6654c04a50c) · [罗语 v0.9.0](https://github.com/COST-ELTeC/ELTeC-rom/tree/d88f336cbe1606d804621f8c7a5d5eb7b1e3176d) · [匈语 v2.0.0](https://github.com/COST-ELTeC/ELTeC-hun/tree/0861d2bc3c9b9de4397cc2f272c20e29d6dc6691) | CC BY 4.0 TEI 书目头。核对作品 ID、作者号或同源完整姓名和生卒年。略去角色冲突、可疑分卷及重复条目。匈语按准确首版年份抽取 24 位不同作者。|
| 单件馆藏与出版社 | [韩国文学翻译院](https://library.ltikorea.or.kr/translatedbooks/22459) · [Korea Journal](https://www.kci.go.kr/kciportal/landing/article.kci?arti_id=ART002571489) · [NYU Press 文库](https://nyupress.org/series/library-of-arabic-literature/) · [Agnon House](https://agnonhouse.org.il/translations/) · [Yiddish Book Center](https://www.yiddishbookcenter.org/collections) · [Gutenberg 目录使用说明](https://www.gutenberg.org/ebooks/offline_catalogs.html) | 公共书目字段。保留题名页、条目号、ISBN、翻译说明或具体篇名定位。受限书目所对应的正文未复制。|

原作报告用 `node scripts/report_literature_coverage.mjs <基线工作树>` 输出两版对照。也可单独运行当前版。重新提取六份快照时使用固定提交的本地副本。

```sh
python scripts/prepare_eltec_catalog.py <ELTeC-por> por --check
python scripts/prepare_eltec_catalog.py <ELTeC-rom> rom --check
python scripts/prepare_eltec_catalog.py <ELTeC-hun> hun --check
python scripts/prepare_perseus_atlas_catalog.py <Perseus> --check
python scripts/prepare_bilara_atlas_catalog.py <Bilara> --check
python scripts/prepare_sarit_atlas_catalog.py <SARIT> --check
node scripts/verify_star_domain.mjs
node scripts/prepare-literature.mjs
ATLAS_BASE=http://127.0.0.1:5210 CHROMIUM_PATH=<Chromium> python scripts/verify_literature_stars.py
```

Perseus 最小工作树需 `data/*/__cts__.xml` 与 `data/*/*/__cts__.xml`。Bilara 最小工作树需 `_publication.json` 和对应的根本题名文件，翻译文件路径可直接从固定 Git 树复算。其余脚本只提取书目头，快照均不包含正文。

本批没有修改银河图组件、样式、查询索引、控件或页面入口。测试沿用 `/literature#stars`，覆盖全景零连线、点主星只显示关联航线、泰戈尔—《吉檀迦利》英译—叶芝的旧路径、研习深链接与无 WebGL 的移动列表，再通过原有搜索和路径控件打开《奥涅金》英译、在移动列表查看《金达莱花》英译及出版社出处和《九云梦》韩文底本至俄译链。


## 俄韩定额补充

相对 PR #100 先前通过 CI 的 `4e571e3`，净增俄语 23、韩语 10 部原作、135 条可追溯去重关系，未删除旧事实关系。俄语补诗歌、诗体戏剧、戏剧、短中篇、长篇和散文集。韩语补《沈清传》古典叙事、《翅膀》等近现代小说及《死亡自传》当代诗集。以原作 ID 计，《猎人笔记》不因分卷加计，普希金《先知》《黑披巾》分别是独立诗篇，共用已登记的 Panin 选集电子版本。《九云梦》继续作为原初语种待核作品，韩、汉文传本与译本均未重复计为原作。

抽查路径为普希金《黑桃皇后》→ H. Twitchell 英译及 Gutenberg #23058，和《沈清传》→ 洪鍾宇《Le Bois sec refleuri》法语译述。后者分别核对注明韩语的作品条目与列具名译者的书目。俄语书目来自可重用 Gutenberg 目录及电子本题名页或选集目录。韩语只录馆藏和出版社的题名、署名、语种、ISBN 等书目字段。 [Gutenberg #23058](https://www.gutenberg.org/ebooks/23058) · [Panin 选集目录](https://www.gutenberg.org/files/54991/54991-h/54991-h.htm) · [《沈清传》韩语书目](https://library.ltikorea.or.kr/translatedbooks/699) · [LTI Korea 法语译述](https://library.ltikorea.or.kr/themes/413121)
