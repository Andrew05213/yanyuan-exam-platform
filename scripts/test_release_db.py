#!/usr/bin/env python3
"""Synthetic files only. No external services, production configuration or data."""

import hashlib
import json
import sqlite3
import subprocess
import sys
import tempfile
import unittest
from contextlib import closing
from pathlib import Path

if __package__:
    from . import inspect_release_db as check
else:
    import inspect_release_db as check


JOURNAL = json.loads((check.DRIZZLE / "meta/_journal.json").read_text())["entries"]
SQL = [(item["tag"] + ".sql", item["when"], (check.DRIZZLE / (item["tag"] + ".sql")).read_bytes())
       for item in JOURNAL]
LATEST = len(SQL) - 1
SECRET = "PRIVATE_PAYLOAD_DO_NOT_DISPLAY"


class SnapshotTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.folder = Path(temp.name)

    def fixture(self, last=LATEST, logs=("d1",), mutate="", recorded=None):
        path = self.folder / f"snapshot ? #{len(list(self.folder.iterdir()))}.sqlite"
        entries = SQL[:(last if recorded is None else recorded)+1]
        with closing(sqlite3.connect(path)) as db:
            for _, _, raw in SQL[:last+1]:
                db.executescript(raw.decode())
            if "d1" in logs:
                db.execute("CREATE TABLE d1_migrations (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT)")
                db.executemany("INSERT INTO d1_migrations(name) VALUES (?)", [(f,) for f, _, _ in entries])
            if "drizzle" in logs:
                db.execute("CREATE TABLE __drizzle_migrations (hash TEXT NOT NULL, created_at NUMERIC)")
                db.executemany("INSERT INTO __drizzle_migrations VALUES (?,?)",
                               [(hashlib.sha256(raw).hexdigest(), when) for _, when, raw in entries])
            db.executescript(mutate)
            db.commit()
        return path

    def inspect(self, file, expected):
        result = check.inspect_snapshot(file)
        self.assertEqual(result["status"], expected, result)
        self.assertEqual(result["ready"], expected == "ready")
        self.assertNotIn(SECRET, json.dumps(result))
        if expected == "blocked":
            self.assertTrue(result["reasons"])
            self.assertFalse(result["pending"])
        return result

    def test_every_exact_prefix(self):
        for i in range(len(SQL)):
            with self.subTest(i=i):
                file = self.fixture(i, ("d1", "drizzle"))
                report = self.inspect(file, "ready" if i == LATEST else "pending")
                self.assertEqual(report["schema_through"], SQL[i][0])
                self.assertEqual(report["pending"], [f for f, _, _ in SQL[i+1:]])
                for number in check.FOCUS:
                    self.assertEqual(report["milestones"][f"{number:04d}"], "present" if i >= number else "absent")

    def test_parent_gaps_and_why_blind_retries_fail(self):
        for sql, marker in [
            ("DROP TABLE study_review_reschedules", "0022"),
            ("DROP TABLE research_projects", "0019"),
        ]:
            file = self.fixture(35, mutate=sql)
            report = self.inspect(file, "blocked")
            self.assertIn(report["milestones"][marker], ("partial", "absent"))
            self.assertIn("schema_mismatch", report["reasons"])
        # Error reproduction is confined to separate in-memory fixtures.
        with closing(sqlite3.connect(":memory:")) as db:
            for i, (_, _, raw) in enumerate(SQL[:36]):
                if i != 22:
                    db.executescript(raw.decode())
            with self.assertRaisesRegex(sqlite3.OperationalError, "no such table: study_review_reschedules"):
                db.executescript(SQL[36][2].decode())
            db.executescript(SQL[22][2].decode())
            db.executescript(SQL[36][2].decode())
            with self.assertRaisesRegex(sqlite3.OperationalError, "duplicate column name: source_id"):
                db.executescript(SQL[36][2].decode())

    def test_cli_read_only_and_private(self):
        for args, code in [((LATEST, ("drizzle",)), 0), ((34, ("d1",)), 1), ((LATEST, ()), 2)]:
            file = self.fixture(*args, mutate=f"INSERT INTO attachments VALUES ('a','b','{SECRET}','d',1,'e',NULL);")
            file.chmod(0o400)
            before = (file.read_bytes(), file.stat().st_mtime_ns, set(self.folder.iterdir()))
            proc = subprocess.run([sys.executable, "-B", check.__file__, str(file)],
                                  text=True, capture_output=True, check=False)
            self.assertEqual(proc.returncode, code, proc)
            self.assertFalse(proc.stderr)
            self.assertNotIn(SECRET, proc.stdout)
            self.assertNotIn(str(file), proc.stdout)
            self.assertEqual(json.loads(proc.stdout)["ready"], code == 0)
            self.assertEqual(before, (file.read_bytes(), file.stat().st_mtime_ns, set(self.folder.iterdir())))

    def test_partial_migrations_and_same_name_collisions(self):
        changes = [
            (19, "DROP INDEX research_projects_owner_idx", "partial"),
            (22, "DROP TRIGGER study_reviews_insert", "partial"),
            (35, "DROP TABLE study_chief_model_reservations", "partial"),
            (36, "DROP INDEX study_review_reschedules_source_idx", "partial"),
            (37, "DROP VIEW research_project_catalog", "partial"),
            (38, "DROP TRIGGER research_delta_state", "partial"),
            (35, "DROP INDEX study_chief_events_recent; CREATE INDEX study_chief_events_recent "
                 "ON study_chief_events(user_id,happened_at ASC,source,source_id)", "conflict"),
            (36, "ALTER TABLE study_review_reschedules RENAME COLUMN source_id TO wrong", "conflict"),
            (37, "DROP VIEW research_project_catalog; CREATE VIEW research_project_catalog AS SELECT 1", "conflict"),
            (38, "DROP TRIGGER research_delta_reports; CREATE TRIGGER research_delta_reports "
                 "AFTER UPDATE ON research_projects BEGIN SELECT 1; END;", "conflict"),
        ]
        for version, sql, marker in changes:
            with self.subTest(sql=sql):
                report = self.inspect(self.fixture(mutate=sql), "blocked")
                self.assertIn("schema_mismatch", report["reasons"])
                self.assertEqual(report["milestones"][f"{version:04d}"], marker)

    def test_half_applied_0036_and_retired_trigger(self):
        file = self.fixture(35, mutate="ALTER TABLE study_review_reschedules ADD COLUMN source_id text")
        self.assertEqual(self.inspect(file, "blocked")["milestones"]["0036"], "partial")
        with closing(sqlite3.connect(self.fixture(37))) as db:
            old = db.execute("SELECT sql FROM sqlite_schema WHERE name='research_index_update'").fetchone()[0]
        result = self.inspect(self.fixture(mutate=old), "blocked")
        self.assertEqual(result["milestones"]["0038"], "partial")
        self.assertIn("research_index_update", result["difference"]["unexpected"])
        self.inspect(self.fixture(37, mutate="DROP TRIGGER research_index_update"), "blocked")

    def test_whole_database_and_unsanitized_object_names(self):
        report = self.inspect(self.fixture(mutate="DROP TABLE attachments"), "blocked")
        self.assertIn("attachments", report["difference"]["missing"])
        self.inspect(self.fixture(mutate=f"CREATE TABLE {SECRET}(value TEXT)"), "blocked")

    def test_drift_and_ledger_disagreement(self):
        tests = [
            "DELETE FROM d1_migrations",
            "DELETE FROM d1_migrations WHERE id=10",
            "DELETE FROM d1_migrations WHERE id=39",
            "UPDATE d1_migrations SET name='0000_exotic_wind_dancer.sql' WHERE id=2",
            f"UPDATE d1_migrations SET name='{SECRET}' WHERE id=38",
            "INSERT INTO d1_migrations(name) VALUES('0039_unreleased.sql')",
            "UPDATE __drizzle_migrations SET hash='invalid' WHERE rowid=1",
            "UPDATE __drizzle_migrations SET created_at=created_at+1 WHERE rowid=2",
            "DELETE FROM __drizzle_migrations WHERE rowid=39",
            "DROP TABLE d1_migrations; CREATE VIEW d1_migrations AS SELECT hash AS name FROM __drizzle_migrations",
            "ALTER TABLE d1_migrations RENAME COLUMN name TO other",
            "ALTER TABLE __drizzle_migrations DROP COLUMN created_at",
        ]
        for sql in tests:
            with self.subTest(sql=sql):
                self.inspect(self.fixture(logs=("d1", "drizzle"), mutate=sql), "blocked")
        for last, recorded in [(34, 38), (38, 34), (34, 33), (37, 38)]:
            self.inspect(self.fixture(last, recorded=recorded), "blocked")
        for version in (34, 38):
            report = self.inspect(self.fixture(version, logs=()), "blocked")
            self.assertIn("missing_ledger", report["reasons"])

    def test_orphan_is_blocked_without_row_or_table_details(self):
        file = self.fixture(mutate=(
            "PRAGMA foreign_keys=OFF; INSERT INTO research_project_directory"
            f"(project_id,owner_id,revision,title) VALUES ('{SECRET}','owner',1,'{SECRET}');"
        ))
        with closing(sqlite3.connect(file.as_uri() + "?mode=ro&immutable=1", uri=True)) as db:
            self.assertEqual(db.execute("PRAGMA integrity_check").fetchone(), ("ok",))
            self.assertIsNotNone(db.execute("PRAGMA foreign_key_check").fetchone())
        expected = {"status": "blocked", "ready": False, "reasons": ["foreign_key_check_failed"], "pending": []}
        self.assertEqual(self.inspect(file, "blocked"), expected)
        proc = subprocess.run([sys.executable, "-B", check.__file__, str(file)],
                              text=True, capture_output=True, check=False)
        self.assertEqual(proc.returncode, 2)
        self.assertFalse(proc.stderr)
        self.assertEqual(json.loads(proc.stdout), expected)

    def test_missing_broken_and_live_files(self):
        missing = self.folder / "absent"
        for invalid in [missing, self.folder, ":memory:", "file:missing?mode=rwc", "//remote/file"]:
            self.inspect(invalid, "blocked")
        self.assertFalse(missing.exists())
        self.assertFalse(list(self.folder.iterdir()))
        file = self.fixture()
        link = self.folder / "link"
        link.symlink_to(file)
        self.inspect(link, "blocked")
        for suffix in ["-wal", "-shm", "-journal"]:
            side = Path(str(file) + suffix)
            side.write_bytes(b"")
            self.assertIn("snapshot_sidecar", self.inspect(file, "blocked")["reasons"])
            self.assertTrue(side.exists())
            side.unlink()
        with closing(sqlite3.connect(file)) as db:
            db.execute("PRAGMA journal_mode=WAL")
        self.assertIn("wal_or_unsupported_format", self.inspect(file, "blocked")["reasons"])
        broken = self.fixture()
        broken.write_bytes(broken.read_bytes()[:256])
        self.inspect(broken, "blocked")
        broken.write_bytes(SECRET.encode())
        self.inspect(broken, "blocked")


if __name__ == "__main__":
    unittest.main()
