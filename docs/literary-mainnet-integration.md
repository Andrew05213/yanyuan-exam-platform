# 文学银河图 200 位作家与 600 部原作

> 本页保留原始选读统计。后续增补与同一批 600 部原作的复算见[中日文学往来](literary-exchange.md)。

从 #103 的正文连读版继续，直接在面向 `main` 的 #104 集成。统计可用 `node --experimental-strip-types scripts/report-literary-selection.mjs` 重跑。主网入口是 `/literature#stars`，完整资料仍从词条的「查看完整关系与书目」或「版本与书目证据」进入。

| 验收口径 | #103 | #104 首次验收 | 正文连读收尾 |
| --- | ---: | ---: | ---: |
| 有入选原作的作家 | 86 | 200 | 200 |
| 不重复的有署名原作 | 243 | 600 | 600 |
| 仅有署名的入选原作 | 77 | 296 | 289 |
| 至少一项非署名文学连接的入选原作 | 166 | 304 | 311 |
| 至少两个非署名文学去向的入选原作 | 33 | 50 | 70 |
| 已写来源与正文内链的词条 | 98 | 164 | 200 |
| 词条正文不同跳转方向合计 | 315 | 490 | 583 |
| 主网星位／可查出处的关系 | 610／662 | 1,249／1,299 | 1,251／1,324 |
| 弱连通分量／最大分量星位 | 54／299 | 152／475 | 150／483 |
| 资料层作品记录／去重的可追溯关系 | 1,749／10,572 | 1,764／10,688 | 1,767／10,715 |

主网还显示具名译本、编选者、文学事件等可走访的星位。作家配额来自署名的入选原作。15 部未计入署名配额的作品可单独导航。三岛与拉瓦萨的两套四部曲各计一部，8 个具名分部可读并单列。宫泽童话集与可独立阅读的同名单篇保持不同类型。史料节点中没有可靠署名的传奇不占配额。逐条比对 #103 的 7,645 个实体 ID、10,855 条原始关系记录和 2,330 条出处，集成后均保留。主网关系排除书目版本、地点和出版社，检索、邻接、航线和统计共用这一投影。

311 部有非署名文学连接。其中 245 部可读到译介，105 部可走结集、评论、明确互文、改写等其他联系，206 部的第二种连接仍只有译介。古典语种和独立传统保留各自的阅读分量。按原作语言，西语 138 部／40 位，日语 120 部／18 位，英语 77 部／21 位，中文 53 部／22 位，古希腊语 48 部／22 位，法语 47 部／24 位，德语 41 部／11 位，俄语 31 部／9 位，韩语 13 部／12 位，葡语 12 部／6 位。跨语言作者可出现在多行，地区、体裁和原作年使用资料里可核对的字段，缺项保留为未记。详细分布见复算脚本。

| 阅读群 | 重点入选原作／有非署名连接 |
| --- | --- |
| 拉美文学爆炸 | 加西亚·马尔克斯 7／5，科塔萨尔 5／4，富恩特斯 6／4，略萨 9／7 |
| 拉美相关作家 | 阿斯图里亚斯 3／2，博尔赫斯 7／6，聂鲁达 6／3，米斯特拉尔 4／2 |
| 日本诺奖与战后小说 | 川端康成 8／3，大江健三郎 6／5，三岛由纪夫 7／3 |
| 日本近代小说与童话 | 太宰治 9／3，宫泽贤治 14／8，芥川龙之介 16／6，森鸥外 13／9，夏目漱石 12／5 |

## 从正文进入的实机验收路线

