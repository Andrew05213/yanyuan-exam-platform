CREATE TABLE workspace_scheduler_heartbeat (
  id TEXT PRIMARY KEY NOT NULL CHECK (id = 'main'),
  scheduled_at TEXT NOT NULL,
  recorded_at TEXT NOT NULL
);
