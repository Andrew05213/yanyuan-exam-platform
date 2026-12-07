"""Freeze an explicitly reviewed Sanskrit selection from the SARIT TEI headers."""
import argparse
from pathlib import Path
import re
import subprocess
from xml.etree import ElementTree as ET

from prepare_eltec_catalog import APP, NS, dump, value

REV = "1eac9ee0b055c8d11147edac4a75c76008ccc363"
SELECTION = {
    "asvaghosa-buddhacarita": "叙事诗",
    "bana-kadambari": "古典散文叙事",
    "bhartrhari-vakyapadiya": "语言哲学",
    "bhoja-rajamartanda": "哲学评注",
    "dasarupaka": "戏剧理论",
    "mahabharata-devanagari": "史诗",
    "patanjalayogasastra": "哲学",
    "ratnasritika-dn": "诗学",
    "sarasvatikanthabharana-dn": "诗学",
    "sridharadasa-saduktikarnamrta": "诗选",
    "trivikrama-nalacampu": "韵散合体叙事",
    "tattvasangrahapanjika": "哲学",
    "dharmottarapradipa": "认识论",
    "kautalyarthasastra": "政论",
    "jnanasrimitra-nibandhavali": "哲学论文集",
    "kumarila-tantravarttika": "哲学评注",
    "nyayavarttikatatparyatika": "推理与哲学",
    "ratnakirti-nibandhavali": "哲学论文集",
    "pujyapada-sarvarthasiddhi": "宗教哲学",
    "vidhiviveka-and-nyayakanika": "哲学论著",
}
LICENSE = re.compile(r"https?://creativecommons\.org/licenses/by-sa/(3\.0|4\.0)/?")
ROLES = {None,"base-author","baseauthor","root"}
TRADITIONAL = {"mahabharata-devanagari","kautalyarthasastra","patanjalayogasastra","nyayavarttikatatparyatika"}


def convert(root):
    git = ["git", "-C", str(root)]
    if subprocess.check_output(git + ["rev-parse", "HEAD"], text=True).strip() != REV:
        raise ValueError("Unexpected SARIT revision")
    for key, genre in SELECTION.items():
        filename = root / (key + ".xml")
        data = filename.read_text()
        header, body = data.split("</teiHeader>", 1)
        if not re.search(r'<text\b[^>]*xml:lang=["\']sa(?:n)?(?:-[A-Za-z]+)?["\']', body[:600]):
            raise ValueError(f"Original text language not explicit: {key}")
        record = ET.fromstring(header + "</teiHeader></TEI>").find("t:teiHeader/t:fileDesc", NS)
        grant = record.find("t:publicationStmt/t:availability", NS)
        license_matches = {match[1] for ref in grant.findall(".//t:ref", NS)
                           if (match := LICENSE.fullmatch(ref.get("target", "")))} if grant is not None else set()
        if len(license_matches) != 1:
            print("Held for per-file license review:", key)
            continue
        title_stmt = record.find("t:titleStmt", NS)
        title = value(title_stmt.find("t:title[@type='main']", NS)) or value(title_stmt.find("t:title", NS))
        authors = [value(a) for a in title_stmt.findall("t:author", NS) if a.get("role") in ROLES and value(a)]
        if not title or len(authors) != 1:
            raise ValueError(f"Original title or role unclear: {key}")
        yield dict(id=key,title=title,author=authors[0],genre=genre,license=license_matches.pop(),
                   traditional=key in TRADITIONAL,anthology=key=="sridharadasa-saduktikarnamrta")


if __name__ == "__main__":
    cli = argparse.ArgumentParser()
    cli.add_argument("checkout", type=Path)
    cli.add_argument("--check", action="store_true")
    args = cli.parse_args()
    rows = list(convert(args.checkout))
    dump(APP / "sarit-sanskrit.json", rows, args.check)
    print(len(rows), "Sanskrit TEI records")
