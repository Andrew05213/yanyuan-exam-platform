CREATE TABLE study_chief_settings (
 user_id TEXT PRIMARY KEY NOT NULL, revision INTEGER NOT NULL, payload TEXT NOT NULL, updated_at TEXT NOT NULL
);
--> statement-breakpoint
CREATE TABLE study_chief_events (
 user_id TEXT NOT NULL, source TEXT NOT NULL, source_id TEXT NOT NULL,
 change TEXT NOT NULL, happened_at TEXT NOT NULL, version TEXT NOT NULL,
 PRIMARY KEY (user_id, source, source_id)
);
--> statement-breakpoint
CREATE INDEX study_chief_events_recent ON study_chief_events(user_id,happened_at DESC,source,source_id);
--> statement-breakpoint
CREATE TABLE study_chief_model_reservations (
 user_id TEXT NOT NULL, day TEXT NOT NULL, reservation_id TEXT NOT NULL, currency TEXT NOT NULL,
 max_micros INTEGER NOT NULL, settled_micros INTEGER, PRIMARY KEY(user_id,day,reservation_id)
);
--> statement-breakpoint
CREATE TRIGGER study_chief_archive_records_insert AFTER INSERT ON archive_records
 WHEN NEW.owner_id IS NOT NULL AND NEW.kind IN ('written-attempt','oral-attempt','essay','error-set','review-attempt')
 BEGIN
  INSERT INTO study_chief_events(user_id,source,source_id,change,happened_at,version)
  VALUES(NEW.owner_id,'archive',NEW.id,'saved',strftime('%Y-%m-%dT%H:%M:%fZ','now'),CAST(NEW.revision AS TEXT))
  ON CONFLICT(user_id,source,source_id) DO UPDATE SET change=excluded.change,happened_at=excluded.happened_at,version=excluded.version;
 END;
--> statement-breakpoint
CREATE TRIGGER study_chief_archive_records_update AFTER UPDATE ON archive_records
 WHEN NEW.owner_id IS NOT NULL AND NEW.kind IN ('written-attempt','oral-attempt','essay','error-set','review-attempt') AND NEW.revision IS NOT OLD.revision
 BEGIN
  INSERT INTO study_chief_events(user_id,source,source_id,change,happened_at,version)
  VALUES(NEW.owner_id,'archive',NEW.id,'saved',strftime('%Y-%m-%dT%H:%M:%fZ','now'),CAST(NEW.revision AS TEXT))
  ON CONFLICT(user_id,source,source_id) DO UPDATE SET change=excluded.change,happened_at=excluded.happened_at,version=excluded.version;
 END;
--> statement-breakpoint
CREATE TRIGGER study_chief_archive_records_delete AFTER DELETE ON archive_records
 WHEN OLD.owner_id IS NOT NULL AND OLD.kind IN ('written-attempt','oral-attempt','essay','error-set','review-attempt')
 BEGIN
  INSERT INTO study_chief_events(user_id,source,source_id,change,happened_at,version)
  VALUES(OLD.owner_id,'archive',OLD.id,'deleted',strftime('%Y-%m-%dT%H:%M:%fZ','now'),CAST(OLD.revision AS TEXT))
  ON CONFLICT(user_id,source,source_id) DO UPDATE SET change=excluded.change,happened_at=excluded.happened_at,version=excluded.version;
 END;
--> statement-breakpoint
CREATE TRIGGER study_chief_entries_insert AFTER INSERT ON entries
 WHEN NEW.user_id IS NOT NULL
 BEGIN
  INSERT INTO study_chief_events(user_id,source,source_id,change,happened_at,version)
  VALUES(NEW.user_id,'note',NEW.id,'saved',strftime('%Y-%m-%dT%H:%M:%fZ','now'),CAST(NEW.revision AS TEXT))
  ON CONFLICT(user_id,source,source_id) DO UPDATE SET change=excluded.change,happened_at=excluded.happened_at,version=excluded.version;
 END;
--> statement-breakpoint
CREATE TRIGGER study_chief_entries_update AFTER UPDATE ON entries
 WHEN NEW.user_id IS NOT NULL  AND NEW.revision IS NOT OLD.revision
 BEGIN
  INSERT INTO study_chief_events(user_id,source,source_id,change,happened_at,version)
  VALUES(NEW.user_id,'note',NEW.id,'saved',strftime('%Y-%m-%dT%H:%M:%fZ','now'),CAST(NEW.revision AS TEXT))
  ON CONFLICT(user_id,source,source_id) DO UPDATE SET change=excluded.change,happened_at=excluded.happened_at,version=excluded.version;
 END;
