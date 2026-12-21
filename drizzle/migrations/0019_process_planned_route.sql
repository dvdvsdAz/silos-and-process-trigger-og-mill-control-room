ALTER TABLE public.mill_processes
  ADD COLUMN route jsonb NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE public.mill_processes
  ADD CONSTRAINT mill_processes_route_shape
  CHECK (jsonb_typeof(route) = 'array' AND jsonb_array_length(route) <= 8);

COMMENT ON COLUMN public.mill_processes.route IS 'Optional planned steps in order, each "dry", "boil" or "steam". Empty means no plan. Only used to show a notice; never blocks.';
COMMENT ON COLUMN public.mill_processes.needs_cooking IS 'DEPRECATED: replaced by the optional route; no longer read by the app.';