-- Admin pages (report FR-A.1, FR-A.3 to FR-A.5): job postings, sources, statistics and one log of every admin action.
-- Everything is done by functions that check the role themselves, so the API check is not the only one.

-- ---------- The action log ----------
create table public.admin_log (
 id bigint generated always as identity primary key,
 at timestamptz not null default clock_timestamp(),
 -- Emptied when the admin's account is deleted; the action itself stays.
 actor_id uuid references auth.users(id) on delete set null,
 action text not null check (action ~ '^[a-z]+\.[a-z_]+$' and char_length(action) <= 40),
 -- What it was done to, in words. Never a student's name.
 target text not null default '' check (char_length(target) <= 200),
 target_id text check (char_length(target_id) <= 100),
 detail jsonb not null default '{}' check (octet_length(detail::text) <= 8000)
);
create index admin_log_action_idx on public.admin_log (action, id desc);
create index admin_log_actor_idx on public.admin_log (actor_id);
alter table public.admin_log enable row level security;
revoke all on public.admin_log from public, anon, authenticated;
-- Admins read it. Nobody can write, change or delete a line through the API.
grant select on public.admin_log to authenticated;
create policy admin_log_admin_select on public.admin_log for select to authenticated using ((select public.careerforge_is_admin()));

create function careerforge_internal.log_admin(p_action text, p_target text, p_target_id text, p_detail jsonb default '{}')
returns void language sql security definer set search_path = '' as $$
 insert into public.admin_log (actor_id, action, target, target_id, detail) values (auth.uid(), p_action, left(coalesce(p_target, ''), 200), p_target_id, coalesce(p_detail, '{}'));
$$;
revoke all on function careerforge_internal.log_admin(text, text, text, jsonb) from public, anon, authenticated;

create function careerforge_internal.proof_name(p_claim uuid) returns text language sql stable security definer set search_path = '' as $$
 select case c.kind when 'skill' then 'Skill' when 'degree' then 'Degree' when 'employment' then 'Work' else 'Language' end || ' proof' from public.claims c where c.id = p_claim;
$$;
revoke all on function careerforge_internal.proof_name(uuid) from public, anon, authenticated;

-- Decisions that already have their own functions are logged where they are stored.
create function careerforge_internal.log_claim_review() returns trigger language plpgsql security definer set search_path = '' as $$
begin
 if new.actor = 'reviewer' then
  perform careerforge_internal.log_admin('proof.' || new.action, careerforge_internal.proof_name(new.claim_id), new.claim_id::text, jsonb_strip_nulls(jsonb_build_object('note', new.note)));
 end if;
 return null;
end $$;
create trigger careerforge_admin_log after insert on public.claim_events for each row execute function careerforge_internal.log_claim_review();

create function careerforge_internal.log_workshop_action() returns trigger language plpgsql security definer set search_path = '' as $$
begin
 if new.action not in ('enrolled', 'withdrew') and public.careerforge_is_admin() then
  perform careerforge_internal.log_admin('workshop.' || new.action, (select w.title from public.certified_workshops w where w.id = new.workshop_id), new.workshop_id::text, jsonb_strip_nulls(jsonb_build_object('note', new.note)));
 end if;
 return null;
end $$;
create trigger careerforge_admin_log after insert on public.workshop_events for each row execute function careerforge_internal.log_workshop_action();

create function careerforge_internal.log_interview_decision() returns trigger language plpgsql security definer set search_path = '' as $$
begin
 perform careerforge_internal.log_admin('interview.' || new.status, 'Project interview', new.id::text, jsonb_strip_nulls(jsonb_build_object('note', new.decision_note)));
 return null;
end $$;
create trigger careerforge_admin_log after update of status on public.project_interviews for each row
 when (new.status in ('approved', 'rejected') and new.status is distinct from old.status) execute function careerforge_internal.log_interview_decision();

create function careerforge_internal.log_check_draft() returns trigger language plpgsql security definer set search_path = '' as $$
begin
 if auth.uid() is null then return null; end if;
 perform careerforge_internal.log_admin(case when tg_op = 'INSERT' then 'check.drafted' when new.status is distinct from old.status then 'check.' || new.status else 'check.edited' end,
  new.skill, new.id::text, jsonb_strip_nulls(jsonb_build_object('version', new.published_version)));
 return null;
