"""Freeze a cross-regional sample of distinctly titled public-domain sonnets."""
import argparse
from collections import Counter
import csv
import io
import json
from pathlib import Path
import re
import subprocess
import unicodedata
from xml.etree import ElementTree as ET

from prepare_conha_atlas_catalog import APP, NS, value

REV = "b626fefad22b2c8a0ecec8903cb6a465ebadb541"
REGIONS = {"Argentina":"阿根廷", "Bolivia":"玻利维亚", "Chile":"智利", "Colombia":"哥伦比亚",
           "Costa Rica":"哥斯达黎加", "Cuba":"古巴", "Ecuador":"厄瓜多尔", "Guatemala":"危地马拉",
           "Honduras":"洪都拉斯", "México":"墨西哥", "Nicaragua":"尼加拉瓜", "Perú":"秘鲁",
           "República Dominicana":"多米尼加", "Uruguay":"乌拉圭", "Venezuela":"委内瑞拉"}
ANCHORS = {"045n", "694n", "592n", "277n"}  # Martí, Darío, Chocano, Nervo.


def read(clone, path):
    return subprocess.check_output(["git", "-C", str(clone), "show", f"{REV}:{path}"], text=True)


def metadata(clone, path):
    return list(csv.DictReader(io.StringIO(read(clone, path)), delimiter="\t"))


def normalized(s):
    return "".join(c for c in unicodedata.normalize("NFKD", s.casefold()) if c.isalnum())


def convert(clone):
    authors = {row["aid"]: row for row in metadata(clone, "author_metadata.tsv")}
    poems = metadata(clone, "poem_metadata.tsv")
    paths = subprocess.check_output(["git", "-C", str(clone), "ls-tree", "-r", "--name-only", REV, "tei"], text=True)
    files = {Path(path).stem.removeprefix("disco"): path for path in paths.splitlines() if "/per-sonnet/" in path}
    seen, counts, regions, result = set(), Counter(), Counter(), []
    poems.sort(key=lambda row: (row["author_id"] not in ANCHORS, row["poem_id"]))
    for poem in poems:
        author = authors.get(poem["author_id"])
        key = poem["poem_id"]
        title = poem["title"].strip()
        if not author or key not in files or not re.fullmatch(r"\d{3}[a-z]_\d{4}", key):
            continue
        country = author["country-birth"]
        death = author["death"]
        if country not in REGIONS or not death.isdigit() or int(death) > 1945:
            continue
        if author["estimate"] != "0" or author["vf_validation"] != "high" or not author["viafid"].isdigit():
            continue
        if counts[author["viafid"]] >= 5 or regions[country] >= 15:
            continue
        if len(title) < 4 or re.fullmatch(r"(?i)(sonetos?\b.*|[ivxlcdm]+[. ]*|\d+.*|sin título)", title):
            continue
        incipit = normalized(poem["incipit"])
        signature = (author["viafid"], normalized(title))
        if not incipit or incipit in seen or signature in seen:
            continue
        source = files[key]
        head = read(clone, source).split("</teiHeader>", 1)[0] + "</teiHeader></TEI>"
        header = ET.fromstring(head).find("t:teiHeader", NS)
        title_stmt = header.find("t:fileDesc/t:titleStmt", NS)
        credit = value(title_stmt.find("t:author", NS))
        if (not credit or normalized(value(title_stmt.find("t:title", NS))) != normalized(title)
                or header.find('.//t:language[@ident="es"]', NS) is None
                or header.find('.//t:availability[@status="free"]', NS) is None):
            continue
        seen.update((signature, incipit))
        counts[author["viafid"]] += 1
        regions[country] += 1
        result.append(dict(id=key, author=author["author"], viaf=author["viafid"], aid=author["aid"],
                           title=title, region=REGIONS[country], path=source))
    return result


if __name__ == "__main__":
    cli = argparse.ArgumentParser()
    cli.add_argument("checkout", type=Path)
    cli.add_argument("--check", action="store_true")
    args = cli.parse_args()
    path = APP / "disco-sonnets.json"
    rows = convert(args.checkout)
    output = "[\n" + ",\n".join("  " + json.dumps(row, ensure_ascii=False, separators=(",", ":")) for row in rows) + "\n]\n"
    if args.check:
        if path.read_text() != output:
            raise SystemExit("DISCO snapshot changed")
    else:
        path.write_text(output)
    print(len(rows), "selected Latin American sonnets")
