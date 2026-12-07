"""Extract located print imprints for novels already identified by conha19."""
import argparse
import json
from pathlib import Path
import re
import subprocess
from xml.etree import ElementTree as ET

from prepare_conha_atlas_catalog import APP, NS, XML_ID, value

REV = "42eb0e5ad7fbfb0f6cc436aee151e6f1dc66a7fb"
DATA = "app/data/editions.xml"


def convert(clone):
    xml = subprocess.check_output(["git", "-C", str(clone), "show", f"{REV}:{DATA}"])
    lines = xml.splitlines()
    known = {row["work"]: row for row in json.loads((APP / "primary-conha19.json").read_text())}
    old_editions = {witness["id"]: row["work"] for row in known.values() for witness in row["witnesses"] if witness["id"]}
    editions = ET.fromstring(xml).findall(".//t:biblStruct", NS)
    result, seen = [], set()
    for entry in editions:
        ident = entry.get(XML_ID, "")
        work = entry.get("corresp", "").removeprefix("works.xml#")
        row = known.get(work)
        if not row or old_editions.get(ident) != work:
            continue
        book = entry.find("t:monogr", NS)
        if book is None:
            continue
        author = book.findall("t:author", NS)
        if author and (len(author) != 1 or author[0].get("key") != row["author"]):
            continue
        imprint = book.find("t:imprint", NS)
        if imprint is None:
            continue
        publishers = imprint.findall("t:publisher", NS)
        places = imprint.findall("t:pubPlace", NS)
        date = imprint.find("t:date", NS)
        if len(publishers) != 1 or len(places) != 1 or date is None:
            continue
        year = date.get("when", "")
        publisher = publishers[0]
        place = places[0]
        publisher_id = publisher.get("corresp", "").removeprefix("publishers.xml#")
        country = place.get("corresp", "").removeprefix("countries.xml#")
        city = value(place)
        name = value(publisher)
        if any(field.get("cert") == "low" for field in (date, place, publisher)):
            continue
        if not (re.fullmatch(r"18\d{2}|19\d{2}|20\d{2}", year)
                and re.fullmatch(r"[A-Z]{2}", country)
                and city and name and not any(c in city + name for c in "[]?")
                and not any(token in (city + " " + name).casefold() for token in ("desconocid", "s. n.", "s.n."))):
            continue
        # Unlinked publisher names stay scoped to the recorded city and spelling.
        if not re.fullmatch(r"P\d+", publisher_id):
            publisher_id = f"{country}:{city}:{name.casefold()}"
        signature = (work, year, publisher_id, country, city.casefold())
        if signature in seen:
            continue
        seen.add(signature)
        line = next(i for i, data in enumerate(lines, 1) if f'xml:id="{ident}"'.encode() in data)
        result.append(dict(id=ident, work=work, year=year, publisherId=publisher_id,
                           publisher=name, country=country, city=city, line=line))
    return sorted(result, key=lambda row: int(row["id"][1:]))


if __name__ == "__main__":
    cli = argparse.ArgumentParser()
    cli.add_argument("checkout", type=Path)
    cli.add_argument("--check", action="store_true")
    args = cli.parse_args()
    path = APP / "bibacme-imprints.json"
    rows = convert(args.checkout)
    output = "[\n" + ",\n".join("  " + json.dumps(row, ensure_ascii=False, separators=(",", ":")) for row in rows) + "\n]\n"
    if args.check:
        if path.read_text() != output:
            raise SystemExit("Bib-ACMé imprint snapshot changed")
    else:
        path.write_text(output)
    print(len(rows), "identified print imprints")
