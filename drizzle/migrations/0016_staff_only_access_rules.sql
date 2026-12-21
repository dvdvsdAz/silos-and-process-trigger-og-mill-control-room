-- Access rules that let every signed-in account through now require the account to be staff
-- (to have been given a role by the Owner).

-- 1. Mill data tables: staff only.
DO $$
DECLARE p record;
BEGIN
  FOR p IN
    SELECT tablename, policyname, qual, with_check
    FROM pg_policies
    WHERE schemaname = 'public'
      AND 'authenticated' = ANY (roles)
      AND (qual = 'true' OR with_check = 'true')
      AND tablename NOT IN ('profiles', 'user_roles')
    ORDER BY tablename, policyname
  LOOP
    EXECUTE format(
      'ALTER POLICY %I ON public.%I%s%s',
      p.policyname, p.tablename,
      CASE WHEN p.qual = 'true' THEN ' USING ((SELECT public.is_staff((SELECT auth.uid()))))' ELSE '' END,
      CASE WHEN p.with_check = 'true' THEN ' WITH CHECK ((SELECT public.is_staff((SELECT auth.uid()))))' ELSE '' END
    );
  END LOOP;
END $$;

-- 2. Profiles: your own, or everyone's if you are staff (names are shown beside records).
ALTER POLICY p_sel ON public.profiles
  USING (id = (SELECT auth.uid()) OR (SELECT public.is_staff((SELECT auth.uid()))));

-- 3. Roles: your own, or everyone's if you are the Owner.
ALTER POLICY ur_sel ON public.user_roles
  USING (user_id = (SELECT auth.uid()) OR (SELECT public.is_owner((SELECT auth.uid()))));

-- 4. Analysis records: only the person who recorded one may delete it.
ALTER POLICY analysis_records_delete_auth ON public.analysis_records
  USING (created_by = (SELECT auth.uid()));

-- 5. Godown photos and payment proofs: staff only.
ALTER POLICY godown_photos_auth_read ON storage.objects
  USING (bucket_id = 'godown-photos' AND (SELECT public.is_staff((SELECT auth.uid()))));
ALTER POLICY godown_photos_auth_insert ON storage.objects
  WITH CHECK (bucket_id = 'godown-photos' AND (SELECT public.is_staff((SELECT auth.uid()))));
ALTER POLICY godown_photos_auth_update ON storage.objects
  USING (bucket_id = 'godown-photos' AND (SELECT public.is_staff((SELECT auth.uid()))))
  WITH CHECK (bucket_id = 'godown-photos' AND (SELECT public.is_staff((SELECT auth.uid()))));
ALTER POLICY godown_photos_auth_delete ON storage.objects
  USING (bucket_id = 'godown-photos' AND (SELECT public.is_staff((SELECT auth.uid()))));
ALTER POLICY payment_proofs_auth_read ON storage.objects
  USING (bucket_id = 'payment-proofs' AND (SELECT public.is_staff((SELECT auth.uid()))));
ALTER POLICY payment_proofs_auth_insert ON storage.objects
  WITH CHECK (bucket_id = 'payment-proofs' AND (SELECT public.is_staff((SELECT auth.uid()))));
ALTER POLICY payment_proofs_auth_update ON storage.objects
  USING (bucket_id = 'payment-proofs' AND (SELECT public.is_staff((SELECT auth.uid()))))
  WITH CHECK (bucket_id = 'payment-proofs' AND (SELECT public.is_staff((SELECT auth.uid()))));

-- 6. Master reset and its backup run only from the server, after it has confirmed the Owner.
DO $$
DECLARE
  f record;
  v_def text;
  v_old constant text := 'IF NOT public.is_owner(auth.uid()) THEN';
  v_new constant text := 'IF auth.role() IS DISTINCT FROM ''service_role'' AND NOT public.is_owner(auth.uid()) THEN';
BEGIN
  FOR f IN
    SELECT p.oid, p.proname
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname IN ('master_reset', 'export_master_reset_backup')
  LOOP
    v_def := pg_get_functiondef(f.oid);
    IF position(v_old IN v_def) = 0 THEN
      RAISE EXCEPTION 'Owner check not found in %', f.proname;
    END IF;
    EXECUTE replace(v_def, v_old, v_new);
  END LOOP;
END $$;

REVOKE EXECUTE ON FUNCTION public.master_reset() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.export_master_reset_backup() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.master_reset() TO service_role;
GRANT EXECUTE ON FUNCTION public.export_master_reset_backup() TO service_role;