-- The look's weather tip ("If it rains, swap the sandals for..."), so saved looks keep it.
-- After applying this, add weather_contingency to toRow in src/services/outfit.service.ts.
alter table public.outfits
  add column if not exists weather_contingency text;
