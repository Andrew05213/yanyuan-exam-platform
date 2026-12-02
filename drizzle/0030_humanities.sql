CREATE TABLE IF NOT EXISTS dh_content (
 user_id TEXT NOT NULL, digest TEXT NOT NULL, body TEXT NOT NULL,
 PRIMARY KEY(user_id,digest)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS dh_text_versions (
 user_id TEXT NOT NULL, text_id TEXT NOT NULL, revision INTEGER NOT NULL,
 digest TEXT NOT NULL, metadata TEXT NOT NULL, created_at TEXT NOT NULL,
 PRIMARY KEY(user_id,text_id,revision),
 FOREIGN KEY(user_id,digest) REFERENCES dh_content(user_id,digest)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS dh_analyses (
 user_id TEXT NOT NULL, id TEXT NOT NULL, text_id TEXT NOT NULL, revision INTEGER NOT NULL,
 kind TEXT NOT NULL, result TEXT NOT NULL, created_at TEXT NOT NULL,
 PRIMARY KEY(user_id,id),
 FOREIGN KEY(user_id,text_id,revision) REFERENCES dh_text_versions(user_id,text_id,revision) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS dh_analyses_history ON dh_analyses(user_id,text_id,created_at);
