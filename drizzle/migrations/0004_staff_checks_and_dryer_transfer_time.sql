-- Pieces the app relies on that were not included in the repository's SQL files.

-- Any account that has been given at least one role is staff.
CREATE OR REPLACE FUNCTION public.is_staff(_user_id uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id)
$$;
REVOKE ALL ON FUNCTION public.is_staff(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_staff(uuid) TO authenticated, service_role;

-- The sign-in page asks this before anyone is signed in, to offer first-time Owner setup.
-- It answers yes or no only.
CREATE OR REPLACE FUNCTION public.owner_exists() RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE role = 'owner')
$$;
REVOKE ALL ON FUNCTION public.owner_exists() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.owner_exists() TO anon, authenticated, service_role;

-- When a load waiting at a dryer was marked as transferred.
ALTER TABLE public.dryer_holding_entries
  ADD COLUMN IF NOT EXISTS transferred_at timestamptz;