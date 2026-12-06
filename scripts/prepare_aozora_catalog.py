"""Extract the reviewed public cards from Aozora's UTF-8 extended catalog ZIP."""
import csv
import io
import re
import hashlib
import unicodedata
import json
from collections import defaultdict
from pathlib import Path
import sys
import zipfile

# Card-level identity decisions. Several cards may describe different
# translations of one original; a shared title alone never establishes identity.
# Values are original ID, display title and original language.
selection = """
42 catalog:akutagawa 鼻 ja
60 catalog:research_4 地狱变 ja
92 aozora-92 蜘蛛之丝 ja
127 catalog:research_17 罗生门 ja
170 aozora-170 杜子春 ja
179 aozora-179 竹林中 ja
301 catalog:research_5 人间失格 ja
424 aozora-424 柠檬 ja
427 aozora-427 樱树下 ja
429 aozora-429 城のある町にて ja
456 catalog:research_19 银河铁道之夜 ja
530 poe-black-cat 黑猫 en
605 poe-rue-morgue 莫尔格街凶杀案 en
621 aozora-621 名人传 ja
624 aozora-624 山月记 ja
689 aozora-689 山椒大夫 ja
752 aozora-752 坊っちゃん ja
773 soseki:心 心 ja
776 kusamakura 草枕 ja
782 aozora-782 明暗 ja
785 aozora-785 门 ja
794 aozora-794 三四郎 ja
882 poe-usher 厄舍府的倒塌 en
1276 book-of-tea 茶之书 en
1565 aozora-1565 斜阳 ja
1567 aozora-1567 奔跑吧，梅勒斯 ja
1737 aozora-1737 李陵 ja
1746 aozora-1746 后来 ja
1927 aozora-1927 要求特别多的餐厅 ja
2076 poe-rue-morgue 莫尔格街凶杀案 en
2078 catalog:research_13 舞姬 ja
2523 poe-wilson 威廉·威尔逊 en
2524 poe-maelstrom 大漩涡历险记 en
42934 lu-xun-aq 阿Q正传 zh
42935 lu-xun-tomorrow 明天 zh
42936 lu-xun:狂人日记 狂人日记 zh
42937 lu-xun-medicine 药 zh
42938 lu-xun-kong 孔乙己 zh
42939 lu-xun-home 故乡 zh
43022 lu-xun-storm 风波 zh
43411 lu-xun-rabbits 兔和猫 zh
43412 lu-xun-ducks 鸭的喜剧 zh
43413 lu-xun-light 白光 zh
43415 lu-xun-opera 社戏 zh
45245 aozora-45245 高濑舟 ja
56041 aozora-56041 たけくらべ ja
56042 aozora-56042 にごりえ ja
56535 poe-crowd 人群中的人 en
59433 lu-xun-home 故乡 zh
61341 poe-usher 厄舍府的倒塌 en
""".strip().splitlines()


# A1. Use the exact catalog title for Japanese originals.
selection += [
    f"{number} aozora-{number} - ja"
    for number in (
        43014, 73, 122, 56, 174, 176, 35, 116, 67, 64, 69, 68, 38,
        2253, 2256, 2257, 308, 305, 277, 276, 278,
        412, 413, 423, 428, 414, 416,
        466, 462, 1924, 43760, 470,
        1742, 2521, 1738, 1743, 622,
        673, 695, 45224, 1071, 2051, 45244, 2522,
        760, 761, 775, 774, 751, 791,
    )
]
selection += """
1871 poe-pit-and-pendulum 陷阱与钟摆 en
2525 poe-gold-bug 金甲虫 en
56515 poe-assignation 约会 en
56536 poe-devil-belfry 钟楼里的魔鬼 en
42338 poe-purloined-letter 失窃的信 en
2526 poe-premature-burial 过早的埋葬 en
4261 poe-marie-roget 玛丽·罗热疑案 en
43650 lu-xun-happy-family 幸福的家庭 zh
43019 lu-xun-small-incident 一件小事 zh
43020 lu-xun-dragon-boat 端午节 zh
43021 lu-xun-hair 头发的故事 zh
""".strip().splitlines()

# Display aliases verified against the Poe Society chronological index. Keep
# the publisher's 原題 verbatim in the extracted source field.
work_aliases = {
    1871: "The Pit and the Pendulum",
    2525: "The Gold-Bug",
    56515: "The Assignation",
    56536: "The Devil in the Belfry",
    42338: "The Purloined Letter",
    2526: "The Premature Burial",
    4261: "The Mystery of Marie Roget",
}

with zipfile.ZipFile(sys.argv[1]) as archive:
    with archive.open("list_person_all_extended_utf8.csv") as raw:
        grouped = defaultdict(list)
        for row in csv.DictReader(io.TextIOWrapper(raw, encoding="utf-8-sig")):
            grouped[int(row["作品ID"])].append(row)

# A2 uses established Japanese authors and exact work titles, scoped to
# standalone narrative records. Freeze the local selection in the snapshot.
a2_authors = (35, 38, 40, 50, 81, 121, 129, 879)
selected_ids = {int(line.split()[0]) for line in selection}
def title_key(title):
    return re.sub(r"\s+", "", unicodedata.normalize("NFKC", title))

