-- An old task key is opaque. Store only the owner-local source ID on new
-- reschedules so due items do not disappear beyond the recent-record window.
-- Existing rows stay intact. The reader still resolves old IDs on demand.
ALTER TABLE study_review_reschedules ADD COLUMN source_id text;
--> statement-breakpoint
CREATE INDEX study_review_reschedules_source_idx ON study_review_reschedules(user_id,source_id);
