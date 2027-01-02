-- "Add a job": a student keeps a job they found somewhere else (LinkedIn, a WhatsApp group, a friend).
-- It lives beside the other postings, so My jobs, the writer and My results work with it, but it is private:
-- only its owner can read it, no search, count, import or admin page sees it, and it goes when the owner removes it.
-- fetched_at stays empty: everything public asks for a recent fetched_at, so an own job can never count as a listing.

alter table public.job_postings
 add column owner_id uuid references auth.users(id) on delete cascade,
 add column apply_email text,
 drop constraint job_postings_source_check,
 drop constraint job_postings_live_fields_check,
 drop constraint job_postings_description_check;
alter table public.job_postings
 add constraint job_postings_source_check check (source in ('fictional', 'careerforge', 'own', 'himalayas', 'greenhouse', 'workable', 'lever', 'ashby', 'jobicy', 'remotive', 'arbeitnow', 'jooble')),
 add constraint job_postings_live_fields_check check (
  (source = 'fictional' and is_fictional and external_id is null and source_url is null and apply_url is null and fetched_at is null)
  or (source = 'own' and not is_fictional and external_id is null and fetched_at is null and source_url is null
   and (apply_url is null or (apply_url ~ '^https://' and char_length(apply_url) <= 2000)))
  or (source not in ('fictional', 'own') and not is_fictional and region is not null and fetched_at is not null
   and external_id is not null and char_length(external_id) between 1 and 200
   and source_url ~ '^https://' and char_length(source_url) <= 2000
   and apply_url ~ '^https://' and char_length(apply_url) <= 2000)
 ),
 -- The whole text of an own job is kept; listings from elsewhere keep the start of it.
 add constraint job_postings_description_check check (char_length(description) between 1 and case when source = 'own' then 12000 else 4000 end),
 add constraint job_postings_owner_check check ((source = 'own') = (owner_id is not null)),
 add constraint job_postings_apply_email_check check (apply_email is null or (source = 'own' and char_length(apply_email) <= 254 and apply_email ~ '^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$'));
create index job_postings_owner_idx on public.job_postings (owner_id) where owner_id is not null;

-- Deleting an account removes its own jobs and its list together, in any order.
alter table public.saved_jobs drop constraint saved_jobs_job_id_fkey;
alter table public.saved_jobs add constraint saved_jobs_job_id_fkey foreign key (job_id) references public.job_postings(id);

drop policy job_postings_visible on public.job_postings;
create policy job_postings_visible on public.job_postings for select to authenticated using (
 owner_id = (select auth.uid())
 or (owner_id is null and (public.careerforge_job_is_current(job_postings)
  or exists (select 1 from public.saved_jobs s where s.job_id = job_postings.id and s.user_id = (select auth.uid()))))
);
drop policy job_postings_admin_select on public.job_postings;
create policy job_postings_admin_select on public.job_postings for select to authenticated using (owner_id is null and (select public.careerforge_is_admin()));
drop policy job_postings_import on public.job_postings;
create policy job_postings_import on public.job_postings to careerforge_job_importer using (source not in ('fictional', 'careerforge', 'own')) with check (source not in ('fictional', 'careerforge', 'own'));

create or replace function public.careerforge_guard_saved_job()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
 if not exists (select 1 from public.job_postings j where j.id = new.job_id and (j.owner_id = new.user_id or (j.owner_id is null and public.careerforge_job_is_current(j)))) then
  raise exception 'Job is unavailable for saving' using errcode = '23514';
 end if;
 return new;
end;
$$;

