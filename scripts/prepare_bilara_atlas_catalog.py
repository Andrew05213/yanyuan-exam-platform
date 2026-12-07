"""Select SuttaCentral discourse IDs and CC0 translator credits at a fixed commit."""
import argparse
from collections import Counter
import json
from pathlib import Path
import re
import subprocess

from prepare_eltec_catalog import APP, dump

REV = "7a22a3a7a610be631b2e4fed1caf08867138c74d"
ROOT = Path("root/pli/ms/sutta")
COLLECTIONS = {
    "dn": (12, "scpub2", "scpub12"), "mn": (21, "scpub3", "scpub9"),
    "sn": (21, "scpub4", "scpub10"), "ud": (15, "scpub18", "scpub32"),
    "iti": (15, "scpub16", "scpub30"), "snp": (14, "scpub17", "scpub31"),
}
ANCHORS = {"dn1", "dn16", "mn10", "mn118", "sn12.1", "sn22.59", "sn56.11", "ud1.1", "iti1", "snp1.8"}
LICENSE = "https://creativecommons.org/publicdomain/zero/1.0/"


def lookup(publications, ref, collection):
    doc = publications[ref]
    if (doc["root_lang_iso"] != "pli" or doc["text_uid"] != collection or not doc["is_published"]
            or doc["license"]["license_url"] != LICENSE or not doc.get("author_name")):
        raise ValueError(f"Unverified source: {ref}")
    return doc


def record(doc, path):
    return dict(id=doc["publication_number"], author=doc["author_name"], authorId=doc["author_uid"],
                language=doc["translation_lang_iso"], path=path)


def compile_sources(root):
    git = ["git", "-C", str(root)]
    if subprocess.check_output(git + ["rev-parse", "HEAD"], text=True).strip() != REV:
        raise ValueError("Unexpected published Bilara revision")
    pub = json.loads((root / "_publication.json").read_text())
    files = subprocess.check_output(git + ["ls-tree", "-r", "--name-only", REV, str(ROOT), "translation"], text=True)
    translations = {Path(path).name: path for path in files.splitlines() if path.startswith("translation/")}
    result = []
    for collection, (size, en, de) in COLLECTIONS.items():
        core = lookup(pub, en, collection)
        german = lookup(pub, de, collection)
        if "translated from the pali" not in core.get("translation_process", "").lower():
            raise ValueError("English translation basis not verified")
        if "Sujatos englische Übersetzung" not in german.get("translation_process", ""):
            raise ValueError("German translation basis not verified")
        selected, candidates, titles = [], [], set()
        for path in sorted((root / ROOT).rglob(f"{collection}*_root-pli-ms.json")):
            uid = path.name.removesuffix("_root-pli-ms.json")
            if not re.fullmatch(r"[a-z]+\d+(?:\.\d+)?", uid):
                continue  # Ranges and formula placeholders are not single works.
            if collection == "sn" and uid.split(".")[0] not in {"sn12", "sn22", "sn56"}:
                continue
            english_path = translations.get(f"{uid}_translation-en-sujato.json")
            if not english_path:
                continue
            data = json.loads(path.read_text())
            headings = [(int(key.rsplit(".", 1)[-1]), value.strip()) for key, value in data.items()
                        if re.fullmatch(re.escape(uid) + r":0\.\d+", key)]
            if len(headings) < 2:
                continue
            title = max(headings)[1]
            if not title or title.casefold() in titles or re.search(r"vagga$", title, re.I):
                continue
            titles.add(title.casefold())
            german_path = translations.get(f"{uid}_translation-de-sabbamitta.json")
            row = dict(id=uid, title=title, path=path.relative_to(root).as_posix(),
                       english=record(core, english_path))
            (selected if uid in ANCHORS else candidates).append((row, german_path))
        remainder = size - len(selected)
        if remainder < 2 or len(candidates) < remainder:
            raise ValueError(f"Insufficient distinct sampled discourses: {collection}")
        coverage = [candidates[i * (len(candidates) - 1) // (remainder - 1)] for i in range(remainder)]
        for i, (row, german_path) in enumerate(selected + coverage):
            if german_path and (row["id"] in ANCHORS or i % 5 == 0):
                row["german"] = record(german, german_path)
        result.append(dict(id=collection,title=core["root_title"],englishTitle=core["translation_title"],
                           readings=[row for row,_ in sorted(selected+coverage, key=lambda item:item[0]["id"])]))
    return result


if __name__ == "__main__":
    cli = argparse.ArgumentParser()
    cli.add_argument("checkout", type=Path)
    cli.add_argument("--check", action="store_true")
    args = cli.parse_args()
    rows = compile_sources(args.checkout)
    dump(APP / "bilara-pali.json", rows, args.check)
    print(Counter({group["id"]: len(group["readings"]) for group in rows}))
    print(sum("german" in row for group in rows for row in group["readings"]), "German translations with an English basis")
