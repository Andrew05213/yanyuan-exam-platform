-- Additive directory; the canonical JSON and the 0037 insert/backfill path stay intact.
-- The partial index belongs to the original table. It contains IDs only, not
-- member IDs or grants. The query must still check live membership and blocks.
CREATE INDEX IF NOT EXISTS research_projects_shared ON research_projects(id)
WHERE status='active' AND CASE WHEN json_valid(payload) THEN json_array_length(payload,'$.members')>0 ELSE 0 END;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS research_project_directory (
  project_id TEXT PRIMARY KEY NOT NULL REFERENCES research_projects(id) ON DELETE CASCADE,
  owner_id TEXT NOT NULL,
  revision INTEGER NOT NULL,
  title TEXT,
  question TEXT
);
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS research_directory_insert AFTER INSERT ON research_projects
WHEN NEW.status IN ('active','archived') AND json_valid(NEW.payload) BEGIN
  INSERT INTO research_project_directory(project_id,owner_id,revision,title,question)
  VALUES(NEW.id,NEW.owner_id,NEW.revision,json_extract(NEW.payload,'$.title'),json_extract(NEW.payload,'$.question'));
END;
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS research_directory_update AFTER UPDATE OF payload,owner_id,status,revision ON research_projects BEGIN
  DELETE FROM research_project_directory WHERE project_id=OLD.id
    AND (NEW.status NOT IN ('active','archived') OR NOT json_valid(NEW.payload));
  INSERT INTO research_project_directory(project_id,owner_id,revision,title,question)
  SELECT NEW.id,NEW.owner_id,NEW.revision,json_extract(NEW.payload,'$.title'),json_extract(NEW.payload,'$.question')
  WHERE NEW.status IN ('active','archived') AND json_valid(NEW.payload)
  ON CONFLICT(project_id) DO UPDATE SET owner_id=excluded.owner_id,revision=excluded.revision,
    title=excluded.title,question=excluded.question;
END;
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS research_delta_reports AFTER UPDATE OF payload ON research_projects
WHEN NEW.owner_id=OLD.owner_id AND NEW.status IN ('active','archived')
  AND EXISTS (SELECT 1 FROM research_index_state WHERE project_id=NEW.id
              AND owner_id=NEW.owner_id AND revision IN (OLD.revision,NEW.revision))
  AND CASE WHEN OLD.payload=NEW.payload OR NOT json_valid(OLD.payload) OR NOT json_valid(NEW.payload) THEN 0
           ELSE json_extract(OLD.payload,'$.workbench.reports')
             IS NOT json_extract(NEW.payload,'$.workbench.reports') END
BEGIN
  DELETE FROM research_project_reports WHERE project_id=NEW.id;
  INSERT INTO research_project_reports(project_id, owner_id, ordinal, report_id, saved_at, title, source_count)
  SELECT NEW.id, NEW.owner_id, r.key, json_extract(r.value,'$.id'), coalesce(json_extract(r.value,'$.at'),''),
    coalesce(json_extract(r.value,'$.report.title'),''),
    json_array_length(r.value,'$.manifest.sources')
  FROM json_each(NEW.payload,'$.workbench.reports') r
  WHERE r.type='object' AND typeof(r.key)='integer' AND json_type(r.value,'$.id')='text';

  INSERT INTO research_project_dependencies(project_id, owner_id, report_ordinal, ordinal, kind, source_id, revision, passage, version)
  SELECT NEW.id, NEW.owner_id, r.key, s.key, json_extract(s.value,'$.source.kind'), json_extract(s.value,'$.source.id'),
    json_extract(s.value,'$.source.revision'), json_extract(s.value,'$.source.passage'), json_extract(s.value,'$.version')
  FROM json_each(NEW.payload,'$.workbench.reports') r,
    json_each(CASE WHEN r.type='object' THEN r.value END,'$.manifest.sources') s
  WHERE r.type='object' AND typeof(r.key)='integer' AND json_type(r.value,'$.id')='text'
    AND s.type='object' AND typeof(s.key)='integer'
    AND json_type(s.value,'$.source.kind')='text' AND json_type(s.value,'$.source.id')='text';
END;
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS research_delta_sources AFTER UPDATE OF payload ON research_projects
WHEN NEW.owner_id=OLD.owner_id AND NEW.status IN ('active','archived')
  AND EXISTS (SELECT 1 FROM research_index_state WHERE project_id=NEW.id
              AND owner_id=NEW.owner_id AND revision IN (OLD.revision,NEW.revision))
  AND CASE WHEN OLD.payload=NEW.payload OR NOT json_valid(OLD.payload) OR NOT json_valid(NEW.payload) THEN 0
           ELSE json_extract(OLD.payload,'$.workbench.materials','$.workbench.review','$.workbench.entities')
             IS NOT json_extract(NEW.payload,'$.workbench.materials','$.workbench.review','$.workbench.entities') END
