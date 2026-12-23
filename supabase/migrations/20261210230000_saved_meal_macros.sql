-- A saved meal can now carry the full numbers of the food it was saved from.
-- Older saved meals keep only their protein, so every new column allows null.
alter table public.saved_meals
  add column calories integer check (calories is null or (calories >= 0 and calories <= 5000)),
  add column carbs_g integer check (carbs_g is null or (carbs_g >= 0 and carbs_g <= 1000)),
  add column fat_g integer check (fat_g is null or (fat_g >= 0 and fat_g <= 500)),
  add column thumb text check (thumb is null or length(thumb) <= 20000);

-- Match the limit protein_logs uses, so any logged thumbnail can be saved with a meal.
alter table public.saved_meals drop constraint saved_meals_thumb_check;
alter table public.saved_meals add constraint saved_meals_thumb_check check (thumb is null or char_length(thumb) <= 24000);
