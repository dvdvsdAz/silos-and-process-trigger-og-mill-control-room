ALTER TABLE public.mill_settings
  ADD COLUMN alert_route_departure boolean NOT NULL DEFAULT true;

CREATE TABLE public.route_departure_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid NOT NULL,
  created_by_name text NOT NULL DEFAULT '',
  batch_ids uuid[] NOT NULL,
  next_step text NOT NULL,
  notices text[] NOT NULL DEFAULT '{}',
  muted boolean NOT NULL DEFAULT false,
  notified boolean NOT NULL DEFAULT false,
  CONSTRAINT route_departure_events_batches_check CHECK (cardinality(batch_ids) BETWEEN 1 AND 20),
  CONSTRAINT route_departure_events_step_check CHECK (next_step IN ('dry', 'boil', 'steam'))
);

GRANT SELECT, INSERT ON public.route_departure_events TO authenticated;
GRANT ALL ON public.route_departure_events TO service_role;

ALTER TABLE public.route_departure_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY route_departure_events_read_staff ON public.route_departure_events
  FOR SELECT TO authenticated
  USING ((SELECT public.is_staff((SELECT auth.uid()))));

CREATE POLICY route_departure_events_insert_own ON public.route_departure_events
  FOR INSERT TO authenticated
  WITH CHECK (created_by = (SELECT auth.uid()) AND (SELECT public.is_staff((SELECT auth.uid()))));

CREATE INDEX route_departure_events_created_at_idx ON public.route_departure_events (created_at DESC);
CREATE INDEX route_departure_events_muted_batches_idx ON public.route_departure_events USING gin (batch_ids) WHERE muted;

-- Every id a batch has had on its way here: itself and what it was drawn from.
-- Follows the same sources as batch_history_stages.
CREATE OR REPLACE FUNCTION public.batch_lineage_ids(p_batch_id uuid, p_depth integer DEFAULT 0)
RETURNS SETOF uuid
LANGUAGE plpgsql
STABLE
SET search_path TO 'public'
AS $function$
DECLARE
  v_sources uuid[] := ARRAY[]::uuid[];
  v_source uuid;
  v_operation uuid;
BEGIN
  IF p_batch_id IS NULL OR p_depth > 8 THEN
    RETURN;
  END IF;
  RETURN NEXT p_batch_id;

  IF EXISTS (SELECT 1 FROM public.dried_plant_batches AS d WHERE d.id = p_batch_id) THEN
    SELECT COALESCE(array_agg(DISTINCT COALESCE(s.plant_batch_id, s.dried_source_batch_id, s.cooked_plant_batch_id)), ARRAY[]::uuid[])
    INTO v_sources
    FROM public.dried_plant_batch_sources AS s
    WHERE s.dried_plant_batch_id = p_batch_id;
  ELSIF EXISTS (SELECT 1 FROM public.plant_batches AS pb WHERE pb.id = p_batch_id) THEN
    SELECT COALESCE(array_agg(DISTINCT a.source_batch_id), ARRAY[]::uuid[])
    INTO v_sources
    FROM public.plant_batch_source_allocations AS a
    WHERE a.plant_batch_id = p_batch_id AND a.source_batch_id IS NOT NULL;
  ELSE
    SELECT c.cooker_operation_id INTO v_operation
    FROM public.cooked_plant_batches AS c WHERE c.id = p_batch_id;
    IF v_operation IS NULL THEN
      SELECT c.cooker_operation_id INTO v_operation
      FROM public.cooker_plant_batches AS c WHERE c.id = p_batch_id;
    END IF;
    IF v_operation IS NULL THEN
      SELECT o.id INTO v_operation FROM public.cooker_operations AS o WHERE o.id = p_batch_id;
    END IF;
    IF v_operation IS NOT NULL THEN
      IF v_operation <> p_batch_id THEN
        RETURN NEXT v_operation;
      END IF;
      SELECT COALESCE(array_agg(DISTINCT COALESCE(s.plant_batch_id, s.dried_plant_batch_id)), ARRAY[]::uuid[])
      INTO v_sources
      FROM public.cooker_operation_sources AS s
      WHERE s.cooker_operation_id = v_operation
        AND COALESCE(s.plant_batch_id, s.dried_plant_batch_id) IS NOT NULL;
    END IF;
  END IF;

  FOREACH v_source IN ARRAY v_sources
  LOOP
    CONTINUE WHEN v_source IS NULL OR v_source = p_batch_id;
    RETURN QUERY SELECT l FROM public.batch_lineage_ids(v_source, p_depth + 1) AS l;
  END LOOP;
END;
$function$;

-- Which of these batches have had their route warnings turned off, now or at an earlier stage.
CREATE OR REPLACE FUNCTION public.route_muted_batches(p_batch_ids uuid[])
RETURNS uuid[]
LANGUAGE sql
STABLE
SET search_path TO 'public'
AS $function$
  SELECT COALESCE(array_agg(b.id), ARRAY[]::uuid[])
  FROM unnest(p_batch_ids) AS b(id)
  WHERE EXISTS (
    SELECT 1
    FROM public.route_departure_events AS e
    WHERE e.muted
      AND e.batch_ids && ARRAY(SELECT public.batch_lineage_ids(b.id))
  );
$function$;

REVOKE ALL ON FUNCTION public.batch_lineage_ids(uuid, integer) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.route_muted_batches(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.batch_lineage_ids(uuid, integer) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.route_muted_batches(uuid[]) TO authenticated, service_role;