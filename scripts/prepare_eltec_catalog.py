"""Extract metadata only from the pinned ELTeC releases."""
import argparse
import csv
import json
from pathlib import Path
import re
import subprocess
from urllib.parse import quote, urlparse
from xml.etree import ElementTree as ET

RELEASES = {
    "fra": ("fr", "1ae88332c6b06a988c8806d53cd88bcc151360eb"),
    "deu": ("de", "08977acb04a401f28484a32784c259b1d4efcf3a"),
    "eng": ("en", "da9908779a0523b8716f4d110b33ba5423a49634"),
    "por": ("pt", "62d63f4a0b3358e62b99b5bce060d6654c04a50c"),
    "rom": ("ro", "d88f336cbe1606d804621f8c7a5d5eb7b1e3176d"),
    "hun": ("hu", "0861d2bc3c9b9de4397cc2f272c20e29d6dc6691"),
}
NS = {"t": "http://www.tei-c.org/ns/1.0"}
XML = "{http://www.w3.org/XML/1998/namespace}"
LICENSE = "https://creativecommons.org/licenses/by/4.0/"
COLLECTION = "https://github.com/COST-ELTeC/ELTeC-"
APP = Path(__file__).resolve().parents[1] / "app/literature/atlas"

def value(element):
    return " ".join("".join(element.itertext()).split()) if element is not None else ""

def refs(element):
    urls = []
    for ref in element.findall("t:ref", NS):
        url = ref.get("target", "").replace(" ", "")
        if re.fullmatch(r"textgrid:[\w.%-]+", url):
            url = "https://textgridrep.org/browse/" + url.removeprefix("textgrid:")
        if url.startswith("http://"):
            url = "https://" + url[7:]
        if urlparse(url).scheme == "https" and urlparse(url).hostname:
            urls.append(url)
    return sorted(set(urls))

def bibliography(element):
    if any(re.search(r"guess|uncertain|unverified|conject", c.text or "", re.I)
           for c in element.iter(ET.Comment)):
        return None
    result = {key: value(element.find("t:" + key, NS))
              for key in ("title", "publisher", "pubPlace", "date")}
    date = element.find("t:date", NS)
    if date is not None and not result["date"]:
        result["date"] = date.get("when", "")
    if re.search(r"\?|unknown|inconnu|unbekannt|approx", " ".join(result.values()), re.I):
        return None
    # English first-edition records often encode the imprint as Place: Publisher.
    imprint = re.fullmatch(r"([\w .'-]{2,35})\s*:\s*(.{2,})", result["publisher"])
    if imprint and not result["pubPlace"]:
        result["pubPlace"], result["publisher"] = imprint.groups()
    result["refs"] = refs(element)
    return result

def dump(path, rows, check):
    data = "[\n" + ",\n".join("  " + json.dumps(row, ensure_ascii=False, separators=(",", ":")) for row in rows) + "\n]\n"
    if check:
        if path.read_text() != data:
            raise SystemExit(f"Differs from pinned source: {path}")
    else:
        path.write_text(data)