BEGIN
  DELETE FROM research_project_sources WHERE project_id=NEW.id;
  INSERT INTO research_project_sources(project_id, owner_id, usage, ordinal, kind, source_id, revision, passage, version)
  SELECT NEW.id, NEW.owner_id, 'material', m.key, json_extract(m.value,'$.kind'), json_extract(m.value,'$.id'),
    json_extract(m.value,'$.revision'), json_extract(m.value,'$.passage'), NULL
  FROM json_each(NEW.payload,'$.workbench.materials') m
  WHERE m.type='object' AND typeof(m.key)='integer'
    AND json_type(m.value,'$.kind')='text' AND json_type(m.value,'$.id')='text'
  UNION ALL
  SELECT NEW.id, NEW.owner_id, 'review', r.key, json_extract(r.value,'$.source.kind'), json_extract(r.value,'$.source.id'),
    json_extract(r.value,'$.source.revision'), json_extract(r.value,'$.source.passage'), json_extract(r.value,'$.version')
  FROM json_each(NEW.payload,'$.workbench.review') r
  WHERE r.type='object' AND typeof(r.key)='integer'
    AND json_type(r.value,'$.source.kind')='text' AND json_type(r.value,'$.source.id')='text'
  UNION ALL
  SELECT NEW.id, NEW.owner_id, 'entity', e.key, 'entity', e.value, NULL, NULL, NULL
  FROM json_each(NEW.payload,'$.workbench.entities') e
  WHERE e.type='text' AND typeof(e.key)='integer';
END;
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS research_delta_evidence AFTER UPDATE OF payload ON research_projects
WHEN NEW.owner_id=OLD.owner_id AND NEW.status IN ('active','archived')
  AND EXISTS (SELECT 1 FROM research_index_state WHERE project_id=NEW.id
              AND owner_id=NEW.owner_id AND revision IN (OLD.revision,NEW.revision))
  AND CASE WHEN OLD.payload=NEW.payload OR NOT json_valid(OLD.payload) OR NOT json_valid(NEW.payload) THEN 0
           ELSE json_extract(OLD.payload,'$.workbench.hypotheses')
             IS NOT json_extract(NEW.payload,'$.workbench.hypotheses') END
BEGIN
  DELETE FROM research_project_evidence WHERE project_id=NEW.id;
  INSERT INTO research_project_evidence(project_id, owner_id, hypothesis_ordinal, ordinal, hypothesis_id, confirmed,
    evidence_id, side, kind, source_id, revision, passage, version, span_start, span_end,
    reading_id, reading_version, reading_ordinal)
  SELECT NEW.id, NEW.owner_id, h.key, e.key, json_extract(h.value,'$.id'), json_type(h.value,'$.confirmed') IS 'true',
    json_extract(e.value,'$.id'), json_extract(e.value,'$.side'), json_extract(e.value,'$.source.kind'),
    json_extract(e.value,'$.source.id'), json_extract(e.value,'$.source.revision'), json_extract(e.value,'$.source.passage'),
    json_extract(e.value,'$.version'), json_extract(e.value,'$.span.start'), json_extract(e.value,'$.span.end'),
    json_extract(e.value,'$.reading.source.id'), json_extract(e.value,'$.reading.version'), json_extract(e.value,'$.reading.index')
  FROM json_each(NEW.payload,'$.workbench.hypotheses') h,
    json_each(CASE WHEN h.type='object' THEN h.value END,'$.evidence') e
  WHERE h.type='object' AND typeof(h.key)='integer' AND e.type='object' AND typeof(e.key)='integer'
    AND json_type(e.value,'$.source.kind')='text' AND json_type(e.value,'$.source.id')='text';
END;
--> statement-breakpoint
-- Do not bless a stale projection by just bumping its revision. Owner changes,
-- stale versions, invalid originals and deletions must invalidate the whole set.
-- The section triggers accept either revision so no trigger order is required.
CREATE TRIGGER IF NOT EXISTS research_delta_state AFTER UPDATE OF payload,owner_id,status,revision ON research_projects BEGIN
  DELETE FROM research_index_state WHERE project_id=OLD.id AND
    (owner_id<>OLD.owner_id OR revision<>OLD.revision OR NEW.owner_id<>OLD.owner_id
     OR NEW.status NOT IN ('active','archived') OR NOT json_valid(NEW.payload) OR NOT json_valid(OLD.payload));
  UPDATE research_index_state SET revision=NEW.revision WHERE project_id=NEW.id AND revision<>NEW.revision;
  INSERT INTO research_index_state(project_id,owner_id,revision)
    SELECT NEW.id,NEW.owner_id,NEW.revision WHERE NEW.status IN ('active','archived')
      AND json_valid(NEW.payload) AND NOT EXISTS (SELECT 1 FROM research_index_state WHERE project_id=NEW.id);
END;
--> statement-breakpoint
-- Install every replacement before retiring the full rebuild on section changes.
DROP TRIGGER IF EXISTS research_index_update;
--> statement-breakpoint
-- Resume in small batches. An original is never changed by this statement.
INSERT INTO research_project_directory(project_id,owner_id,revision,title,question)
SELECT p.id,p.owner_id,p.revision,json_extract(p.payload,'$.title'),json_extract(p.payload,'$.question')
FROM research_projects p
WHERE p.status IN ('active','archived') AND json_valid(p.payload)
  AND NOT EXISTS (SELECT 1 FROM research_project_directory d WHERE d.project_id=p.id)
ORDER BY p.id LIMIT 10;
