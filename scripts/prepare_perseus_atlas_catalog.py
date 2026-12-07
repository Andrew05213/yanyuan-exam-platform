"""Freeze CTS titles, textgroups and clearly labelled version witnesses."""
import argparse
from collections import Counter
import re
import subprocess
import unicodedata
from pathlib import Path
from xml.etree import ElementTree as ET

from prepare_eltec_catalog import APP, dump, value

REV = "cc8a039fd0cecbf2d03738b8bf013f0335595303"
CTS = {"c": "http://chs.harvard.edu/xmlns/cts"}
XML_LANG = "{http://www.w3.org/XML/1998/namespace}lang"
LANGUAGES = {"eng":"en", "fre":"fr", "fra":"fr", "ger":"de", "deu":"de", "lat":"la"}
UR = "urn:cts:greekLit:"
TEXTGROUP = re.compile(r"tlg\d{4}")
WORK = re.compile(r"tlg\d{3}[a-z]?")
FRAGMENT = re.compile(r"\b(fragment[sa]?|fragmentum|excerpt[sa]?|testimonia|supplement[sa]?|epitome|dubia)\b", re.I)
ATTRIBUTED = {"Homer", "Hesiod", "Aesop", "Hippocrates"}
ANCHORS = {
 "tlg0001.tlg001","tlg0003.tlg001","tlg0006.tlg003","tlg0012.tlg001","tlg0012.tlg002",
 "tlg0086.tlg034","tlg0011.tlg003","tlg0059.tlg030","tlg0019.tlg004",
}
EXCLUDED_GROUPS = {"New Testament", "Homeric Hymns"}
GENRES = {
 "Euripides":"戏剧", "Sophocles":"戏剧", "Aeschylus":"戏剧", "Aristophanes":"喜剧",
 "Homer":"史诗", "Apollonius Rhodius":"史诗", "Theocritus":"诗歌",
 "Pindar":"颂诗", "Thucydides":"史学", "Herodotus":"史学",
 "Plato":"哲学对话", "Demosthenes":"演说", "Isocrates":"演说",
}
TRANSLATOR = re.compile(
    r"(?<![\w'-])([A-ZÀ-Þ][^\W\d_]*(?:[-’'][^\W\d_]+)?(?: [A-ZÀ-Þ][^\W\d_]*){0,2}), "
    r"([A-ZÀ-Þ][^,;]+?)(?:, Sir)?(?:, \d{4}[-–]\d{4})?, translator\b"
)


def normalized(text):
    return "".join(c for c in unicodedata.normalize("NFKD", text.lower()) if c.isalnum())


def book_witness(node, work, kind):
    urn = node.get("urn", "")
    language = node.get(XML_LANG, "")
    label = value(node.find("c:label", CTS))
    citation = value(node.find("c:description", CTS))
    if (not urn.startswith(work + ".") or node.get("workUrn") != work
            or not re.fullmatch(r"[a-zA-Z0-9][\w-]*", urn.rsplit(".", 1)[-1])
            or not label or not citation or not re.search(r"\b(?:1[456789]|20)\d\d\b", citation)
            or re.search(r"\b(?:unknown|unidentified|uncertain)\b", citation, re.I)):
        return None
    if kind == "edition":
        return dict(id=urn.removeprefix(UR), language="grc", label=label, citation=citation) if language == "grc" else None
    if language not in LANGUAGES:
        return None
    translators = []
    for match in TRANSLATOR.finditer(citation):
        last, first = [part.strip() for part in match.groups()]
        full = re.search(r"\(([^)]+)\)$", first)
        if full:
            first = full[1]
        if len(last) > 1 and len(first) > 1 and not re.search(r"\d|[;:]", first):
            translators.append(f"{first} {last}")
    if not translators:
        return None
    return dict(id=urn.removeprefix(UR), language=LANGUAGES[language], label=label,
                citation=citation, translators=list(dict.fromkeys(translators)))


def rows(clone):
    if subprocess.check_output(["git", "-C", str(clone), "rev-parse", "HEAD"], text=True).strip() != REV:
        raise ValueError("Unexpected Perseus revision")
    result, seen = [], set()
    for group in sorted((clone / "data").iterdir()):
        group_metadata = group / "__cts__.xml"
        if not TEXTGROUP.fullmatch(group.name) or not group_metadata.exists():
            continue
        group_xml = ET.parse(group_metadata).getroot()
        name = value(group_xml.find("c:groupname", CTS))
        if (not name or group_xml.get("urn") != UR + group.name
                or name in EXCLUDED_GROUPS or re.search(r"Anonymous|Anon\.|Miscellaneous|Collectanea", name, re.I)):
            continue
        attributed = name in ATTRIBUTED or group.name == "tlg0548" or bool(re.search(r"pseudo|attribut", name, re.I))
        for filename in sorted(group.glob("*/__cts__.xml")):
            if not WORK.fullmatch(filename.parent.name):
                continue
            root = ET.parse(filename).getroot()
            urn = root.get("urn", "")
            key = group.name + "." + filename.parent.name
            title = value(root.find("c:title", CTS))
            if root.get(XML_LANG) != "grc" or urn != UR + key or root.get("groupUrn") != UR + group.name:
                continue
            if not title or FRAGMENT.search(title) or (group.name, normalized(title)) in seen:
                continue
            editions = [record for node in root.findall("c:edition", CTS)
                        if (record := book_witness(node, urn, "edition"))]
            if not editions:
                continue
            original = next((entry for entry in editions if ".perseus-" in entry["id"]), editions[0])
            translations, languages = [], set()
            for node in root.findall("c:translation", CTS):
                witness = book_witness(node, urn, "translation")
                if witness and witness["language"] not in languages:
                    translations.append(witness)
                    languages.add(witness["language"])
            seen.add((group.name, normalized(title)))
            result.append(dict(id=key, title=title, author=name, authorId=group.name,
                               attributed=attributed, genre=GENRES.get(name), original=original, translations=translations))
    # Round-robin across textgroups, with a small cap on a single author.
    # Prefer editions with named translations for the remaining slots.
    ordered = sorted(result, key=lambda row: (
        row["id"] not in ANCHORS, not row["translations"], row["id"]
    ))
    per_author = Counter()
    balanced = []
    for row in ordered:
        author = row["authorId"]
        if per_author[author] == 8:
            continue
        per_author[author] += 1
        balanced.append(row)
    anchors = [row for row in balanced if row["id"] in ANCHORS]
    queues = {}
    for row in balanced:
        if row["id"] not in ANCHORS:
            queues.setdefault(row["authorId"], []).append(row)
    selected = anchors + [group[i] for i in range(8) for group in queues.values() if len(group) > i]
    return sorted(selected[:155], key=lambda row: row["id"])


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("checkout", type=Path)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    records = rows(args.checkout)
    dump(APP / "perseus-greek.json", records, args.check)
    print(len(records), "Greek works;", sum(len(row["translations"]) for row in records), "named translations")
    print("Translation languages:", dict(Counter(t["language"] for row in records for t in row["translations"])))
