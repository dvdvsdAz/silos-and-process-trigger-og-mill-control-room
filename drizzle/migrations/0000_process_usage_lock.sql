CREATE OR REPLACE FUNCTION public.mill_process_token(p_value text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT regexp_replace(lower(btrim(coalesce(p_value, ''))), '[\s\-_]+', ' ', 'g');
$$;

-- How many records carry each process, matched the way the app matches them:
-- by saved value, by current name or by an earlier name, ignoring spacing and case.
CREATE OR REPLACE FUNCTION public.mill_process_usage()
RETURNS TABLE (process_key text, record_count bigint)
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  WITH names AS (
    SELECT p.process_key AS key, 1 AS rank, public.mill_process_token(p.process_key) AS token FROM public.mill_processes p
    UNION ALL
    SELECT p.process_key, 2, public.mill_process_token(p.name) FROM public.mill_processes p
    UNION ALL
    SELECT p.process_key, 3, public.mill_process_token(a) FROM public.mill_processes p, unnest(p.aliases) AS a
  ),
  lookup AS (
    SELECT DISTINCT ON (compact) key, compact
    FROM (SELECT key, rank, replace(token, ' ', '') AS compact FROM names WHERE token <> '') n
    ORDER BY compact, rank, key
  ),
  used AS (
    SELECT process AS value FROM public.paddy_batches
    UNION ALL SELECT process FROM public.paddy_issued_for_production
    UNION ALL SELECT process FROM public.plant_batches
    UNION ALL SELECT process FROM public.dried_plant_batches
    UNION ALL SELECT process FROM public.cooked_plant_batches
    UNION ALL SELECT process FROM public.cooker_plant_batches
    UNION ALL SELECT process FROM public.cooker_operations
    UNION ALL SELECT source_process FROM public.cooker_operations
    UNION ALL SELECT process FROM public.drying_events
    UNION ALL SELECT process FROM public.mill_transfers
    UNION ALL SELECT process FROM public.polishing_runs
    UNION ALL SELECT process FROM public.production_runs
    UNION ALL SELECT process FROM public.rice_batches
    UNION ALL SELECT loading_process FROM public.storage_places
  ),
  counted AS (
    SELECT l.key, count(*) AS total
    FROM used u
    JOIN lookup l ON l.compact = replace(public.mill_process_token(u.value), ' ', '')
    WHERE u.value IS NOT NULL AND btrim(u.value) <> ''
    GROUP BY l.key
  )
  SELECT p.process_key, coalesce(c.total, 0)::bigint
  FROM public.mill_processes p
  LEFT JOIN counted c ON c.key = p.process_key;
$$;

REVOKE EXECUTE ON FUNCTION public.mill_process_usage() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mill_process_usage() TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.guard_mill_process_in_use()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_count bigint;
BEGIN
  IF TG_OP = 'UPDATE'
     AND NEW.name IS NOT DISTINCT FROM OLD.name
     AND NEW.process_key IS NOT DISTINCT FROM OLD.process_key
     AND NEW.aliases IS NOT DISTINCT FROM OLD.aliases THEN
    RETURN NEW;
  END IF;

  SELECT u.record_count INTO v_count
  FROM public.mill_process_usage() u
  WHERE u.process_key = OLD.process_key;

  IF coalesce(v_count, 0) > 0 THEN
    RAISE EXCEPTION 'Process "%" has % record(s) against it and cannot be renamed or deleted', OLD.name, v_count
      USING ERRCODE = 'check_violation';
  END IF;

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS mill_processes_guard_in_use ON public.mill_processes;
CREATE TRIGGER mill_processes_guard_in_use
  BEFORE UPDATE OR DELETE ON public.mill_processes
  FOR EACH ROW EXECUTE FUNCTION public.guard_mill_process_in_use();

GRANT DELETE ON public.mill_processes TO authenticated;

DROP POLICY IF EXISTS mill_processes_delete_settings_tab ON public.mill_processes;
CREATE POLICY mill_processes_delete_settings_tab ON public.mill_processes
  FOR DELETE TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.user_tab_permissions p
    WHERE p.user_id = (SELECT auth.uid()) AND p.tab_path = '/settings'
  ));