-- The import and the admin tools work on listings. Each of these functions gets the one extra condition; the rest stays as it was.
do $$
declare f record; v_def text; v_new text;
begin
 for f in select * from (values
  ('public.finish_job_import()', $a$('fictional', 'careerforge')$a$, $b$('fictional', 'careerforge', 'own')$b$),
  ('public.save_skill(text,text[])', $a$('fictional', 'careerforge')$a$, $b$('fictional', 'careerforge', 'own')$b$),
  ('public.delete_skill(text,boolean)', $a$('fictional', 'careerforge')$a$, $b$('fictional', 'careerforge', 'own')$b$),
  ('public.set_admin_job_hidden(text,boolean)', $a$where t.id = p_id for update$a$, $b$where t.id = p_id and t.owner_id is null for update$b$),
  ('public.delete_admin_job(text)', $a$where t.id = p_id for update$a$, $b$where t.id = p_id and t.owner_id is null for update$b$),
  ('public.save_admin_job(text,jsonb)', $a$where j.id = p_id for update$a$, $b$where j.id = p_id and j.owner_id is null for update$b$),
  ('public.export_my_data()', $a$ 'job_preferences', ($a$, $b$ 'jobs_you_added', (select jsonb_agg(jsonb_build_object('title', j.title, 'company', j.company, 'location', j.location, 'work_mode', j.work_mode, 'employment_type', j.employment_type,
     'experience_level', j.experience_level, 'salary', j.salary_text, 'skills', j.skills, 'last_day', j.expires_at, 'link', j.apply_url, 'apply_email', j.apply_email, 'description', j.description, 'created_at', j.created_at) order by j.created_at)
    from public.job_postings j where j.owner_id = uid),
  'job_preferences', ($b$)
 ) as x(name, was, becomes) loop
  v_def := pg_get_functiondef(f.name::regprocedure);
  v_new := replace(v_def, f.was, f.becomes);
  if v_new = v_def then raise exception 'Nothing to change in %', f.name; end if;
  execute v_new;
 end loop;
end $$;

-- Adds a job of one's own and puts it in My jobs, or edits it. An id that is given but gone is a removed job that is put back.
create function public.save_own_job(p_id text, p jsonb) returns text language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); v_id text := p_id; v_skills text[]; was public.job_postings;
begin
 if uid is null then raise exception 'Not authenticated' using errcode = '42501'; end if;
 if jsonb_typeof(p) is distinct from 'object' or octet_length(p::text) > 64000 or (p_id is not null and p_id !~ '^own-[0-9a-f]{24}$') then raise exception 'Invalid job' using errcode = '22023'; end if;
 perform pg_advisory_xact_lock(hashtextextended('careerforge.own_jobs:' || uid::text, 0));
 select coalesce(array_agg(btrim(value)), '{}') into v_skills from jsonb_array_elements_text(p->'skills') where btrim(value) <> '';
 if p_id is not null then
  select * into was from public.job_postings j where j.id = p_id for update;
  if found and was.owner_id is distinct from uid then raise exception 'Job not found' using errcode = 'P0002'; end if;
 end if;
 if was.id is null then
  if (select count(*) from public.job_postings j where j.owner_id = uid) >= 200 then raise exception 'Too many own jobs' using errcode = '54000'; end if;
  v_id := coalesce(p_id, 'own-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 24));
  insert into public.job_postings (id, owner_id, source, is_fictional, title, company, initials, color, location, work_mode, employment_type, experience_level, field, region, skills, description, salary_text, apply_url, apply_email, expires_at)
  values (v_id, uid, 'own', false, btrim(p->>'title'), btrim(p->>'company'), p->>'initials', p->>'color', btrim(p->>'location'), p->>'mode', p->>'type', nullif(p->>'level', ''), coalesce(nullif(p->>'field', ''), 'other'), nullif(p->>'region', ''),
   v_skills, btrim(p->>'description'), nullif(btrim(coalesce(p->>'salary', '')), ''), nullif(p->>'applyUrl', ''), nullif(p->>'applyEmail', ''), (p->>'expiresAt')::timestamptz);
 else
  update public.job_postings j set title = btrim(p->>'title'), company = btrim(p->>'company'), initials = p->>'initials', color = p->>'color', location = btrim(p->>'location'), work_mode = p->>'mode', employment_type = p->>'type',
   experience_level = nullif(p->>'level', ''), field = coalesce(nullif(p->>'field', ''), 'other'), region = nullif(p->>'region', ''), skills = v_skills, description = btrim(p->>'description'),
   salary_text = nullif(btrim(coalesce(p->>'salary', '')), ''), apply_url = nullif(p->>'applyUrl', ''), apply_email = nullif(p->>'applyEmail', ''), expires_at = (p->>'expiresAt')::timestamptz, updated_at = now()
   where j.id = p_id;
 end if;
 insert into public.saved_jobs (user_id, job_id) values (uid, v_id) on conflict (user_id, job_id) do nothing;
 return v_id;
end $$;
revoke all on function public.save_own_job(text, jsonb) from public, anon;
grant execute on function public.save_own_job(text, jsonb) to authenticated;

-- Removing it from My jobs removes the job itself: nobody else uses it.
create function careerforge_internal.remove_own_job() returns trigger language plpgsql security definer set search_path = '' as $$
begin
 delete from public.job_postings j where j.id = old.job_id and j.owner_id = old.user_id;
 return null;
end $$;
revoke all on function careerforge_internal.remove_own_job() from public, anon, authenticated;
create trigger careerforge_own_job_goes after delete on public.saved_jobs for each row execute function careerforge_internal.remove_own_job();

-- Reading a pasted job with AI: 30 a day per student.
alter table public.ai_runs drop constraint ai_runs_feature_check;
alter table public.ai_runs add constraint ai_runs_feature_check
 check (feature in ('profile_autofill', 'document_generate', 'evidence_check', 'skill_bank_draft', 'cv_analysis', 'career_analysis', 'interview_questions', 'interview_review', 'assistant_chat', 'project_adapt', 'application_agent', 'job_read'));
do $$
declare v_def text := pg_get_functiondef('public.reserve_ai_run(text,text,text)'::regprocedure);
begin
 if position($a$when 'application_agent' then 60 end$a$ in v_def) = 0 then raise exception 'reserve_ai_run changed'; end if;
 execute replace(v_def, $a$when 'application_agent' then 60 end$a$, $b$when 'application_agent' then 60
  when 'job_read' then 30 end$b$);
end $$;

notify pgrst, 'reload schema';
