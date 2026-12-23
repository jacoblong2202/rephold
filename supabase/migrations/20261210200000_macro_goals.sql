-- Macro goals: optional daily goals for calories, carbs and fat, beside the protein
-- target that was already there. Null means no goal has been set.

alter table public.profiles
  add column calorie_target integer constraint profiles_calorie_target_check check (calorie_target between 800 and 8000),
  add column carbs_target_g integer constraint profiles_carbs_target_g_check check (carbs_target_g between 0 and 1000),
  add column fat_target_g   integer constraint profiles_fat_target_g_check   check (fat_target_g between 0 and 400);
