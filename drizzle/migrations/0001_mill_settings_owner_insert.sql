GRANT INSERT ON public.mill_settings TO authenticated;
CREATE POLICY "ms_insert_owner" ON public.mill_settings
  FOR INSERT TO authenticated
  WITH CHECK (id = 1 AND public.is_owner((SELECT auth.uid())));
INSERT INTO public.mill_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;