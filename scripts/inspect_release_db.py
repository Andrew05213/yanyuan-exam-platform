#!/usr/bin/env python3
"""Compare an offline SQLite snapshot to this checkout. Never migrate or repair it."""

import hashlib
import json
import re
import sqlite3
import stat
import sys
from contextlib import closing
from functools import lru_cache
from pathlib import Path

DRIZZLE = Path(__file__).resolve().parents[1] / "drizzle"
LOGS = ("d1_migrations", "__drizzle_migrations")
FOCUS = (19, 22, 35, 36, 37, 38)
EXIT = {"ready": 0, "pending": 1, "blocked": 2}


class Refusal(Exception):
    """Only constant reason codes, never raw filenames, SQL or database errors."""


def identity(path):
    info = path.lstat()
    if not stat.S_ISREG(info.st_mode) or info.st_nlink != 1:
        raise Refusal("not_standalone_file")
    for suffix in ("-wal", "-shm", "-journal"):
        try:
            Path(str(path) + suffix).lstat()
        except FileNotFoundError:
            continue
        raise Refusal("snapshot_sidecar")
    return info.st_dev, info.st_ino, info.st_size, info.st_mtime_ns, info.st_ctime_ns


def schema(db):
    # SQLite stores canonical CREATE prefixes even for IF NOT EXISTS. Keep
    # quoted literals, predicates, ordering and trigger bodies byte-sensitive.
    objects = {}
    for kind, name, owner, sql in db.execute(
        "SELECT type,name,tbl_name,sql FROM main.sqlite_schema WHERE name NOT GLOB 'sqlite_*'"
    ):
        key = kind, name
        if key in objects or not sql:
            raise Refusal("invalid_schema")
        objects[key] = owner, sql
    return objects


@lru_cache(maxsize=1)
def history():
    meta = json.loads((DRIZZLE / "meta/_journal.json").read_bytes())
    files = sorted(DRIZZLE.glob("*.sql"))
    entries = meta["entries"]
    if (meta["dialect"] != "sqlite" or len(files) != len(entries)
            or len(entries) <= max(FOCUS)):
        raise Refusal("migration_baseline_invalid")
    versions, catalog = [{}], []
    with closing(sqlite3.connect(":memory:")) as db:
        db.execute("PRAGMA temp_store=MEMORY")
        db.set_authorizer(lambda op, *_: sqlite3.SQLITE_DENY
                          if op in (sqlite3.SQLITE_ATTACH, sqlite3.SQLITE_DETACH) else sqlite3.SQLITE_OK)
        for i, (entry, file) in enumerate(zip(entries, files)):
            tag, when = entry["tag"], entry["when"]
            if (entry["idx"] != i or file.name != tag + ".sql" or file.is_symlink()
                    or not re.fullmatch(f"{i:04d}_[a-z0-9_]+", tag)
                    or type(when) is not int or (i and when <= catalog[-1][2])):
                raise Refusal("migration_baseline_invalid")
            raw = file.read_bytes()
            db.executescript(raw.decode("utf-8"))
            catalog.append((file.name, hashlib.sha256(raw).hexdigest(), when))
            versions.append(schema(db))
    return catalog, versions


def ledger(db, objects, name, catalog):
    if ("table", name) not in objects:
        if any(obj.lower() == name for _, obj in objects):
            return {"state": "invalid"}
        return {"state": "absent"}
    _, ddl = objects.pop(("table", name))
    if not ddl.upper().startswith("CREATE TABLE "):
        return {"state": "invalid"}
    # Read only physical columns from the two known tables. No views, virtual
    # tables, computed columns, SQL from the input, or application records.
    table_info = db.execute(f"PRAGMA main.table_xinfo({name})").fetchall()
    columns = {row[1] for row in table_info if row[6] == 0}
    if name == LOGS[0]:
        fields, expected = ["name"], [(filename,) for filename, _, _ in catalog]
    else:
        fields = ["hash", "created_at"]
        expected = [(digest, timestamp) for _, digest, timestamp in catalog]
    if (not set(fields) <= columns or
            any(row[1].lower() in {"rowid", "_rowid_", "oid"} for row in table_info)):
        return {"state": "invalid"}
    rows = db.execute(f"SELECT {','.join(fields)} FROM main.{name} NOT INDEXED "
                      "ORDER BY _rowid_ LIMIT ?", (len(catalog) + 1,)).fetchall()
    if not rows or rows != expected[:len(rows)]:
        return {"state": "invalid"}
    return {"state": "matched", "count": len(rows), "through": catalog[len(rows)-1][0]}