- 日本路线由《要求特别多的餐厅》童话集进入同名单篇。可在童话集分岔去读《鹿舞的由来》，也可从同名单篇沿贝斯特的英译和署名换到《万延元年的足球队》英译，最后回到大江的原作。[国立信息学研究所童话目录](https://ci.nii.ac.jp/ncid/BA45361934) · [宫泽作品英语翻译目录](https://www.kenji-world.net/english/translat/translat.html) · [诺贝尔奖官网的大江专题](https://www.nobelprize.org/prizes/literature/1994/oe/article/)
- 拉美路线由《总统先生》进入翁格尔英译。一本书的前言与导言形成分岔，可经马丁去读《玉米人》，也可沿略萨到《永恒的狂欢》、福楼拜的《包法利夫人》和福楼拜词条。[翁格尔英译署名](https://www.penguinrandomhouse.com/books/667936/mr-president-by-miguel-angel-asturias-a-new-translation-by-david-unger-foreword-by-mario-vargas-llosa-introduction-by-gerald-martin/9780143136385/) · [略萨作品书目](https://www.nobelprize.org/prizes/literature/2010/7939-nota-biobibliografica-2010/)
- 其他有出处的换乘包括太宰治所用的席勒日译、博尔赫斯短篇重读塞万提斯、马尔克斯自述阅读鲁尔福，以及佩登英译连接富恩特斯与基罗加。对应出处嵌在具体段落，编辑并读推荐不计入史实路径。[日本国立国会图书馆参考咨询记录](https://crd.ndl.go.jp/reference/entry/index.php?id=1000034123&page=ref_view) · [法国国家图书馆标题规范](https://catalogue.bnf.fr/ark:/12148/cb12153617r) · [墨西哥文化部鲁尔福专文](https://www.gob.mx/cultura/prensa/juan-rulfo-un-clasico-mexicano-de-la-literatura-universal)

`scripts/verify_literature_stars.py` 从实际路由演练桌面键盘、移动触摸、正文与图同步、历史返回、重载深链、原有研习入口和资料层边界。`scripts/verify_star_domain.mjs` 检查两档配额、作品去重、分部排除、事实路径和全部正文内链的可达性。GitHub CI 使用原有的构建、类型检查及全应用回归。

## 正文连读收尾

200 位作家及 600 部原作的口径保持一致。巴尔扎克以《幻灭》《交际花盛衰记》换下《邦斯舅舅》《乡村教士》两个精选席位，后两部仍留在完整资料中。另有编者不详的《今昔物语集》作为可读的共同原典，以及收入博尔赫斯后记的西译选，两者均未增加署名原作配额。

- 从《罗生门》沿《今昔物语集》的具体卷次分到《鼻》或《竹林中》。经芥川的作品页再入《地狱变》，可以沿罗森贝格的西译选及卷末文字进入博尔赫斯。 [圣保罗大学《罗生门》研究](https://revistas.usp.br/ej/en/article/view/170430) · [九州大学《竹林中》研究](https://doi.org/10.15017/16013) · [阿根廷国立科马韦大学书目](https://kohafacimed.uncoma.edu.ar/cgi-bin/koha/opac-MARCdetail.pl?biblionumber=2658)
- 从《跳房子》第 62 章进入《62：组装模型》，可在拉巴萨的英译与富恩特斯的评论之间分岔。富恩特斯的《老美国佬》再通向被小说再现的比尔斯和其短篇《奇卡莫加》。另一条拉美线从《枯枝败叶》的叙事结构进入《我弥留之际》。 [塞万提斯虚拟图书馆](https://cervantesvirtual.com/portales/rosalia_de_castro/obra-visor/cortazar-para-armar/html/179a6cdb-21f6-4e90-8301-d4fb83eb4c52_2.html) · [富恩特斯评论与具名英译](https://www.ndbooks.com/book/62-a-model-kit/) · [《老美国佬》出版说明](https://us.macmillan.com/books/9780374530525/theoldgringo/) · [剑桥研究指南](https://www.cambridge.org/core/books/abs/cambridge-companion-to-gabriel-garcia-marquez/before-one-hundred-years-of-solitude-the-early-novels/37211F7A3E56DDFC5672B98F30A5F9BE)
- 从《高老头》追伏脱冷可走向《幻灭》或《交际花盛衰记》。从《幻灭》卷首题献又可进入雨果，再循《悲惨世界》走到略萨的评论。 [巴尔扎克故居人物索引](https://www.maisondebalzac.paris.fr/vocabulaire/furne/notices/pere_goriot.htm) · [《幻灭》卷首题献](https://ebalzac.com/edition/38-illusions-perdues/furne)
- 《呐喊》自序说到《药》和《明天》的结尾，可各自翻读；从鲁迅的另一篇小引可换到他介绍的果戈理《死魂灵》。 [《呐喊》原作目录与自序](https://zh.wikisource.org/zh-hans/%E5%90%B6%E5%96%8A) · [鲁迅《死魂灵百图》小引](https://zh.wikisource.org/wiki/%E3%80%8A%E6%AD%BB%E9%AD%82%E9%9D%88%E7%99%BE%E5%9C%96%E3%80%8B%E5%B0%8F%E5%BC%95)

《银河铁道之夜》贝斯特英译、《酒吧长谈》拉巴萨英译等已有译本都补了回原作和换译者作品的正文入口。验收脚本另对四条新增路线逐步点击、重载、返回，并实际选择另一分岔。