def extract(root, code, check):
    language, revision = RELEASES[code]
    if subprocess.check_output(["git", "-C", str(root), "rev-parse", "HEAD"], text=True).strip() != revision:
        raise ValueError("Unexpected ELTeC revision")
    rows, excluded = {}, []
    authority_names = {}
    seen_works = set()
    for file in sorted([*root.glob("level1/*.xml"), *root.glob("level0/*.xml")]):
        header_xml = file.read_text(encoding="utf-8").split("</teiHeader>", 1)[0] + "</teiHeader></TEI>"
        parser = ET.XMLParser(target=ET.TreeBuilder(insert_comments=True))
        root_node = ET.fromstring(header_xml, parser=parser)
        header = root_node.find("t:teiHeader/t:fileDesc", NS)
        title = re.sub(r"\s*:\s*(?:édition|ELTeC).*ELTeC\s*$|\s*:\s*ELTeC.*$", "", value(header.find("t:titleStmt/t:title", NS)), flags=re.I)
        authors = header.findall("t:titleStmt/t:author", NS)
        ident = root_node.get(XML + "id")
        license_node = header.find("t:publicationStmt/t:availability/t:licence", NS)
        if license_node is None or license_node.get("target") != LICENSE:
            raise ValueError(f"No release license at {ident}")
        if not ident or not title or len(authors) != 1 or not value(authors[0]) or root_node.get(XML + "lang") != language:
            excluded.append(ident or file.name)
            continue
        author = authors[0]
        author_name = value(author)
        author_ref = author.get("ref", "")
        authority = next((f"{scheme}:{key}" for scheme, key in re.findall(
            r"(viaf|gnd|wikidata)[:/](Q?\d+X?)", author_ref, flags=re.I)), "")
        if code == "fra" and ident in {"FRA02001", "FRA06801"}:
            excluded.append(ident)
            continue
        # Correct crossed authority numbers against independent author records.
        if code == "deu":
            if ident == "DEU022":
                authority = "gnd:118504185"
            if authority == "gnd:118692577" and author_name.startswith("Raabe, Wilhelm"):
                authority = "gnd:118597442"
            if ident in {"DEU004", "DEU006", "DEU026", "DEU034", "DEU084"}:
                excluded.append(ident)
                continue
        if code in ("por", "rom", "hun"):
            first = header.find("t:sourceDesc/t:bibl[@type='firstEdition']", NS)
            if first is not None and value(first.find("t:title", NS)):
                title = value(first.find("t:title", NS))
            # Keep one named work per clear title/author pairing; hold multi-
            # volume records until membership can be checked against the print.
            if re.search(r"(?:\bvol(?:ume)?[. ]+|partea? |tomul )\s*(?:[ivx]+|[0-9]+)\b", title, re.I):
                excluded.append(ident)
                continue
            normalized_name = author_name.casefold().strip()
            if not authority and re.search(r"\(\d{4}-\d{4}\)", author_name):
                # Fully specified TEI name and lifespan, scoped to this release.
                authority = f"{code}:" + normalized_name
            signature = (authority, re.sub(r"[^\w]+", "", title.casefold()))
            if signature in seen_works:
                excluded.append(ident)
                continue
            seen_works.add(signature)
        if not authority:
            # Names without an identifier are held for author reconciliation.
            excluded.append(ident)
            continue
        short_name = re.sub(r"\s*\(\d{3,4}[^)]*\)\.?$", "", author_name)
        if authority in authority_names and authority_names[authority] != short_name:
            if code in ("por", "rom", "hun"):
                excluded.append(ident)
                continue
            raise ValueError(f"Conflicting author identity: {ident} {authority}")
        authority_names[authority] = short_name
        records = {}
        for element in header.findall("t:sourceDesc/t:bibl", NS):
            kind = element.get("type")
            if kind in ("digitalSource", "printSource", "firstEdition") and kind not in records:
                record = bibliography(element)
                if record:
                    records[kind] = record
        href = COLLECTION + code + "/blob/" + revision + "/" + quote(file.relative_to(root).as_posix())
        if ident in rows:
            raise ValueError(f"Repeated document ID: {ident}")
        publication = header.find("t:publicationStmt", NS)
        rows[ident] = dict(id=ident, language=language, title=title, author=short_name if code != "fra" else author_name, authority=authority,
                           url=href, revision=revision, publisher=value(publication.find("t:publisher", NS)),
                           distributor=value(publication.find("t:distributor", NS)), records=records)
    selected = sorted(rows)
    if code == "eng":
        # Preserve explicit crosswalk and smoke-test cases, then sample the
        # full publication span evenly rather than only the early decades.
        anchors = {"ENG18630", "ENG18652", "ENG18900", "ENG19080", "ENG19192"}
        candidates = sorted(set(rows) - anchors - {"ENG18910"})
        size = 61 - len(anchors)
        selected = sorted(anchors | {candidates[i * (len(candidates) - 1) // (size - 1)] for i in range(size)})
        print(f"{len(candidates) - size + 1} English records reserved for a future batch")
    if code == "hun":
        # Spread the sample across years and authors of the source corpus.
        by_author = {}
        for key in sorted(rows, key=lambda key: (rows[key]["records"].get("firstEdition", {}).get("date", ""), key)):
            book = rows[key]
            year = book["records"].get("firstEdition", {}).get("date", "")
            if re.fullmatch(r"(?:18|19)\d{2}", year):
                by_author.setdefault(book["authority"], key)
        candidates = list(by_author.values())
        size = 24
        if len(candidates) < size:
            raise ValueError("Too few dated Hungarian originals for the planned sample")
        selected = sorted(candidates[i * (len(candidates)-1) // (size-1)] for i in range(size))
    dump(APP / f"eltec-{code}.json", [rows[key] for key in selected], check)
    if code == "fra":
        translations = {}
        indexed_editions = set()
        tsv = root / "ELTeC-fra_translations.tsv"
        for line, row in enumerate(csv.DictReader(tsv.open(encoding="utf-8"), delimiter="\t"), 2):
            match = re.fullmatch(r"https?://(?:www\.)?worldcat\.org/oclc/(\d+)/?", row["tr-url"].strip())
            year = row["tr-year"].strip()
            language = row["tr-lang"].strip()
            ident = row["xmlid"]
            if (not match or ident not in rows or not re.fullmatch(r"\d{4}", year)
                    or not re.fullmatch(r"[a-z]{2,3}", language)
                    or language in ("fra", "fre") or not row["firsted-yr"].strip().isdigit()
                    or int(year) < int(row["firsted-yr"])):
                continue
            language = {"jap":"jpn","ger":"deu","zh":"chi","dut":"nld","per":"fas","gre":"ell","alb":"sqi","ice":"isl"}.get(language,language)
            key = (ident, language, year)
            if language in ("ang", "enm", "fiu", "tut") or key in indexed_editions:
                continue
            indexed_editions.add(key)
            oclc = match[1]
            if oclc in translations:
                raise ValueError(f"Repeated OCLC: {oclc}")
            translations[oclc] = [ident, oclc, language, year, line]
        dump(APP / "eltec-fra-translations.json", list(translations.values()), check)
        print(f"{len(translations)} dated translation edition records")
    print(f"{code}: {len(selected)} selected, {len(rows)} eligible, {len(excluded)} held ({', '.join(excluded)})")

if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("clone", type=Path)
    parser.add_argument("code", choices=RELEASES)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    extract(args.clone, args.code, args.check)
