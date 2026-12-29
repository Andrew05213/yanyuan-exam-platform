-- Repeat this single bounded statement until it inserts zero projects.
-- No cursor or external payload can race with a project update.
INSERT INTO research_index_state(project_id,owner_id,revision)
SELECT p.id,p.owner_id,p.revision FROM research_projects p
WHERE p.status IN ('active','archived') AND json_valid(p.payload)
  AND NOT EXISTS (SELECT 1 FROM research_index_state i WHERE i.project_id=p.id)
ORDER BY p.id LIMIT 10;
