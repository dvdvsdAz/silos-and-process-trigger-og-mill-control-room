-- Two read-only helpers the Plant and batch history screens call; they were not
-- included in the repository's SQL files and are rebuilt here from how the app uses them.

-- Every stage a batch has been through, nearest first, as one list.
CREATE OR REPLACE FUNCTION public.batch_history(p_batch_id uuid)
RETURNS jsonb
LANGUAGE sql
STABLE
SET search_path TO 'public'
AS $function$
  SELECT COALESCE(jsonb_agg(stage.s ORDER BY stage.n), '[]'::jsonb)
  FROM public.batch_history_stages(p_batch_id, 0) WITH ORDINALITY AS stage(s, n);
$function$;

-- Total drying, boiling and steaming time for each of the given batches.
CREATE OR REPLACE FUNCTION public.batch_process_summary(p_batch_ids uuid[])
RETURNS TABLE(batch_id uuid, dry_seconds bigint, boil_seconds bigint, steam_seconds bigint)
LANGUAGE sql
STABLE
SET search_path TO 'public'
AS $function$
  SELECT ids.id, totals.dry_seconds, totals.boil_seconds, totals.steam_seconds
  FROM (SELECT DISTINCT id FROM unnest(p_batch_ids) AS u(id) WHERE id IS NOT NULL) AS ids
  CROSS JOIN LATERAL public.batch_process_seconds(ids.id, 0) AS totals;
$function$;

REVOKE ALL ON FUNCTION public.batch_history(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.batch_history_stages(uuid, integer) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.batch_process_summary(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.batch_history(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.batch_history_stages(uuid, integer) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.batch_process_summary(uuid[]) TO authenticated, service_role;