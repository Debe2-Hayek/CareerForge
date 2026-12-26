-- Application agent, part 1 (report M7): prepares a tailored CV text and letter for one job, for the
-- student to approve. The eleventh AI feature: 15 steps per user per day (an application takes 2 to 5);
-- reserve_ai_run keeps every earlier limit. The agent's state is saved after every step, so a run can
-- continue where it was cut off. One package per job; only the owner can read it. Nothing is submitted.
alter table public.ai_runs drop constraint ai_runs_feature_check;
alter table public.ai_runs add constraint ai_runs_feature_check
 check (feature in ('profile_autofill', 'document_generate', 'evidence_check', 'skill_bank_draft', 'cv_analysis', 'career_analysis', 'interview_questions', 'interview_review', 'assistant_chat', 'project_adapt', 'application_agent'));

create or replace function public.reserve_ai_run(p_feature text, p_input_hash text, p_prompt_version text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
 uid uuid := auth.uid();
 user_limit integer;
 global_limit constant integer := 150;
 used integer;
 global_used integer;
 oldest timestamptz;
 cached jsonb;
 run_id uuid;
begin
 if uid is null then raise exception 'Not authenticated' using errcode = '42501'; end if;
 user_limit := case p_feature when 'profile_autofill' then 5 when 'document_generate' then 5
  when 'evidence_check' then (case when public.careerforge_is_admin() then 60 end)
  when 'skill_bank_draft' then (case when public.careerforge_is_admin() then 20 end)
  when 'cv_analysis' then 5
  when 'career_analysis' then 5
  when 'interview_questions' then 3
  when 'interview_review' then (case when public.careerforge_is_admin() then 40 end)
  when 'assistant_chat' then 20
  when 'project_adapt' then 5
  when 'application_agent' then 15 end;
 if user_limit is null or p_input_hash !~ '^[0-9a-f]{64}$' or p_prompt_version !~ '^[a-z0-9._-]{1,40}$' then
  raise exception 'Invalid AI run' using errcode = '22023';
 end if;
 perform pg_advisory_xact_lock(hashtextextended('careerforge.ai_runs:' || uid::text, 0));
 delete from public.ai_runs where user_id = uid and created_at < clock_timestamp() - interval '30 days';
 select r.output into cached from public.ai_runs r
  where r.user_id = uid and r.feature = p_feature and r.input_hash = p_input_hash
   and r.prompt_version = p_prompt_version and r.status = 'complete'
  order by r.created_at desc limit 1;
 if cached is not null then return jsonb_build_object('status', 'cached', 'output', cached); end if;
 select count(*), min(r.created_at) into used, oldest from public.ai_runs r
  where r.user_id = uid and r.feature = p_feature and r.created_at > clock_timestamp() - interval '24 hours';
 if used >= user_limit then
  return jsonb_build_object('status', 'limited', 'retryAfter',
   greatest(60, ceil(extract(epoch from (oldest + interval '24 hours' - clock_timestamp())))::integer));
 end if;
 perform pg_advisory_xact_lock(hashtextextended('careerforge.ai_runs:global', 0));
 select count(*) into global_used from public.ai_runs r where r.created_at > clock_timestamp() - interval '24 hours';
 if global_used >= global_limit then return jsonb_build_object('status', 'busy'); end if;
 insert into public.ai_runs (user_id, feature, input_hash, prompt_version)
  values (uid, p_feature, p_input_hash, p_prompt_version) returning id into run_id;
 return jsonb_build_object('status', 'reserved', 'runId', run_id, 'remaining', user_limit - used - 1);
end $$;

-- No foreign key to job_postings: an approved application must outlive the listing.
create table public.application_packages (
 user_id uuid not null references auth.users(id) on delete cascade,
 job_id text not null check (job_id ~ '^[A-Za-z0-9_-]{1,100}$'),
 status text not null check (status in ('running', 'stopped', 'review', 'approved', 'declined')),
 state jsonb not null check (jsonb_typeof(state) = 'object' and octet_length(state::text) <= 80000),
 created_at timestamptz not null default clock_timestamp(),
 updated_at timestamptz not null default clock_timestamp(),
 primary key (user_id, job_id)
);
create index application_packages_user_updated on public.application_packages (user_id, updated_at desc);
alter table public.application_packages enable row level security;
revoke all on public.application_packages from public, anon, authenticated;
grant select on public.application_packages to authenticated;
create policy application_packages_owner_select on public.application_packages for select to authenticated
 using ((select auth.uid()) = user_id);

-- Saves the package of one job, or removes it when p_state is null. The oldest fall off after 100.
create or replace function public.save_application_package(p_job_id text, p_status text, p_state jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
 if uid is null then raise exception 'Not authenticated' using errcode = '42501'; end if;
 perform pg_advisory_xact_lock(hashtextextended('careerforge.application_packages:' || uid::text, 0));
 if p_state is null then
  delete from public.application_packages a where a.user_id = uid and a.job_id = p_job_id;
  return;
 end if;
 insert into public.application_packages (user_id, job_id, status, state) values (uid, p_job_id, p_status, p_state)
  on conflict (user_id, job_id) do update set status = excluded.status, state = excluded.state, updated_at = clock_timestamp();
 delete from public.application_packages a where a.user_id = uid and a.job_id in (
  select o.job_id from public.application_packages o where o.user_id = uid order by o.updated_at desc offset 100);
end $$;
revoke all on function public.save_application_package(text, text, jsonb) from public, anon;
grant execute on function public.save_application_package(text, text, jsonb) to authenticated;
