CREATE TABLE IF NOT EXISTS public.uploaded_rows_archive (
    archive_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    archived_at timestamp with time zone NOT NULL DEFAULT now(),
    row_data jsonb NOT NULL,
    source_table text NOT NULL
);

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.uploaded_rows_archive TO authenticated;
GRANT ALL ON TABLE public.uploaded_rows_archive TO service_role;

ALTER TABLE public.uploaded_rows_archive ENABLE ROW LEVEL SECURITY;

CREATE POLICY "uploaded_rows_archive_staff_select"
    ON public.uploaded_rows_archive
    FOR SELECT TO authenticated
    USING ((SELECT public.is_staff((SELECT auth.uid()))));

CREATE POLICY "uploaded_rows_archive_staff_insert"
    ON public.uploaded_rows_archive
    FOR INSERT TO authenticated
    WITH CHECK ((SELECT public.is_staff((SELECT auth.uid()))));

CREATE POLICY "uploaded_rows_archive_staff_update"
    ON public.uploaded_rows_archive
    FOR UPDATE TO authenticated
    USING ((SELECT public.is_staff((SELECT auth.uid()))))
    WITH CHECK ((SELECT public.is_staff((SELECT auth.uid()))));

CREATE POLICY "uploaded_rows_archive_staff_delete"
    ON public.uploaded_rows_archive
    FOR DELETE TO authenticated
    USING ((SELECT public.is_staff((SELECT auth.uid()))));