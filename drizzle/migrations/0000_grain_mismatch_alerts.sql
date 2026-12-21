ALTER TABLE public.mill_settings
  ADD COLUMN IF NOT EXISTS alert_variety_mismatch boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS alert_process_mismatch boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS alert_process_done_mismatch boolean NOT NULL DEFAULT true;

CREATE TABLE public.grain_mismatch_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid NOT NULL,
  created_by_name text NOT NULL DEFAULT '',
  movement text NOT NULL,
  destination_place_id uuid,
  destination_name text NOT NULL,
  kinds text[] NOT NULL,
  inside text[] NOT NULL DEFAULT '{}',
  incoming text[] NOT NULL DEFAULT '{}',
  notified boolean NOT NULL DEFAULT false,
  CONSTRAINT grain_mismatch_events_kinds_check
    CHECK (cardinality(kinds) > 0 AND kinds <@ ARRAY['variety','process','process_done']::text[])
);
CREATE INDEX grain_mismatch_events_created_at_idx ON public.grain_mismatch_events (created_at DESC);

GRANT SELECT, INSERT ON public.grain_mismatch_events TO authenticated;
GRANT ALL ON public.grain_mismatch_events TO service_role;

ALTER TABLE public.grain_mismatch_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY "grain_mismatch_events_read_staff" ON public.grain_mismatch_events
  FOR SELECT TO authenticated
  USING ((SELECT public.is_staff((SELECT auth.uid()))));

CREATE POLICY "grain_mismatch_events_insert_own" ON public.grain_mismatch_events
  FOR INSERT TO authenticated
  WITH CHECK (created_by = (SELECT auth.uid()) AND (SELECT public.is_staff((SELECT auth.uid()))));