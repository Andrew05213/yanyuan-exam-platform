CREATE TABLE IF NOT EXISTS exam_drafts (
  user_id TEXT NOT NULL,
  packet_id TEXT NOT NULL,
  revision INTEGER NOT NULL,
  payload TEXT NOT NULL,
  PRIMARY KEY (user_id, packet_id)
);
