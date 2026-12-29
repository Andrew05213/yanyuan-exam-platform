-- Rebuildable owner-local projections. The project payload remains authoritative.
-- Keep keys positional so repeated references and older records without UUIDs survive.
CREATE TABLE IF NOT EXISTS research_index_state (
  project_id TEXT PRIMARY KEY NOT NULL REFERENCES research_projects(id) ON DELETE CASCADE,
  owner_id TEXT NOT NULL,
  revision INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS research_project_reports (
  project_id TEXT NOT NULL REFERENCES research_index_state(project_id) ON DELETE CASCADE,
  owner_id TEXT NOT NULL,
  ordinal INTEGER NOT NULL,
  report_id TEXT NOT NULL,
  saved_at TEXT NOT NULL,
  title TEXT NOT NULL,
  source_count INTEGER,
  PRIMARY KEY (project_id, ordinal)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS research_project_reports_lookup ON research_project_reports(owner_id, report_id);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS research_project_reports_recent ON research_project_reports(owner_id, saved_at DESC, report_id);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS research_project_dependencies (
  project_id TEXT NOT NULL,
  owner_id TEXT NOT NULL,
  report_ordinal INTEGER NOT NULL,
  ordinal INTEGER NOT NULL,
  kind TEXT NOT NULL,
  source_id TEXT NOT NULL,
  revision INTEGER,
  passage TEXT,
  version TEXT,
  PRIMARY KEY (project_id, report_ordinal, ordinal),
  FOREIGN KEY (project_id, report_ordinal) REFERENCES research_project_reports(project_id, ordinal) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS research_project_dependencies_lookup ON research_project_dependencies(owner_id, kind, source_id);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS research_project_sources (
  project_id TEXT NOT NULL REFERENCES research_index_state(project_id) ON DELETE CASCADE,
  owner_id TEXT NOT NULL,
  usage TEXT NOT NULL,
  ordinal INTEGER NOT NULL,
  kind TEXT NOT NULL,
  source_id TEXT NOT NULL,
  revision INTEGER,
  passage TEXT,
  version TEXT,
  PRIMARY KEY (project_id, usage, ordinal)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS research_project_sources_lookup ON research_project_sources(owner_id, kind, source_id);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS research_project_evidence (
  project_id TEXT NOT NULL REFERENCES research_index_state(project_id) ON DELETE CASCADE,
  owner_id TEXT NOT NULL,
  hypothesis_ordinal INTEGER NOT NULL,
  ordinal INTEGER NOT NULL,
  hypothesis_id TEXT,
  confirmed INTEGER NOT NULL,
  evidence_id TEXT,
  side TEXT,
  kind TEXT NOT NULL,
  source_id TEXT NOT NULL,
  revision INTEGER,
  passage TEXT,
  version TEXT,
  span_start INTEGER,
  span_end INTEGER,
  reading_id TEXT,
  reading_version TEXT,
  reading_ordinal INTEGER,
  PRIMARY KEY (project_id, hypothesis_ordinal, ordinal)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS research_project_evidence_lookup ON research_project_evidence(owner_id, kind, source_id);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS research_project_evidence_reading ON research_project_evidence(owner_id, reading_id) WHERE reading_id IS NOT NULL;
--> statement-breakpoint
-- One projector for new writes, older Workers and each bounded backfill.
-- Nested json_each calls are restricted to the one project being indexed.
CREATE TRIGGER IF NOT EXISTS research_index_fill AFTER INSERT ON research_index_state BEGIN
  INSERT INTO research_project_reports(project_id, owner_id, ordinal, report_id, saved_at, title, source_count)
  SELECT p.id, p.owner_id, r.key, json_extract(r.value,'$.id'), coalesce(json_extract(r.value,'$.at'),''),
    coalesce(json_extract(r.value,'$.report.title'),''),
    json_array_length(r.value,'$.manifest.sources')
  FROM research_projects p, json_each(p.payload,'$.workbench.reports') r
  WHERE p.id=NEW.project_id AND p.owner_id=NEW.owner_id AND p.revision=NEW.revision
    AND r.type='object' AND typeof(r.key)='integer' AND json_type(r.value,'$.id')='text';

  INSERT INTO research_project_dependencies(project_id, owner_id, report_ordinal, ordinal, kind, source_id, revision, passage, version)
  SELECT p.id, p.owner_id, r.key, s.key, json_extract(s.value,'$.source.kind'), json_extract(s.value,'$.source.id'),
    json_extract(s.value,'$.source.revision'), json_extract(s.value,'$.source.passage'), json_extract(s.value,'$.version')
  FROM research_projects p, json_each(p.payload,'$.workbench.reports') r,
    json_each(CASE WHEN r.type='object' THEN r.value END,'$.manifest.sources') s
  WHERE p.id=NEW.project_id AND p.owner_id=NEW.owner_id AND p.revision=NEW.revision
    AND r.type='object' AND typeof(r.key)='integer' AND json_type(r.value,'$.id')='text'
    AND s.type='object' AND typeof(s.key)='integer'
    AND json_type(s.value,'$.source.kind')='text' AND json_type(s.value,'$.source.id')='text';

  INSERT INTO research_project_sources(project_id, owner_id, usage, ordinal, kind, source_id, revision, passage, version)
  SELECT p.id, p.owner_id, 'material', m.key, json_extract(m.value,'$.kind'), json_extract(m.value,'$.id'),
    json_extract(m.value,'$.revision'), json_extract(m.value,'$.passage'), NULL
  FROM research_projects p, json_each(p.payload,'$.workbench.materials') m
  WHERE p.id=NEW.project_id AND p.owner_id=NEW.owner_id AND p.revision=NEW.revision
    AND m.type='object' AND typeof(m.key)='integer'
    AND json_type(m.value,'$.kind')='text' AND json_type(m.value,'$.id')='text'
  UNION ALL
  SELECT p.id, p.owner_id, 'review', r.key, json_extract(r.value,'$.source.kind'), json_extract(r.value,'$.source.id'),
    json_extract(r.value,'$.source.revision'), json_extract(r.value,'$.source.passage'), json_extract(r.value,'$.version')
  FROM research_projects p, json_each(p.payload,'$.workbench.review') r
  WHERE p.id=NEW.project_id AND p.owner_id=NEW.owner_id AND p.revision=NEW.revision
    AND r.type='object' AND typeof(r.key)='integer'
    AND json_type(r.value,'$.source.kind')='text' AND json_type(r.value,'$.source.id')='text'
  UNION ALL
  SELECT p.id, p.owner_id, 'entity', e.key, 'entity', e.value, NULL, NULL, NULL
  FROM research_projects p, json_each(p.payload,'$.workbench.entities') e
  WHERE p.id=NEW.project_id AND p.owner_id=NEW.owner_id AND p.revision=NEW.revision
    AND e.type='text' AND typeof(e.key)='integer';

  INSERT INTO research_project_evidence(project_id, owner_id, hypothesis_ordinal, ordinal, hypothesis_id, confirmed,
    evidence_id, side, kind, source_id, revision, passage, version, span_start, span_end,
    reading_id, reading_version, reading_ordinal)
  SELECT p.id, p.owner_id, h.key, e.key, json_extract(h.value,'$.id'), json_type(h.value,'$.confirmed') IS 'true',
    json_extract(e.value,'$.id'), json_extract(e.value,'$.side'), json_extract(e.value,'$.source.kind'),
    json_extract(e.value,'$.source.id'), json_extract(e.value,'$.source.revision'), json_extract(e.value,'$.source.passage'),
    json_extract(e.value,'$.version'), json_extract(e.value,'$.span.start'), json_extract(e.value,'$.span.end'),
    json_extract(e.value,'$.reading.source.id'), json_extract(e.value,'$.reading.version'), json_extract(e.value,'$.reading.index')
  FROM research_projects p, json_each(p.payload,'$.workbench.hypotheses') h,
    json_each(CASE WHEN h.type='object' THEN h.value END,'$.evidence') e
  WHERE p.id=NEW.project_id AND p.owner_id=NEW.owner_id AND p.revision=NEW.revision
    AND h.type='object' AND typeof(h.key)='integer' AND e.type='object' AND typeof(e.key)='integer'
    AND json_type(e.value,'$.source.kind')='text' AND json_type(e.value,'$.source.id')='text';
END;
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS research_index_insert AFTER INSERT ON research_projects
WHEN NEW.status IN ('active','archived') AND json_valid(NEW.payload) BEGIN
  INSERT INTO research_index_state(project_id,owner_id,revision) VALUES(NEW.id,NEW.owner_id,NEW.revision);
END;
--> statement-breakpoint
-- Revision-only updates, collaboration, drafts and project metadata do not
-- rewrite the potentially much larger evidence and source indexes.
CREATE TRIGGER IF NOT EXISTS research_index_update AFTER UPDATE OF payload,owner_id,status,revision ON research_projects BEGIN
  DELETE FROM research_index_state WHERE project_id=OLD.id AND
    CASE WHEN NEW.owner_id<>OLD.owner_id OR NEW.status NOT IN ('active','archived')
              OR NOT json_valid(NEW.payload) OR NOT json_valid(OLD.payload) THEN 1
         WHEN OLD.payload=NEW.payload THEN 0
         ELSE json_extract(OLD.payload,'$.workbench.materials','$.workbench.review','$.workbench.entities','$.workbench.hypotheses','$.workbench.reports')
           IS NOT json_extract(NEW.payload,'$.workbench.materials','$.workbench.review','$.workbench.entities','$.workbench.hypotheses','$.workbench.reports')
    END;
  UPDATE research_index_state SET revision=NEW.revision WHERE project_id=NEW.id AND revision<>NEW.revision;
  INSERT INTO research_index_state(project_id,owner_id,revision)
    SELECT NEW.id,NEW.owner_id,NEW.revision WHERE NEW.status IN ('active','archived')
      AND json_valid(NEW.payload) AND NOT EXISTS (SELECT 1 FROM research_index_state WHERE project_id=NEW.id);
END;
--> statement-breakpoint
-- Only current owner/revision rows participate. Resolve pending projects from
-- JSON in the same statement, using the owner index before opening json_each.
CREATE VIEW IF NOT EXISTS research_project_catalog AS
SELECT r.project_id,r.owner_id,r.ordinal,r.report_id,r.saved_at,r.title
FROM research_project_reports r
JOIN research_index_state i ON i.project_id=r.project_id AND i.owner_id=r.owner_id
JOIN research_projects p ON p.id=i.project_id AND p.owner_id=i.owner_id AND p.revision=i.revision
WHERE p.status IN ('active','archived')
UNION ALL
SELECT p.id AS project_id,p.owner_id,r.key AS ordinal,
       json_extract(r.value,'$.id') AS report_id,coalesce(json_extract(r.value,'$.at'),'') AS saved_at,
       coalesce(json_extract(r.value,'$.report.title'),'') AS title
FROM research_projects p
LEFT JOIN research_index_state i ON i.project_id=p.id AND i.owner_id=p.owner_id AND i.revision=p.revision
CROSS JOIN json_each(CASE WHEN json_valid(p.payload) THEN p.payload END,'$.workbench.reports') r
WHERE i.project_id IS NULL AND p.status IN ('active','archived') AND r.type='object'
  AND typeof(r.key)='integer' AND json_type(r.value,'$.id')='text';
--> statement-breakpoint
-- Repeat this single bounded statement until it inserts zero projects.
-- No cursor or external payload can race with a project update.
INSERT INTO research_index_state(project_id,owner_id,revision)
SELECT p.id,p.owner_id,p.revision FROM research_projects p
WHERE p.status IN ('active','archived') AND json_valid(p.payload)
  AND NOT EXISTS (SELECT 1 FROM research_index_state i WHERE i.project_id=p.id)
ORDER BY p.id LIMIT 10;
