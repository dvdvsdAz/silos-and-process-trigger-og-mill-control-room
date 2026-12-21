ALTER TABLE public.mill_settings
  ADD COLUMN time_check_dry boolean NOT NULL DEFAULT false,
  ADD COLUMN time_check_boil boolean NOT NULL DEFAULT false,
  ADD COLUMN time_check_steam boolean NOT NULL DEFAULT false,
  ADD COLUMN time_tolerance_dry_min integer NOT NULL DEFAULT 15 CHECK (time_tolerance_dry_min BETWEEN 0 AND 1440),
  ADD COLUMN time_tolerance_boil_min integer NOT NULL DEFAULT 15 CHECK (time_tolerance_boil_min BETWEEN 0 AND 1440),
  ADD COLUMN time_tolerance_steam_min integer NOT NULL DEFAULT 15 CHECK (time_tolerance_steam_min BETWEEN 0 AND 1440);