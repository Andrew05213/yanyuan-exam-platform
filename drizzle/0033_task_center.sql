CREATE TABLE workspace_tasks (
 owner_id TEXT NOT NULL, kind TEXT NOT NULL, enabled INTEGER NOT NULL DEFAULT 1,
 interval_hours INTEGER NOT NULL, target TEXT NOT NULL DEFAULT '', revision INTEGER NOT NULL DEFAULT 1,
 next_at TEXT NOT NULL, PRIMARY KEY(owner_id,kind)
);
--> statement-breakpoint
CREATE INDEX workspace_tasks_due ON workspace_tasks(enabled,next_at);
--> statement-breakpoint
CREATE TABLE workspace_task_runs (
 owner_id TEXT NOT NULL, kind TEXT NOT NULL, slot TEXT NOT NULL, id TEXT NOT NULL,
 status TEXT NOT NULL, started_at TEXT NOT NULL, ended_at TEXT, result TEXT,
 PRIMARY KEY(owner_id,kind,slot),
 FOREIGN KEY(owner_id,kind) REFERENCES workspace_tasks(owner_id,kind) ON DELETE CASCADE
);