--> statement-breakpoint
CREATE TRIGGER study_chief_entries_delete AFTER DELETE ON entries
 WHEN OLD.user_id IS NOT NULL
 BEGIN
  INSERT INTO study_chief_events(user_id,source,source_id,change,happened_at,version)
  VALUES(OLD.user_id,'note',OLD.id,'deleted',strftime('%Y-%m-%dT%H:%M:%fZ','now'),CAST(OLD.revision AS TEXT))
  ON CONFLICT(user_id,source,source_id) DO UPDATE SET change=excluded.change,happened_at=excluded.happened_at,version=excluded.version;
 END;
--> statement-breakpoint
CREATE TRIGGER study_chief_study_day_plans_insert AFTER INSERT ON study_day_plans
 WHEN NEW.user_id IS NOT NULL
 BEGIN
  INSERT INTO study_chief_events(user_id,source,source_id,change,happened_at,version)
  VALUES(NEW.user_id,'plan',NEW.day,'saved',strftime('%Y-%m-%dT%H:%M:%fZ','now'),CAST(NEW.version AS TEXT))
  ON CONFLICT(user_id,source,source_id) DO UPDATE SET change=excluded.change,happened_at=excluded.happened_at,version=excluded.version;
 END;
--> statement-breakpoint
CREATE TRIGGER study_chief_study_day_plans_update AFTER UPDATE ON study_day_plans
 WHEN NEW.user_id IS NOT NULL  AND NEW.version IS NOT OLD.version
 BEGIN
  INSERT INTO study_chief_events(user_id,source,source_id,change,happened_at,version)
  VALUES(NEW.user_id,'plan',NEW.day,'saved',strftime('%Y-%m-%dT%H:%M:%fZ','now'),CAST(NEW.version AS TEXT))
  ON CONFLICT(user_id,source,source_id) DO UPDATE SET change=excluded.change,happened_at=excluded.happened_at,version=excluded.version;
 END;
--> statement-breakpoint
CREATE TRIGGER study_chief_study_day_plans_delete AFTER DELETE ON study_day_plans
 WHEN OLD.user_id IS NOT NULL
 BEGIN
  INSERT INTO study_chief_events(user_id,source,source_id,change,happened_at,version)
  VALUES(OLD.user_id,'plan',OLD.day,'deleted',strftime('%Y-%m-%dT%H:%M:%fZ','now'),CAST(OLD.version AS TEXT))
  ON CONFLICT(user_id,source,source_id) DO UPDATE SET change=excluded.change,happened_at=excluded.happened_at,version=excluded.version;
 END;
--> statement-breakpoint
CREATE TRIGGER study_chief_admissions_plans_insert AFTER INSERT ON admissions_plans
 WHEN NEW.user_id IS NOT NULL
 BEGIN
  INSERT INTO study_chief_events(user_id,source,source_id,change,happened_at,version)
  VALUES(NEW.user_id,'admissions','admissions','saved',strftime('%Y-%m-%dT%H:%M:%fZ','now'),CAST(NEW.version AS TEXT))
  ON CONFLICT(user_id,source,source_id) DO UPDATE SET change=excluded.change,happened_at=excluded.happened_at,version=excluded.version;
 END;
--> statement-breakpoint
CREATE TRIGGER study_chief_admissions_plans_update AFTER UPDATE ON admissions_plans
 WHEN NEW.user_id IS NOT NULL  AND NEW.version IS NOT OLD.version
 BEGIN
  INSERT INTO study_chief_events(user_id,source,source_id,change,happened_at,version)
  VALUES(NEW.user_id,'admissions','admissions','saved',strftime('%Y-%m-%dT%H:%M:%fZ','now'),CAST(NEW.version AS TEXT))
  ON CONFLICT(user_id,source,source_id) DO UPDATE SET change=excluded.change,happened_at=excluded.happened_at,version=excluded.version;
 END;
