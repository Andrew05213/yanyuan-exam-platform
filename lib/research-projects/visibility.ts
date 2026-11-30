export const membershipScope="p.owner_id=? OR (p.status='active'"+
  " AND EXISTS(SELECT 1 FROM json_each(p.payload,'$.members') m WHERE json_extract(m.value,'$.userId')=? AND json_extract(m.value,'$.state') IN ('active','pending'))"+
  " AND EXISTS(SELECT 1 FROM research_memberships WHERE user_id=p.owner_id AND state='active' AND role IN ('member','moderator'))"+
  " AND EXISTS(SELECT 1 FROM research_memberships WHERE user_id=? AND state='active' AND role IN ('member','moderator'))"+
  " AND NOT EXISTS(SELECT 1 FROM research_blocks WHERE (blocker_id=p.owner_id AND blocked_id=?) OR (blocker_id=? AND blocked_id=p.owner_id)))";
export const scopeArgs=(actor:string)=>[actor,actor,actor,actor,actor];