claimed = {
    (row["人物ID"], title_key(row["作品名"]))
    for number in selected_ids for row in grouped[number] if row["役割フラグ"] == "著者"
}
excluded = {"武蔵野", "高野聖", "風野又三郎", "初稿", "草稿"}
remaining = dict.fromkeys(a2_authors, 10)
for number, rows in grouped.items():
    if number in selected_ids or len(rows) != 1:
        continue
    row = rows[0]
    author = int(row["人物ID"])
    title = row["作品名"]
    identity = (row["人物ID"], title_key(title))
    if not remaining.get(author) or identity in claimed or any(term in title for term in excluded):
        continue
    if (row["役割フラグ"] != "著者" or row["副題"] or row["原題"] or
            row["文字遣い種別"] != "新字新仮名" or row["分類番号"].strip() not in ("NDC 913", "NDC K913")):
        continue
    remaining[author] -= 1
    claimed.add(identity)
    selection.append(f"{number} aozora-{number} - ja")
if any(remaining.values()):
    raise ValueError(f"A2 selection incomplete: {remaining}")

# A3 contains complete original titles on catalog cards, with one selected
# translation per new work. Existing originals use their public IDs.
a3_translations = {
    "de": {
        1758: (55962, 55963, 55964, 55891, 55965, 55966, 55967, 55968, 55969,
               55970, 55971, 55937, 55976, 55977, 55972, 55973, 55974, 55975, 55978),
        1235: (47212, 46343, 47213, 49859, 49860, 49861, 49862, 49864, 49865, 49866),
    },
    "fr": {
        903: (43837, 46405, 43651, 43652, 43866, 42197, 43555),
        338: (2289,), 1850: (57353,), 1156: (50658,),
    },
    "en": {
        1044: (57302,), 905: (52676, 48219), 9: (8, 50712, 61394, 55882, 54915, 50711, 55881,
                   226, 3392, 3394, 43056, 43522, 45340, 43497, 43028, 43498, 43523, 42929, 43524, 535),
        1393: (57320,), 1238: (46347,), 97: (46342, 536, 532, 4828), 1090: (42307,),
        1699: (56839, 57443, 58044, 57858, 57342, 57254, 57341, 57474, 57255),
        1045: (4881,), 1767: (56027,), 1066: (57340, 57401, 56034),
        1123: (59724, 59725, 43496, 59726, 42940, 42932, 43018, 59727, 59728,
               42930, 59731, 59732, 42931, 59729, 59730),
        332: (2232, 2233),
    },
}
prior_work = {
    49862: "kafka:城堡 城堡",
    49866: "catalog:world_de-metamorphosis 变形记",
    43555: "aozora-43555 项链",
    55891: "aozora-55891 死于威尼斯",
}
for language, by_author in a3_translations.items():
    for author, ids in by_author.items():
        seen = set()
        ndc = {"de": "943", "fr": "953", "en": "933"}[language]
        for number in ids:
            rows = grouped[number]
            row = next(row for row in rows if row["役割フラグ"] == "著者")
            original = title_key(row["原題"]).casefold()
            if (not original or original in seen or int(row["人物ID"]) != author or row["副題"]
                    or ndc not in row["分類番号"].replace("K", "").split()):
                raise ValueError(f"A3 work identity needs review: {number}")
            seen.add(original)
            work = prior_work.get(number, f"aozora-{number} @original")
            selection.append(f"{number} {work} {language}")

cards = []
for line in selection:
    number, work, name, language = line.split()
    rows = grouped[int(number)]
    first = rows[0]
    roles = []
    for row in rows:
        role = row["役割フラグ"]
        if role not in ("著者", "翻訳者"):
            raise ValueError((number, role))
        roles.append([int(row["人物ID"]), role, row["姓"] + row["名"],
                      " ".join(filter(None, [row["姓ローマ字"], row["名ローマ字"]]))])
    if (language != "ja") != any(role[1] == "翻訳者" for role in roles):
        raise ValueError("Recheck the edition and original language: " + number)
    cards.append(dict(card=int(number), work="work:" + work, name=first["作品名"] if name == "-" else first["原題"].strip() if name == "@original" else name, language=language,
                      title=first["作品名"], reading=first["作品名読み"], original=first["原題"],
                      url=first["図書カードURL"], revised=first["最終更新日"],
                      baseTitle=first["底本名1"], basePublisher=first["底本出版社名1"],
                      roles=sorted(roles)))
    if int(number) in work_aliases:
        cards[-1]["workAlias"] = work_aliases[int(number)]
    base_title = first["底本名1"].strip()
    base_publisher = first["底本出版社名1"].strip()
    base_date = first["底本初版発行年1"].strip()
    base_statement = first["入力に使用した版1"].strip()
    if all((base_title, base_publisher, base_date, base_statement)) and not first["底本名2"]:
        entries = [part.strip() for part in base_publisher.split("、")]
        publisher = next((part for part in entries if not re.search(r"文庫|ライブラリー", part)), "")
        if sum(not re.search(r"文庫|ライブラリー", part) for part in entries) != 1:
            continue
        edition_key = [base_title, base_publisher, base_date, base_statement]
        digest = hashlib.sha256(json.dumps(edition_key, ensure_ascii=False).encode()).hexdigest()[:24]
        cards[-1]["print"] = dict(key=digest, date=base_date, statement=base_statement, publisher=publisher)

if len({card["card"] for card in cards}) != len(cards):
    raise ValueError("Duplicate Aozora card")

path = Path(__file__).resolve().parents[1] / "app/literature/atlas/aozora-cards.json"
# A line per card keeps card-level review and subsequent updates small.
output = "[\n" + ",\n".join("  " + json.dumps(c, ensure_ascii=False) for c in cards) + "\n]\n"
if "--check" in sys.argv[2:]:
    if path.read_text() != output:
        raise SystemExit("Selected source fields changed; review the card diff.")
else:
    path.write_text(output)
print(len(cards), "reviewed catalog cards")