--> statement-breakpoint
CREATE TRIGGER study_chief_admissions_plans_delete AFTER DELETE ON admissions_plans
 WHEN OLD.user_id IS NOT NULL
 BEGIN
  INSERT INTO study_chief_events(user_id,source,source_id,change,happened_at,version)
  VALUES(OLD.user_id,'admissions','admissions','deleted',strftime('%Y-%m-%dT%H:%M:%fZ','now'),CAST(OLD.version AS TEXT))
  ON CONFLICT(user_id,source,source_id) DO UPDATE SET change=excluded.change,happened_at=excluded.happened_at,version=excluded.version;
 END;
--> statement-breakpoint
CREATE TRIGGER study_chief_literature_reading_desks_insert AFTER INSERT ON literature_reading_desks
 WHEN NEW.user_id IS NOT NULL
 BEGIN
  INSERT INTO study_chief_events(user_id,source,source_id,change,happened_at,version)
  VALUES(NEW.user_id,'reading',NEW.work_id,'saved',strftime('%Y-%m-%dT%H:%M:%fZ','now'),CAST(NEW.revision AS TEXT))
  ON CONFLICT(user_id,source,source_id) DO UPDATE SET change=excluded.change,happened_at=excluded.happened_at,version=excluded.version;
 END;
--> statement-breakpoint
CREATE TRIGGER study_chief_literature_reading_desks_update AFTER UPDATE ON literature_reading_desks
 WHEN NEW.user_id IS NOT NULL  AND NEW.revision IS NOT OLD.revision
 BEGIN
  INSERT INTO study_chief_events(user_id,source,source_id,change,happened_at,version)
  VALUES(NEW.user_id,'reading',NEW.work_id,'saved',strftime('%Y-%m-%dT%H:%M:%fZ','now'),CAST(NEW.revision AS TEXT))
  ON CONFLICT(user_id,source,source_id) DO UPDATE SET change=excluded.change,happened_at=excluded.happened_at,version=excluded.version;
 END;
--> statement-breakpoint
CREATE TRIGGER study_chief_literature_reading_desks_delete AFTER DELETE ON literature_reading_desks
 WHEN OLD.user_id IS NOT NULL
 BEGIN
  INSERT INTO study_chief_events(user_id,source,source_id,change,happened_at,version)
  VALUES(OLD.user_id,'reading',OLD.work_id,'deleted',strftime('%Y-%m-%dT%H:%M:%fZ','now'),CAST(OLD.revision AS TEXT))
  ON CONFLICT(user_id,source,source_id) DO UPDATE SET change=excluded.change,happened_at=excluded.happened_at,version=excluded.version;
 END;
--> statement-breakpoint
CREATE TRIGGER study_chief_research_projects_insert AFTER INSERT ON research_projects
 WHEN NEW.owner_id IS NOT NULL
 BEGIN
  INSERT INTO study_chief_events(user_id,source,source_id,change,happened_at,version)
  VALUES(NEW.owner_id,'project',NEW.id,'saved',strftime('%Y-%m-%dT%H:%M:%fZ','now'),CAST(NEW.revision AS TEXT))
  ON CONFLICT(user_id,source,source_id) DO UPDATE SET change=excluded.change,happened_at=excluded.happened_at,version=excluded.version;
 END;
--> statement-breakpoint
CREATE TRIGGER study_chief_research_projects_update AFTER UPDATE ON research_projects
 WHEN NEW.owner_id IS NOT NULL  AND NEW.revision IS NOT OLD.revision
 BEGIN
  INSERT INTO study_chief_events(user_id,source,source_id,change,happened_at,version)
  VALUES(NEW.owner_id,'project',NEW.id,'saved',strftime('%Y-%m-%dT%H:%M:%fZ','now'),CAST(NEW.revision AS TEXT))
  ON CONFLICT(user_id,source,source_id) DO UPDATE SET change=excluded.change,happened_at=excluded.happened_at,version=excluded.version;
 END;
--> statement-breakpoint
CREATE TRIGGER study_chief_research_projects_delete AFTER DELETE ON research_projects
 WHEN OLD.owner_id IS NOT NULL
 BEGIN
  INSERT INTO study_chief_events(user_id,source,source_id,change,happened_at,version)
  VALUES(OLD.owner_id,'project',OLD.id,'deleted',strftime('%Y-%m-%dT%H:%M:%fZ','now'),CAST(OLD.revision AS TEXT))
  ON CONFLICT(user_id,source,source_id) DO UPDATE SET change=excluded.change,happened_at=excluded.happened_at,version=excluded.version;
 END;
