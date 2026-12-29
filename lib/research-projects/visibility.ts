// Directory results, detail and the compare-and-set all use the same live
// checks. Neither the directory nor an archive entry conveys permission.
export const membershipScope = `p.owner_id=? OR (p.status='active'
  AND EXISTS (SELECT 1 FROM json_each(CASE WHEN json_valid(p.payload) THEN p.payload END,'$.members') m
    WHERE m.type='object' AND json_extract(m.value,'$.userId')=? AND json_extract(m.value,'$.state') IN ('active','pending'))
  AND EXISTS (SELECT 1 FROM research_memberships WHERE user_id=p.owner_id AND state='active' AND role IN ('member','moderator'))
  AND EXISTS (SELECT 1 FROM research_memberships WHERE user_id=? AND state='active' AND role IN ('member','moderator'))
  AND NOT EXISTS (SELECT 1 FROM research_blocks WHERE (blocker_id=p.owner_id AND blocked_id=?) OR (blocker_id=? AND blocked_id=p.owner_id)))`
export const scopeArgs = (actor: string) => [actor, actor, actor, actor, actor]

export const eligiblePair = `SELECT 1 FROM research_memberships a JOIN research_memberships b
  ON b.user_id=? AND b.state='active' AND b.role IN ('member','moderator')
  WHERE a.user_id=? AND a.state='active' AND a.role IN ('member','moderator')
  AND (?=0 OR a.mute_until IS NULL OR a.mute_until<=?)
  AND NOT EXISTS (SELECT 1 FROM research_blocks WHERE (blocker_id=a.user_id AND blocked_id=b.user_id)
    OR (blocker_id=b.user_id AND blocked_id=a.user_id))`
export const pairArgs = (sender: string, recipient: string, inviting: boolean) =>
  [recipient, sender, inviting ? 1 : 0, new Date().toISOString()]
