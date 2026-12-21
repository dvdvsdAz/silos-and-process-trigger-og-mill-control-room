ALTER TABLE public.mill_processes
  ADD COLUMN first_dry_optional boolean NOT NULL DEFAULT false,
  ADD COLUMN route_times jsonb NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE public.mill_processes
  ADD CONSTRAINT mill_processes_route_times_is_list CHECK (jsonb_typeof(route_times) = 'array');

COMMENT ON COLUMN public.mill_processes.first_dry_optional IS 'When true, a drying done before the planned route starts raises no notice and does not count against the route.';
COMMENT ON COLUMN public.mill_processes.route_times IS 'Optional planned time per route step, in the same order as route: {"minutes": n, "tolerance": n} or null.';