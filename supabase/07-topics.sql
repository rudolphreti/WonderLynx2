-- Reclassify the former Wissen cards. Preserve any category already changed by an editor.
begin;
set local lock_timeout = '4s';

update public.wl_activities as activity
set topic = assignment.topic
from (values
  ('art',    array['WL-016','WL-060','WL-091','WL-105','WL-113']),
  ('music',  array['WL-040']),
  ('sport',  array['WL-095']),
  ('nature', array['WL-006','WL-007','WL-018','WL-038','WL-068','WL-104','WL-119','WL-128','WL-129']),
  ('tech',   array['WL-019','WL-024','WL-033','WL-070']),
  ('social', array['WL-028','WL-029','WL-034','WL-039','WL-042','WL-084','WL-093','WL-116','WL-118','WL-127'])
) as assignment(topic, refs)
where activity.topic = 'science' and activity.ref = any(assignment.refs);

commit;
