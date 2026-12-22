CREATE TABLE public.transfer_destination_rules (
  source_type text PRIMARY KEY CHECK (source_type IN ('paddy_silo','mill_paddy_silo','dryer','cooker','boiler','rice_silo')),
  destination_types text[] NOT NULL DEFAULT '{}' CHECK (cardinality(destination_types) <= 12),
  excluded_ids uuid[] NOT NULL DEFAULT '{}' CHECK (cardinality(excluded_ids) <= 200),
  updated_by uuid,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.transfer_destination_rules TO authenticated;
GRANT ALL ON public.transfer_destination_rules TO service_role;
ALTER TABLE public.transfer_destination_rules ENABLE ROW LEVEL SECURITY;
CREATE POLICY transfer_destination_rules_read_staff ON public.transfer_destination_rules
  FOR SELECT TO authenticated USING ((SELECT public.is_staff((SELECT auth.uid()))));
CREATE POLICY transfer_destination_rules_insert_settings_tab ON public.transfer_destination_rules
  FOR INSERT TO authenticated WITH CHECK (EXISTS (SELECT 1 FROM public.user_tab_permissions p WHERE p.user_id = (SELECT auth.uid()) AND p.tab_path = '/settings'));
CREATE POLICY transfer_destination_rules_update_settings_tab ON public.transfer_destination_rules
  FOR UPDATE TO authenticated
  USING (EXISTS (SELECT 1 FROM public.user_tab_permissions p WHERE p.user_id = (SELECT auth.uid()) AND p.tab_path = '/settings'))
  WITH CHECK (EXISTS (SELECT 1 FROM public.user_tab_permissions p WHERE p.user_id = (SELECT auth.uid()) AND p.tab_path = '/settings'));
CREATE POLICY transfer_destination_rules_delete_settings_tab ON public.transfer_destination_rules
  FOR DELETE TO authenticated USING (EXISTS (SELECT 1 FROM public.user_tab_permissions p WHERE p.user_id = (SELECT auth.uid()) AND p.tab_path = '/settings'));