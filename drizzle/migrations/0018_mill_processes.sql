CREATE TABLE public.mill_processes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  process_key text NOT NULL UNIQUE,
  name text NOT NULL,
  needs_cooking boolean NOT NULL DEFAULT false,
  sort_order integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  aliases text[] NOT NULL DEFAULT '{}',
  updated_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT mill_processes_name_length CHECK (char_length(btrim(name)) BETWEEN 1 AND 30),
  CONSTRAINT mill_processes_key_format CHECK (process_key = lower(btrim(process_key)) AND char_length(process_key) BETWEEN 1 AND 30)
);

CREATE UNIQUE INDEX mill_processes_name_unique ON public.mill_processes (lower(btrim(name)));

GRANT SELECT, INSERT, UPDATE ON public.mill_processes TO authenticated;
GRANT ALL ON public.mill_processes TO service_role;

ALTER TABLE public.mill_processes ENABLE ROW LEVEL SECURITY;

CREATE POLICY mill_processes_read_staff ON public.mill_processes
  FOR SELECT TO authenticated
  USING ((SELECT public.is_staff((SELECT auth.uid()))));

CREATE POLICY mill_processes_insert_settings_tab ON public.mill_processes
  FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM public.user_tab_permissions p
    WHERE p.user_id = (SELECT auth.uid()) AND p.tab_path = '/settings'));

CREATE POLICY mill_processes_update_settings_tab ON public.mill_processes
  FOR UPDATE TO authenticated
  USING (EXISTS (SELECT 1 FROM public.user_tab_permissions p
    WHERE p.user_id = (SELECT auth.uid()) AND p.tab_path = '/settings'))
  WITH CHECK (EXISTS (SELECT 1 FROM public.user_tab_permissions p
    WHERE p.user_id = (SELECT auth.uid()) AND p.tab_path = '/settings'));

INSERT INTO public.mill_processes (process_key, name, needs_cooking, sort_order, aliases) VALUES
  ('raw rice', 'Raw rice', false, 1, ARRAY['raw']),
  ('steam rice', 'Steam rice', true, 2, ARRAY['steam']),
  ('boiled', 'Boiled', true, 3, ARRAY['full boiled']),
  ('half boiled', 'Half boiled', true, 4, ARRAY[]::text[]),
  ('double boiled', 'Double boiled', true, 5, ARRAY[]::text[]);