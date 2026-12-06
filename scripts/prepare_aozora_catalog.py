"""Extract the reviewed public cards from Aozora's UTF-8 extended catalog ZIP."""
import csv
import io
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

with zipfile.ZipFile(sys.argv[1]) as archive:
    with archive.open("list_person_all_extended_utf8.csv") as raw:
        grouped = defaultdict(list)
        for row in csv.DictReader(io.TextIOWrapper(raw, encoding="utf-8-sig")):
            grouped[int(row["作品ID"])].append(row)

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
    cards.append(dict(card=int(number), work="work:" + work, name=name, language=language,
                      title=first["作品名"], reading=first["作品名読み"], original=first["原題"],
                      url=first["図書カードURL"], revised=first["最終更新日"],
                      baseTitle=first["底本名1"], basePublisher=first["底本出版社名1"],
                      roles=sorted(roles)))
path = Path(__file__).resolve().parents[1] / "app/literature/atlas/aozora-cards.json"
# A line per card keeps card-level review and subsequent updates small.
output = "[\n" + ",\n".join("  " + json.dumps(c, ensure_ascii=False) for c in cards) + "\n]\n"
if "--check" in sys.argv[2:]:
    if path.read_text() != output:
        raise SystemExit("Selected source fields changed; review the card diff.")
else:
    path.write_text(output)
print(len(cards), "reviewed catalog cards")
