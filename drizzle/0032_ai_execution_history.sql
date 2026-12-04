ALTER TABLE ai_usage_events ADD COLUMN execution_trace TEXT;
--> statement-breakpoint
CREATE TABLE ai_private_results (
  usage_id TEXT PRIMARY KEY NOT NULL REFERENCES ai_usage_events(id) ON DELETE CASCADE,
  owner_id TEXT NOT NULL,
  result TEXT NOT NULL,
  created_at TEXT NOT NULL
);
--> statement-breakpoint
CREATE INDEX ai_private_results_owner_date_idx ON ai_private_results(owner_id,created_at DESC);
