"""Freeze only selected catalog metadata, with distinct works and e-book accessions."""
import argparse
import csv
import json
from pathlib import Path

APP = Path(__file__).resolve().parents[1] / "app/literature/atlas"
# One work per distinct book/text. Catalog roles such as compiler or
# illustrator are never promoted to authorship.
SELECTION = """
7220 zh 古典诗集 竹斋集 王冕
7342 zh 古典诗论 诗品 钟嵘
7420 zh 文言小品 幽梦影 张潮
23817 zh 文言志怪 阅微草堂笔记 纪昀
23818 zh 白话长篇 镜花缘 李汝珍
23822 zh 古典文论 文心雕龙 刘勰
23827 zh 白话长篇 糊涂世界 吴趼人
23835 zh 白话长篇 隋唐演义 褚人获
23849 zh 古典戏曲 牡丹亭 汤显祖
23850 zh 白话长篇 老残游记 刘鹗
23863 zh 白话长篇 水浒传 施耐庵
23865 zh 白话小说 恨海 吴趼人
23873 zh 古典诗集 诗经 -
23877 zh 白话长篇 玉娇梨 天花藏主人
23906 zh 古典戏曲 西厢记 王实甫
23907 zh 白话短篇集 无声戏 李渔
23915 zh 文言传奇 虬髯客传 杜光庭
23950 zh 白话长篇 三国演义 罗贯中
23962 zh 白话长篇 西游记 吴承恩
23983 zh 现代小说 断鸿零雁记 苏曼殊
24004 zh 古典戏曲 窦娥冤 关汉卿
24028 zh 古典词集 东坡乐府 苏轼
24032 zh 白话长篇 儒林外史 吴敬梓
24041 zh 古典辞赋 洛神赋 曹植
24042 zh 现代短篇集 彷徨 鲁迅
24047 zh 文言笔记 世说新语 刘义庆
24051 zh 文言传奇 李娃传 白行简
24060 zh 古典诗集 李太白集 李白
24099 zh 白话长篇 二十年目睹之怪现状 吴趼人
24110 zh 现代散文集 欧游杂记 朱自清
24112 zh 古典词论 人间词话 王国维
24141 zh 白话短篇集 警世通言 冯梦龙
24239 zh 白话短篇集 醒世恒言 冯梦龙
24264 zh 白话长篇 红楼梦 曹雪芹
25192 zh 文言笔记 浮生六记 沈复
25194 zh 古典词集 饮水词集 纳兰性德
25228 zh 古典词集 乐章集 柳永
25242 zh 现代散文诗集 野草 鲁迅
25247 zh 古典诗集 李义山诗集 李商隐
25271 zh 现代散文集 朝花夕拾 鲁迅
25362 zh 文言志怪 搜神记 干宝
25367 zh 古典词集 漱玉词 李清照
26729 zh 白话短篇集 二刻拍案惊奇 凌濛初
27166 zh 现代短篇集 呐喊 鲁迅
27582 zh 白话短篇集 喻世明言 冯梦龙
27636 zh 现代短篇集 沉沦 郁达夫
51828 zh 文言短篇集 聊斋志异 蒲松龄
52200 zh 白话长篇 金瓶梅 兰陵笑笑生
52238 zh 文言传奇 枕中记 沈既济
52267 zh 文言传奇 莺莺传 元稹
52275 zh 古典叙事诗 孔雀东南飞 -
57248 zh 白话短篇集 初刻拍案惊奇 凌濛初
13507 es 短篇小说集 - -
14765 es 叙事诗 - -
15066 es 叙事诗 - -
18166 es 小说 - -
21282 es 传统故事集 - -
22899 es 随笔 - -
47650 es 诗集 - -
50341 es 诗集 - -
51569 es 诗集 - -
51627 es 短篇及纪事集 - -
51711 es 诗集 - -
52894 es 诗文集 - -
65689 es 短篇小说集 - -
79589 es 小说 - -
""".strip()

# The display title without the collected-works statement.
SHORT_TITLES = {
    47650: "Prosas profanas", 50341: "Cantos de vida y esperanza",
    51569: "Poema del otoño y otros poemas", 51627: "Cuentos y crónicas",
    51711: "El canto errante", 52894: "Azul…", 18166: "Amistad funesta",
}
REGIONS = {
    "Quiroga": "乌拉圭", "Hernández": "阿根廷", "Martí": "古巴", "Palma": "秘鲁",
    "Rodó": "乌拉圭", "Darío": "尼加拉瓜", "Lugones": "阿根廷", "Larraín": "智利",
}
# These works are traditionally attributed, or have a contested text history.
TRADITIONAL = {23863, 23915, 23950, 23962, 24047, 24264, 25367, 52200}

def convert(catalog):
    rows = {int(row["Text#"]):row for row in csv.DictReader(catalog.open(encoding="utf-8-sig"))}
    selected = []
    for item in SELECTION.splitlines():
        key, language, genre, title, name = item.split()
        number = int(key)
        row = rows[number]
        if row["Type"] != "Text" or row["Language"] != language:
            raise ValueError(f"Unexpected catalog category: {number}")
        original = " ".join(row["Title"].split())
        primary = row["Authors"].split(";")[0].strip()
        if "[" in primary or primary in ("Unknown", "Anonymous", "Various"):
            primary = ""
        region = REGIONS.get(primary.split(",")[0]) if language == "es" else None
        if language == "es" and not region:
            raise ValueError(f"Unreviewed Latin American author: {number} {primary}")
        selected.append(dict(id=number, language=language, genre=genre, region=region,
            title=SHORT_TITLES.get(number, original) if title=="-" else title,
            catalogTitle=original, catalogAuthor=primary, author=name if name!="-" else "",
            issued=row["Issued"], traditional=number in TRADITIONAL))
    return selected

if __name__ == "__main__":
    cli = argparse.ArgumentParser()
    cli.add_argument("catalog", type=Path)
    cli.add_argument("--check", action="store_true")
    args = cli.parse_args()
    rows = convert(args.catalog)
    path = APP / "primary-gutenberg.json"
    result = "[\n" + ",\n".join("  " + json.dumps(row, ensure_ascii=False, separators=(",", ":")) for row in rows) + "\n]\n"
    if args.check:
        if path.read_text() != result:
            raise SystemExit("Selected Gutenberg metadata differs from the checked-in snapshot")
    else:
        path.write_text(result)
    print(len(rows), "selected Gutenberg accessions")