end $$;
create trigger careerforge_admin_log after insert or update on public.skill_check_drafts for each row execute function careerforge_internal.log_check_draft();
revoke all on function careerforge_internal.log_claim_review(), careerforge_internal.log_workshop_action(), careerforge_internal.log_interview_decision(), careerforge_internal.log_check_draft() from public, anon, authenticated;

-- What was decided before today, from the records that were already kept.
insert into public.admin_log (at, actor_id, action, target, target_id, detail)
select * from (
 select e.created_at as at, e.actor_id, 'proof.' || e.action, careerforge_internal.proof_name(e.claim_id), e.claim_id::text, jsonb_strip_nulls(jsonb_build_object('note', e.note)) from public.claim_events e where e.actor = 'reviewer'
 union all
 select e.created_at, e.actor_id, 'workshop.' || e.action, w.title, w.id::text, jsonb_strip_nulls(jsonb_build_object('note', e.note)) from public.workshop_events e join public.certified_workshops w on w.id = e.workshop_id
  join public.profiles p on p.id = e.actor_id and p.role = 'admin' where e.action not in ('enrolled', 'withdrew')
 union all
 select i.decided_at, i.decided_by, 'interview.' || i.status, 'Project interview', i.id::text, jsonb_strip_nulls(jsonb_build_object('note', i.decision_note)) from public.project_interviews i where i.status in ('approved', 'rejected') and i.decided_at is not null
 union all
 select d.published_at, d.published_by, 'check.published', d.skill, d.id::text, jsonb_strip_nulls(jsonb_build_object('version', d.published_version)) from public.skill_check_drafts d where d.published_at is not null
) old order by at;

-- ---------- Job sources ----------
create table public.job_sources (
 source text primary key,
 enabled boolean not null default true,
 -- 1: CareerForge sends an approved application. 2: CareerForge prepares it, the student sends it. 3: the student applies on the employer's page alone.
 tier smallint not null check (tier between 1 and 3),
 updated_at timestamptz not null default clock_timestamp(),
 -- Only the practice employer has a way to receive an application from us.
 constraint job_sources_supported_tier check ((source = 'fictional') or tier > 1),
 constraint job_sources_own_stay_on check (enabled or source not in ('fictional', 'careerforge'))
);
insert into public.job_sources (source, tier) values ('fictional', 1), ('careerforge', 2), ('himalayas', 2), ('greenhouse', 2), ('workable', 2), ('lever', 2), ('ashby', 2), ('jobicy', 2), ('remotive', 2), ('arbeitnow', 2), ('jooble', 2);
alter table public.job_sources enable row level security;
revoke all on public.job_sources from public, anon, authenticated;
grant select on public.job_sources to authenticated, careerforge_job_importer;
create policy job_sources_read on public.job_sources for select to authenticated, careerforge_job_importer using (true);

-- ---------- Job postings ----------
alter table public.job_postings
 add column hidden_at timestamptz,
 drop constraint job_postings_source_check;
alter table public.job_postings
 add constraint job_postings_source_check check (source in ('fictional', 'careerforge', 'himalayas', 'greenhouse', 'workable', 'lever', 'ashby', 'jobicy', 'remotive', 'arbeitnow', 'jooble')),
 -- An opening an admin adds has a last day, because no import tells us that it closed.
 add constraint job_postings_own_closes check (source <> 'careerforge' or expires_at is not null);

create function careerforge_internal.keep_job_hidden() returns trigger language plpgsql security definer set search_path = '' as $$
begin
 if new.is_active and (new.hidden_at is not null or exists (select 1 from public.job_sources s where s.source = new.source and not s.enabled)) then new.is_active := false; end if;
 return new;
end $$;
revoke all on function careerforge_internal.keep_job_hidden() from public, anon, authenticated;
create trigger careerforge_job_stays_hidden before insert or update on public.job_postings for each row execute function careerforge_internal.keep_job_hidden();

create or replace function public.careerforge_job_is_current(job public.job_postings)
returns boolean language sql stable security invoker set search_path = '' as $$
 select job.is_active and (job.source = 'fictional' or (
  (job.expires_at is null or job.expires_at > now()) and (job.source = 'careerforge' or job.fetched_at > now() - interval '7 days')
 ));
$$;