def milestone(index, actual, versions):
    """Compare each migration's changes, including changed and removed objects."""
    before, after = versions[index:index+2]
    keys = {k for k in before.keys() | after.keys() if before.get(k) != after.get(k)}
    states = set()
    for key in keys:
        value = actual.get(key)
        # 0036 extends a 0022 table. 0038 replaces a 0037 trigger, so require
        # actual 0038 objects before counting its absence as a valid retirement.
        if key == ("trigger", "research_index_update") and value is None:
            if index == 37 and ("trigger", "research_delta_state") in actual:
                continue
            if index == 38 and not (versions[38].keys() - versions[37].keys()) & actual.keys():
                continue
        if value is None and any(name.lower() == key[1].lower() for _, name in actual):
            states.add("conflict")
        elif value == after.get(key):
            states.add("present")
        elif value is None or value == before.get(key):
            states.add("absent")
        elif any(value == later.get(key) for later in versions[index+2:]):
            states.add("present")
        else:
            states.add("conflict")
    if "conflict" in states:
        return "conflict"
    return states.pop() if len(states) == 1 else "partial"


def diagnose(db, catalog, versions):
    actual = schema(db)
    logs = {name: ledger(db, actual, name, catalog) for name in LOGS}
    points = {f"{i:04d}": milestone(i, actual, versions) for i in FOCUS}
    counts = {entry["count"] for entry in logs.values() if entry["state"] == "matched"}
    reasons = []
    if all(entry["state"] == "absent" for entry in logs.values()):
        reasons.append("missing_ledger")
    if any(entry["state"] == "invalid" for entry in logs.values()):
        reasons.append("invalid_ledger")
    if len(counts) > 1:
        reasons.append("conflicting_ledgers")

    def distance(i):
        expected = versions[i]
        return len(expected.keys() ^ actual.keys()) + sum(
            expected[k] != actual[k] for k in expected.keys() & actual.keys())

    closest = min(range(len(versions)), key=lambda i: (distance(i), i not in counts, -i))
    exact = versions[closest] == actual
    if not exact:
        reasons.append("schema_mismatch")
    if counts and (not exact or counts != {closest}):
        reasons.append("ledger_schema_mismatch")
    if not closest:
        reasons.append("no_application_schema")
    status = "blocked" if reasons else ("ready" if closest == len(catalog) else "pending")
    report = {
        "status": status, "ready": status == "ready", "reasons": reasons,
        "target": catalog[-1][0], "schema_through": catalog[closest-1][0] if exact and closest else None,
        "ledgers": logs, "milestones": points,
        "pending": [entry[0] for entry in catalog[closest:]] if status == "pending" else [],
    }
    if not exact:
        reference = versions[closest]
        known = set().union(*versions)
        # Never return unknown object names, ledger values, SQL or row contents.
        report["difference"] = {
            "compared_to": catalog[closest-1][0] if closest else None,
            "missing": sorted(name for _, name in reference.keys() - actual.keys()),
            "changed": sorted(k[1] for k in reference.keys() & actual.keys() if reference[k] != actual[k]),
            "unexpected": sorted(name for _, name in (actual.keys() - reference.keys()) & known),
            "unknown_count": len(actual.keys() - known),
        }
    return report


def blocked(reason):
    return {"status": "blocked", "ready": False, "reasons": [reason], "pending": []}


def inspect_snapshot(filename):
    try:
        if not filename or str(filename).startswith(("file:", "//", "\\\\", ":memory:")):
            raise Refusal("local_file_required")
        path = Path(filename).absolute()
        start = identity(path)
        with path.open("rb") as f:
            header = f.read(100)
        if len(header) < 100 or header[:16] != b"SQLite format 3\x00":
            raise Refusal("invalid_sqlite_header")
        if header[18:20] != b"\x01\x01":
            raise Refusal("wal_or_unsupported_format")
        page_size = int.from_bytes(header[16:18], "big")
        page_count = int.from_bytes(header[28:32], "big")
        if (header[24:28] != header[92:96] or
                page_count * (65536 if page_size == 1 else page_size) != start[2]):
            raise Refusal("inconsistent_file_size_or_header")
        try:
            catalog, versions = history()
        except (sqlite3.Error, OSError, LookupError, TypeError, ValueError):
            raise Refusal("migration_baseline_invalid") from None
        if identity(path) != start:
            raise Refusal("snapshot_changed")
        uri = path.as_uri() + "?mode=ro&immutable=1&cache=private"
        with closing(sqlite3.connect(uri, uri=True, timeout=0)) as db:
            db.execute("PRAGMA query_only=ON")
            db.execute("PRAGMA trusted_schema=OFF")
            db.execute("PRAGMA temp_store=MEMORY")
            if db.execute("PRAGMA integrity_check(1)").fetchone() != ("ok",):
                raise Refusal("integrity_check_failed")
            # integrity_check does not detect orphan rows. Never return the
            # failing table, key, parent name or SQLite exception to the caller.
            if db.execute("PRAGMA main.foreign_key_check").fetchone() is not None:
                raise Refusal("foreign_key_check_failed")
            result = diagnose(db, catalog, versions)
        if identity(path) != start:
            raise Refusal("snapshot_changed")
        return result
    except Refusal as exc:
        return blocked(str(exc))
    except (OSError, sqlite3.Error, TypeError, ValueError, OverflowError):
        return blocked("unreadable_or_invalid_snapshot")


def main(argv):
    result = inspect_snapshot(argv[0]) if len(argv) == 1 else blocked("expected_one_local_sqlite_file")
    print(json.dumps(result, sort_keys=True))
    return EXIT[result["status"]]


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
