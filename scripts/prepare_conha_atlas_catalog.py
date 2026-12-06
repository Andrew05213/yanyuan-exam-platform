"""Extract book and edition descriptions from conha19's public TEI headers."""
import argparse
import csv
import io
import json
from pathlib import Path
import re
import subprocess
from xml.etree import ElementTree as ET

REV = "d5def0a3b5900fd37172714d1b8b91bfce0a267c"
BASE = "https://github.com/cligs/conha19/blob/" + REV
APP = Path(__file__).resolve().parents[1] / "app/literature/atlas"
NS = {"t": "http://www.tei-c.org/ns/1.0"}
XML_ID = "{http://www.w3.org/XML/1998/namespace}id"
COUNTRIES = {"Argentina":"阿根廷", "Cuba":"古巴", "Mexico":"墨西哥"}
ANCHORS = {"nh0001", "nh0006", "nh0080", "nh0118", "nh0119"}

def value(element):
    return " ".join("".join(element.itertext()).split()) if element is not None else ""

def show(clone, path):
    return subprocess.check_output(["git", "-C", str(clone), "show", REV + ":" + path], text=True)

def select(rows):
    for country, region in COUNTRIES.items():
        ordered = sorted((r for r in rows if r["country"] == country and r["year"].isdigit()),
                         key=lambda r:(int(r["year"]),r["idno"]))
        fixed = [r for r in ordered if r["idno"] in ANCHORS]
        available = [r for r in ordered if r["idno"] not in ANCHORS]
        size = 30 - len(fixed)
        chosen = fixed + [available[i * (len(available) - 1) // (size - 1)] for i in range(size)]
        for row in sorted(chosen, key=lambda r:r["idno"]):
            yield row, region

def convert(clone):
    rows = list(csv.DictReader(io.StringIO(show(clone,"metadata_free.csv"))))
    editions, result = {}, []
    for row, region in select(rows):
        ident = row["idno"]
        path = "tei/" + ident + ".xml"
        header = show(clone,path).split("</fileDesc>",1)[0] + "</fileDesc></teiHeader></TEI>"
        entry = ET.fromstring(header).find("t:teiHeader/t:fileDesc",NS)
        pub = entry.find("t:publicationStmt/t:availability",NS)
        if pub is None or pub.get("status") != "free":
            raise ValueError(f"Not a public-domain TEI entry: {ident}")
        title_stmt = entry.find("t:titleStmt",NS)
        title = value(title_stmt.find('t:title[@type="main"]',NS))
        authors = title_stmt.findall("t:author",NS)
        work = value(title_stmt.find('t:title[@type="idno"]/t:idno[@type="bibacme"]',NS))
        if len(authors)!=1 or not title or not re.fullmatch(r"W\d+",work):
            continue
        name = value(authors[0].find('t:name[@type="full"]',NS))
        author = value(authors[0].find('t:idno[@type="bibacme"]',NS))
        if not name or not re.fullmatch(r"A\d+",author):
            continue
        witnesses = []
        for bib in entry.findall("t:sourceDesc/t:bibl",NS):
            kind = bib.get("type","")
            date = value(bib.find("t:date",NS))
            ref = bib.find("t:ref",NS)
            url = ref.get("target","") if ref is not None else ""
            if url.startswith("http://"):
                url = "https://" + url[7:]
            key = bib.get("corresp","").removeprefix("#")
            if kind=="digital-source" and not url.startswith("https://"):
                continue
            if kind!="digital-source" and not (re.fullmatch(r"E\d+",key) and re.fullmatch(r"\d{4}",date)):
                continue
            if kind not in ("digital-source","edition","edition-first","print-source"):
                continue
            if key:
                if key in editions and editions[key] != work:
                    # Edition IDs shared across several works may refer to a collected
                    # edition; defer their membership until its scope is checked.
                    continue
                editions[key] = work
            witnesses.append(dict(id=key,kind=kind,field=bib.get(XML_ID,""),date=date,citation=value(bib),url=url))
        result.append(dict(id=ident,work=work,author=author,name=name,title=title,region=region,
                           url=BASE+"/"+path,witnesses=witnesses))
    if len({row["work"] for row in result}) != len(result):
        raise ValueError("Conha19 work IDs must be unique")
    return result

if __name__ == "__main__":
    cli = argparse.ArgumentParser()
    cli.add_argument("checkout",type=Path)
    cli.add_argument("--check",action="store_true")
    args=cli.parse_args()
    rows=convert(args.checkout)
    path=APP / "primary-conha19.json"
    output="[\n"+",\n".join("  "+json.dumps(row,ensure_ascii=False,separators=(",",":")) for row in rows)+"\n]\n"
    if args.check:
        if path.read_text()!=output:
            raise SystemExit("Conha19 snapshot changed")
    else:
        path.write_text(output)
    print(len(rows),"verified conha19 public metadata entries")
