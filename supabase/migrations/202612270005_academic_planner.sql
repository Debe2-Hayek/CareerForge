-- Academic planner: one degree plan per student and their own courses. Nothing here is a university's official record.
create table public.degree_plans (
 user_id uuid primary key references auth.users(id) on delete cascade,
 program text not null check (char_length(btrim(program)) between 1 and 160),
 institution text not null default '' check (char_length(institution) <= 160),
 required_credits numeric(5,1) not null check (required_credits > 0 and required_credits <= 600),
 scale text not null default '100' check (scale in ('100', '20', '4', 'letter')),
 pass_mark numeric(5,2) not null default 60 check (pass_mark >= 0 and pass_mark <= case scale when '100' then 100 when '20' then 20 else 4 end),
 repeat_rule text not null default 'last' check (repeat_rule in ('last', 'best', 'all')),
 target_career text check (target_career ~ '^[a-z0-9-]{1,60}$'),
 revision uuid not null default gen_random_uuid(),
 updated_at timestamptz not null default clock_timestamp()
);
create table public.plan_courses (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 code text not null default '' check (code ~ '^[A-Z0-9]{0,12}$'),
 name text not null check (char_length(btrim(name)) between 1 and 160),
 credits numeric(4,1) not null check (credits >= 0 and credits <= 60),
 status text not null default 'planned' check (status in ('planned', 'current', 'passed', 'failed', 'withdrawn')),
 grade text check (grade ~ '^([0-9]{1,3}(\.[0-9]{1,2})?|[ABCD][+-]?|F)$'),
 term text check (term ~ '^(Winter|Spring|Summer|Fall) 20[0-9]{2}$'),
 kind text not null default 'required' check (kind in ('required', 'elective')),
 teaches text[] not null default '{}' check (cardinality(teaches) <= 12 and octet_length(array_to_string(teaches, ',')) <= 1000 and array_position(teaches, null) is null),
 requires text[] not null default '{}' check (cardinality(requires) <= 8 and array_to_string(requires, ',') ~ '^[A-Z0-9,]*$' and octet_length(array_to_string(requires, ',')) <= 110 and array_position(requires, null) is null),
 revision uuid not null default gen_random_uuid(),
 created_at timestamptz not null default clock_timestamp(),
 updated_at timestamptz not null default clock_timestamp(),
 constraint plan_courses_grade_needs_result check (grade is null or status in ('passed', 'failed'))
);
create index plan_courses_user on public.plan_courses (user_id);
-- The same course twice in one term is a slip; in another term it is a repeat.
create unique index plan_courses_once_per_term on public.plan_courses (user_id, code, coalesce(term, '')) where code <> '';

alter table public.degree_plans enable row level security;
alter table public.plan_courses enable row level security;
revoke all on public.degree_plans, public.plan_courses from public, anon, authenticated;
grant select, delete on public.degree_plans, public.plan_courses to authenticated;
grant insert (user_id, program, institution, required_credits, scale, pass_mark, repeat_rule, target_career), update (program, institution, required_credits, scale, pass_mark, repeat_rule, target_career) on public.degree_plans to authenticated;
grant insert (user_id, code, name, credits, status, grade, term, kind, teaches, requires), update (code, name, credits, status, grade, term, kind, teaches, requires) on public.plan_courses to authenticated;
create policy degree_plans_owner on public.degree_plans for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy plan_courses_owner on public.plan_courses for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create function careerforge_internal.guard_academic_record()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
 if tg_op = 'UPDATE' then
  new.revision := gen_random_uuid(); new.updated_at := clock_timestamp();
 elsif tg_table_name = 'plan_courses' then
  perform pg_advisory_xact_lock(hashtextextended('careerforge.courses:' || new.user_id::text, 0));
  if (select count(*) from public.plan_courses c where c.user_id = new.user_id) >= 200 then raise exception 'COURSE_LIMIT_REACHED' using errcode = 'P0001'; end if;
 end if;
 return new;
end $$;
revoke all on function careerforge_internal.guard_academic_record() from public, anon, authenticated;
create trigger degree_plans_guard before update on public.degree_plans for each row execute function careerforge_internal.guard_academic_record();
create trigger plan_courses_guard before insert or update on public.plan_courses for each row execute function careerforge_internal.guard_academic_record();
notify pgrst, 'reload schema';
