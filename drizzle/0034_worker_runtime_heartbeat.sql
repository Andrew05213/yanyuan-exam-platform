CREATE TABLE worker_runtime_heartbeat (
 id INTEGER PRIMARY KEY NOT NULL CHECK(id=1),
 run_id TEXT NOT NULL,
 scheduled_at TEXT NOT NULL,
 completed_at TEXT,
 cron TEXT NOT NULL,
 status TEXT NOT NULL CHECK(status IN ('running','succeeded','failed')),
 error_code TEXT,
 updated_at TEXT NOT NULL
);
