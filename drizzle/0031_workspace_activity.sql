CREATE TABLE IF NOT EXISTS workspace_activity (
  owner_id TEXT NOT NULL,
  kind TEXT NOT NULL,
  target_id TEXT NOT NULL,
  revision INTEGER NOT NULL DEFAULT 0,
  seen_at TEXT NOT NULL,
  favorite INTEGER NOT NULL DEFAULT 0 CHECK(favorite IN (0,1)),
  PRIMARY KEY (owner_id, kind, target_id, revision)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS workspace_activity_recent ON workspace_activity(owner_id, favorite, seen_at DESC);