create or replace function public.finish_job_import() returns void language plpgsql security definer set search_path = '' as $$
begin
  delete from public.job_postings j where j.source not in ('fictional', 'careerforge')
    -- A listing an admin hid is remembered while its source still lists it, so the next import cannot bring it back.
    and (j.hidden_at is null or j.fetched_at < now() - interval '7 days') and (not j.is_active or j.expires_at <= now() or j.fetched_at < now() - interval '7 days')
    and not exists (select 1 from public.saved_jobs s where s.job_id = j.id);
  update public.job_postings j set duplicate_of = r.shown from (
    select k.id, nullif(first_value(k.id) over (partition by k.fingerprint
      order by array_position(array['greenhouse', 'lever', 'ashby', 'workable', 'himalayas', 'jobicy', 'remotive', 'arbeitnow', 'jooble'], k.source), k.published_at nulls last, k.id), k.id) as shown
    from public.job_postings k where k.source not in ('fictional', 'careerforge') and k.fingerprint is not null and public.careerforge_job_is_current(k)
  ) r where r.id = j.id and j.duplicate_of is distinct from r.shown;
end;
$$;

drop policy job_postings_import on public.job_postings;
create policy job_postings_import on public.job_postings to careerforge_job_importer using (source not in ('fictional', 'careerforge')) with check (source not in ('fictional', 'careerforge'));
create policy job_postings_admin_select on public.job_postings for select to authenticated using ((select public.careerforge_is_admin()));

create function careerforge_internal.admin_only() returns uuid language plpgsql stable security definer set search_path = '' as $$
begin
 if auth.uid() is null or not public.careerforge_is_admin() then raise exception 'Admin access required' using errcode = '42501'; end if;
 return auth.uid();
end $$;
revoke all on function careerforge_internal.admin_only() from public, anon, authenticated;

-- Creates (p_id null) or edits a posting of our own. Imported listings cannot be edited: the next import would undo it.
create function public.save_admin_job(p_id text, p jsonb) returns text language plpgsql security definer set search_path = '' as $$
declare
 was public.job_postings; job public.job_postings; v_practice boolean := coalesce((p->>'practice')::boolean, false); v_skills text[]; v_changes jsonb;
