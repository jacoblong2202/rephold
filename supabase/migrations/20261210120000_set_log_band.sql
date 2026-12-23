-- Resistance bands have no weight to log, so a band set records which band was used:
-- 1 extra light, 2 light, 3 medium, 4 heavy, 5 extra heavy. Null when not recorded.
-- set_logs already has row level security ("own rows"); a new column is covered by it.
alter table public.set_logs
  add column if not exists band smallint
  constraint set_logs_band_check check (band between 1 and 5);
