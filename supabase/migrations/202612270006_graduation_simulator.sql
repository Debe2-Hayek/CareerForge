-- Graduation simulator: when a course runs, and how many credits fit in one term. What-if choices are never stored.
alter table public.plan_courses add column offered text[] not null default '{}'
 constraint plan_courses_offered_check check (offered <@ array['Fall', 'Spring', 'Summer'] and cardinality(offered) <= 3 and array_position(offered, null) is null);
alter table public.degree_plans add column term_credits numeric(4,1) not null default 15 constraint degree_plans_term_credits_check check (term_credits between 1 and 60),
 add column summer_credits numeric(4,1) not null default 0 constraint degree_plans_summer_credits_check check (summer_credits between 0 and 60);
grant insert (offered), update (offered) on public.plan_courses to authenticated;
grant insert (term_credits, summer_credits), update (term_credits, summer_credits) on public.degree_plans to authenticated;
notify pgrst, 'reload schema';