begin
 perform careerforge_internal.admin_only();
 if jsonb_typeof(p) is distinct from 'object' or octet_length(p::text) > 24000 then raise exception 'Invalid posting' using errcode = '22023'; end if;
 select coalesce(array_agg(btrim(value)), '{}') into v_skills from jsonb_array_elements_text(p->'skills') where btrim(value) <> '';
 if p_id is not null then
  select * into was from public.job_postings j where j.id = p_id for update;
  if not found then raise exception 'Posting not found' using errcode = 'P0002'; end if;
  if was.source not in ('fictional', 'careerforge') then raise exception 'Imported listings cannot be edited' using errcode = '55000'; end if;
  v_practice := was.source = 'fictional';
 end if;
 if not v_practice and (p->>'expiresAt')::timestamptz <= now() and (p_id is null or (p->>'expiresAt')::timestamptz is distinct from was.expires_at) then raise exception 'Closing date is in the past' using errcode = '22023'; end if;
 job := was;
 if p_id is null then
  job.id := 'cf-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 16);
  job.source := case when v_practice then 'fictional' else 'careerforge' end;
  job.is_fictional := v_practice; job.is_active := true; job.created_at := now(); job.published_at := case when v_practice then null else now() end;
 end if;
 job.title := btrim(p->>'title'); job.company := btrim(p->>'company'); job.initials := p->>'initials'; job.color := p->>'color'; job.location := btrim(p->>'location');
 job.work_mode := p->>'mode'; job.employment_type := p->>'type'; job.experience_level := nullif(p->>'level', ''); job.field := p->>'field'; job.region := nullif(p->>'region', '');
 job.skills := v_skills; job.description := btrim(p->>'description'); job.salary_text := nullif(btrim(coalesce(p->>'salary', '')), '');
 job.meaning := (p->>'meaning')::extensions.vector; job.updated_at := now();
 if not v_practice then job.external_id := job.id; job.source_url := p->>'applyUrl'; job.apply_url := p->>'applyUrl'; job.expires_at := (p->>'expiresAt')::timestamptz; job.fetched_at := now(); end if;
 if p_id is null then
  insert into public.job_postings select job.*;
  perform careerforge_internal.log_admin('job.added', job.title || ', ' || job.company, job.id, jsonb_build_object('practice', v_practice));
 else
  select jsonb_object_agg(a.key, jsonb_build_object('from', left(a.value #>> '{}', 160), 'to', left(b.value #>> '{}', 160))) into v_changes
   from jsonb_each(to_jsonb(was)) a join jsonb_each(to_jsonb(job)) b using (key)
   where a.value is distinct from b.value and a.key not in ('updated_at', 'fetched_at', 'meaning', 'initials', 'color', 'source_url');
  update public.job_postings j set title = job.title, company = job.company, initials = job.initials, color = job.color, location = job.location, work_mode = job.work_mode, employment_type = job.employment_type,
   experience_level = job.experience_level, field = job.field, region = job.region, skills = job.skills, description = job.description, salary_text = job.salary_text, meaning = job.meaning, updated_at = job.updated_at,
   source_url = job.source_url, apply_url = job.apply_url, expires_at = job.expires_at, fetched_at = job.fetched_at where j.id = p_id;
  if v_changes is not null then perform careerforge_internal.log_admin('job.edited', job.title || ', ' || job.company, p_id, jsonb_build_object('changes', v_changes)); end if;
 end if;
 return job.id;
end $$;

-- Hides a posting from students, or shows it again. Students who saved it keep it, marked as closed.
create function public.set_admin_job_hidden(p_id text, p_hidden boolean) returns void language plpgsql security definer set search_path = '' as $$
declare j public.job_postings;
begin
 perform careerforge_internal.admin_only();
 select * into j from public.job_postings t where t.id = p_id for update;
 if not found then raise exception 'Posting not found' using errcode = 'P0002'; end if;
 if (j.hidden_at is not null) = p_hidden then return; end if;
 update public.job_postings t set hidden_at = case when p_hidden then now() end, is_active = not p_hidden, updated_at = now() where t.id = p_id;
 perform careerforge_internal.log_admin(case when p_hidden then 'job.hidden' else 'job.shown' end, j.title || ', ' || j.company, p_id, jsonb_build_object('source', j.source));
end $$;

-- Deletes a posting of our own that no student uses.
create function public.delete_admin_job(p_id text) returns void language plpgsql security definer set search_path = '' as $$
declare j public.job_postings;
begin
 perform careerforge_internal.admin_only();
 select * into j from public.job_postings t where t.id = p_id for update;
 if not found then raise exception 'Posting not found' using errcode = 'P0002'; end if;
 if j.source not in ('fictional', 'careerforge') then raise exception 'Imported listings cannot be deleted' using errcode = '55000'; end if;
 if exists (select 1 from public.saved_jobs s where s.job_id = p_id) or exists (select 1 from public.application_packages a where a.job_id = p_id) or exists (select 1 from public.application_submissions a where a.job_id = p_id) then
  raise exception 'Posting is in use' using errcode = '23503';
 end if;
 delete from public.job_postings t where t.id = p_id;
 perform careerforge_internal.log_admin('job.deleted', j.title || ', ' || j.company, p_id, jsonb_build_object('practice', j.is_fictional));
end $$;

create function public.save_job_source(p_source text, p_enabled boolean, p_tier integer) returns void language plpgsql security definer set search_path = '' as $$
declare s public.job_sources;
begin
 perform careerforge_internal.admin_only();
 select * into s from public.job_sources t where t.source = p_source for update;
 if not found then raise exception 'Source not found' using errcode = 'P0002'; end if;
 if (s.enabled, s.tier::integer) is not distinct from (p_enabled, p_tier) then return; end if;
 update public.job_sources t set enabled = p_enabled, tier = p_tier, updated_at = now() where t.source = p_source;
 -- Its listings disappear at once. They come back with the next import after it is switched on.
 if not p_enabled then update public.job_postings j set is_active = false, updated_at = now() where j.source = p_source and j.is_active; end if;
 perform careerforge_internal.log_admin('source.changed', p_source, p_source, jsonb_build_object('changes', jsonb_strip_nulls(jsonb_build_object(
  'enabled', case when s.enabled <> p_enabled then jsonb_build_object('from', s.enabled, 'to', p_enabled) end, 'tier', case when s.tier <> p_tier then jsonb_build_object('from', s.tier, 'to', p_tier) end))));
end $$;

-- The same function as in 202612270001, with one more rule: an admin can switch sending off for practice jobs.
create or replace function public.begin_application_submission(p_job_id text, p_answers jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
 uid uuid := auth.uid(); rules public.application_settings; j public.job_postings; s public.application_submissions;
 v_package public.application_packages; v_payload jsonb; v_used integer; v_tracked text;
begin
 if uid is null then raise insufficient_privilege; end if;
 if jsonb_typeof(p_answers) is distinct from 'array' or octet_length(p_answers::text) > 16000 then raise exception 'Invalid answers' using errcode = '22023'; end if;
 perform pg_advisory_xact_lock(hashtextextended('careerforge.applications:' || uid::text, 0));

 select * into s from public.application_submissions a where a.user_id = uid and a.job_id = p_job_id and a.status <> 'withdrawn' for update;
 if s.status = 'sending' then
  -- An earlier reply was lost, but the employer has it: record that instead of sending again.
  if exists (select 1 from careerforge_internal.practice_inbox i where i.idempotency_key = s.idempotency_key) then
   perform public.finish_application_submission(s.id, null);
   return jsonb_build_object('status', 'sent');
  end if;
  if s.started_at > clock_timestamp() - interval '30 seconds' then return jsonb_build_object('status', 'blocked', 'reason', 'in_progress'); end if;
 elsif s.status = 'sent' then return jsonb_build_object('status', 'sent');
 end if;

 select * into j from public.job_postings p where p.id = p_job_id;
 if not found or not j.is_active then return jsonb_build_object('status', 'blocked', 'reason', 'closed'); end if;
 if not j.is_fictional then return jsonb_build_object('status', 'blocked', 'reason', 'not_practice'); end if;
 if (select s2.tier from public.job_sources s2 where s2.source = j.source) is distinct from 1 then return jsonb_build_object('status', 'blocked', 'reason', 'sending_off'); end if;
 select * into v_package from public.application_packages p where p.user_id = uid and p.job_id = p_job_id;
 if v_package.status is distinct from 'approved' then return jsonb_build_object('status', 'blocked', 'reason', 'not_approved'); end if;
 select * into rules from public.application_settings r where r.user_id = uid;
 if rules.consent_at is null then return jsonb_build_object('status', 'blocked', 'reason', 'consent'); end if;
 if exists (select 1 from unnest(rules.excluded_companies) n where lower(btrim(n)) = lower(btrim(j.company))) then return jsonb_build_object('status', 'blocked', 'reason', 'excluded'); end if;
 select t.status into v_tracked from public.saved_jobs t where t.user_id = uid and t.job_id = p_job_id;
 if coalesce(v_tracked, 'Saved') <> 'Saved' then return jsonb_build_object('status', 'blocked', 'reason', 'applied'); end if;
 -- A withdrawn application still counts: withdrawing must not open room for more.
 select count(*) into v_used from public.application_submissions a where a.user_id = uid and a.status <> 'failed' and a.id is distinct from s.id and a.started_at > clock_timestamp() - interval '24 hours';
 if v_used >= rules.daily_limit then return jsonb_build_object('status', 'blocked', 'reason', 'daily_limit'); end if;

 v_payload := jsonb_build_object('job', jsonb_build_object('id', j.id, 'title', j.title, 'company', j.company),
  'cv', (v_package.state -> 'result') - 'letter' - 'edited', 'answers', p_answers,
  'letter', 'Dear ' || j.company || E' hiring team,\n\n' || coalesce(v_package.state #>> '{result,letter}', '') || E'\n\nKind regards,\n' || (select p.full_name from public.profiles p where p.id = uid));
 if s.id is null then
  insert into public.application_submissions (user_id, job_id, payload) values (uid, p_job_id, v_payload) returning * into s;
 else
  -- A new try after a failure keeps the same key.
  update public.application_submissions a set status = 'sending', payload = v_payload, error = null, attempts = a.attempts + 1, started_at = clock_timestamp() where a.id = s.id returning * into s;
 end if;
 perform careerforge_internal.log_application_event(uid, p_job_id, 'send_started', jsonb_build_object('title', j.title, 'company', j.company, 'attempt', s.attempts));
 return jsonb_build_object('status', 'ready', 'id', s.id);
end $$;

-- ---------- Statistics: counts only, never who ----------
create function public.admin_statistics() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v jsonb;
begin
 perform careerforge_internal.admin_only();
 with students as (select p.id, u.created_at, u.last_sign_in_at from public.profiles p join auth.users u on u.id = p.id where p.role = 'student'),
 -- What an application ever reached: its status now, and the history kept since 27 December 2026.
 reached as (
  select s.user_id, s.job_id, s.status from public.saved_jobs s join students t on t.id = s.user_id
  union select e.user_id, e.job_id, e.detail->>'to' from public.application_events e join students t on t.id = e.user_id where e.kind = 'status' and e.job_id is not null
 ), openings as (select j.source, j.is_fictional, j.region, j.field from public.job_postings j where j.duplicate_of is null and public.careerforge_job_is_current(j))
 select jsonb_build_object(
  'students', (select count(*) from students), 'newStudents', (select count(*) from students where created_at > now() - interval '30 days'), 'activeStudents', (select count(*) from students where last_sign_in_at > now() - interval '30 days'),
  'weeks', (select jsonb_agg(jsonb_build_object('start', w.start::date, 'count', (select count(*) from students s where s.created_at >= w.start and s.created_at < w.start + interval '7 days')) order by w.start)
   from generate_series(date_trunc('week', now()) - interval '11 weeks', date_trunc('week', now()), interval '7 days') w(start)),
  'openings', (select count(*) from openings where not is_fictional), 'practice', (select count(*) from openings where is_fictional), 'openingsLebanon', (select count(*) from openings where region = 'lebanon'),
  'fields', (select coalesce(jsonb_agg(f order by f.count desc), '[]') from (select field, count(*) as count from openings where not is_fictional group by field) f),
  'sources', (select coalesce(jsonb_object_agg(source, n), '{}') from (select source, count(*) as n from openings group by source) s),
  'saved', (select count(*) from (select distinct user_id, job_id from reached) r),
  'applied', (select count(*) from (select distinct user_id, job_id from reached where status in ('Applied', 'Interview', 'Offer', 'Rejected')) r),
  'interviews', (select count(*) from (select distinct user_id, job_id from reached where status in ('Interview', 'Offer')) r),
  'offers', (select count(*) from (select distinct user_id, job_id from reached where status = 'Offer') r),
  'rejections', (select count(*) from (select distinct user_id, job_id from reached where status = 'Rejected') r),
  'studentsApplied', (select count(distinct user_id) from reached where status in ('Applied', 'Interview', 'Offer', 'Rejected')),
  'roadmaps', (select count(distinct e.user_id) from public.learning_enrollments e join students s on s.id = e.user_id),
  'checksPassed', (select count(distinct a.user_id) from public.skill_check_attempts a join students s on s.id = a.user_id where a.passed),
  'cvs', (select count(*) from public.portfolio_sites c join students s on s.id = c.user_id), 'published', (select count(*) from public.portfolio_sites c join students s on s.id = c.user_id where c.is_public),
  'plans', (select count(*) from public.degree_plans d join students s on s.id = d.user_id),
  'proven', (select count(distinct c.user_id) from public.claims c join students s on s.id = c.user_id where c.status in ('reviewed', 'verified'))
 ) into v;
 return v;
end $$;

-- The log with the admin's name. Newest first, a page at a time; p_area is the part before the dot ("job").
create function public.read_admin_log(p_area text, p_before bigint, p_limit integer) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
 perform careerforge_internal.admin_only();
 return (select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'at', l.at, 'actor', p.full_name, 'action', l.action, 'target', l.target, 'targetId', l.target_id, 'detail', l.detail) order by l.id desc), '[]') from (
  select * from public.admin_log a where (p_area is null or split_part(a.action, '.', 1) = p_area) and (p_before is null or a.id < p_before) order by a.id desc limit greatest(1, least(p_limit, 101))
 ) l left join public.profiles p on p.id = l.actor_id);
end $$;

revoke all on function public.save_admin_job(text, jsonb), public.set_admin_job_hidden(text, boolean), public.delete_admin_job(text), public.save_job_source(text, boolean, integer), public.admin_statistics(), public.read_admin_log(text, bigint, integer) from public, anon;
grant execute on function public.save_admin_job(text, jsonb), public.set_admin_job_hidden(text, boolean), public.delete_admin_job(text), public.save_job_source(text, boolean, integer), public.admin_statistics(), public.read_admin_log(text, bigint, integer) to authenticated;
notify pgrst, 'reload schema';
