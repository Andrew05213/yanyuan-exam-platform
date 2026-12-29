-- Resume in small batches. An original is never changed by this statement.
INSERT INTO research_project_directory(project_id,owner_id,revision,title,question)
SELECT p.id,p.owner_id,p.revision,json_extract(p.payload,'$.title'),json_extract(p.payload,'$.question')
FROM research_projects p
WHERE p.status IN ('active','archived') AND json_valid(p.payload)
  AND NOT EXISTS (SELECT 1 FROM research_project_directory d WHERE d.project_id=p.id)
ORDER BY p.id LIMIT 10;
