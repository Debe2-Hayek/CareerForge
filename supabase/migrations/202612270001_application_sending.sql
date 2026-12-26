-- Application agent, part 2 (report M7): the student's rules, sending an approved application to the
-- practice employer, and a history. Only fictional demo jobs can be sent; real employers get nothing.
--
-- Sending has three steps, so that a crash or a lost reply can never make two applications:
--   begin  checks every rule at that moment and reserves one submission with one fixed key
--   deliver  the practice employer stores it once per key
--   finish  asks the inbox whether it arrived, and records the truth

create table public.application_settings (
 user_id uuid primary key references auth.users(id) on delete cascade,
 consent_at timestamptz,
 daily_limit smallint not null default 5 check (daily_limit between 1 and 20),
 min_match smallint not null default 35 check (min_match between 0 and 100),
 excluded_companies text[] not null default '{}' check (cardinality(excluded_companies) <= 50 and array_position(excluded_companies, null) is null and char_length(array_to_string(excluded_companies, '')) <= 4000),
 updated_at timestamptz not null default clock_timestamp()
);

create table public.application_submissions (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 job_id text not null check (job_id ~ '^[A-Za-z0-9_-]{1,100}$'),
 status text not null default 'sending' check (status in ('sending', 'sent', 'failed', 'withdrawn')),
 idempotency_key uuid not null unique default gen_random_uuid(),
 -- Exactly what the employer gets, frozen when it is sent.
 payload jsonb not null check (jsonb_typeof(payload) = 'object' and octet_length(payload::text) <= 80000),
 reference text,
 error text check (char_length(error) <= 200),
 attempts integer not null default 1,
 started_at timestamptz not null default clock_timestamp(),
 sent_at timestamptz,
 check ((status in ('sent', 'withdrawn')) = (reference is not null and sent_at is not null))
);
create unique index application_submissions_one_per_job on public.application_submissions (user_id, job_id) where status <> 'withdrawn';
create index application_submissions_user_started on public.application_submissions (user_id, started_at desc);

create table public.application_events (
 id bigint generated always as identity primary key,
 user_id uuid not null references auth.users(id) on delete cascade,
 job_id text,
 kind text not null check (kind in ('consent_given', 'consent_withdrawn', 'rules_changed', 'send_started', 'send_failed', 'sent', 'withdrawn', 'status')),
 detail jsonb not null default '{}' check (octet_length(detail::text) <= 2000),
 created_at timestamptz not null default clock_timestamp()
);
create index application_events_user on public.application_events (user_id, id desc);

-- The practice employer's inbox. It stands for another company's system, so students have no direct access.
create table careerforge_internal.practice_inbox (
 idempotency_key uuid primary key,
 reference text not null unique,
 user_id uuid not null references auth.users(id) on delete cascade,
 job_id text not null,
 payload jsonb not null,
 received_at timestamptz not null default clock_timestamp(),
 withdrawn_at timestamptz
);

alter table public.application_settings enable row level security;
alter table public.application_submissions enable row level security;
alter table public.application_events enable row level security;
alter table careerforge_internal.practice_inbox enable row level security;
revoke all on public.application_settings, public.application_submissions, public.application_events, careerforge_internal.practice_inbox from public, anon, authenticated;
grant select on public.application_settings, public.application_submissions, public.application_events to authenticated;
create policy application_settings_owner on public.application_settings for select to authenticated using ((select auth.uid()) = user_id);
create policy application_submissions_owner on public.application_submissions for select to authenticated using ((select auth.uid()) = user_id);
create policy application_events_owner on public.application_events for select to authenticated using ((select auth.uid()) = user_id);

create function careerforge_internal.log_application_event(p_user uuid, p_job text, p_kind text, p_detail jsonb)
returns void language sql security definer set search_path = '' as $$
 insert into public.application_events (user_id, job_id, kind, detail) values (p_user, p_job, p_kind, coalesce(p_detail, '{}'));
$$;
revoke all on function careerforge_internal.log_application_event(uuid, text, text, jsonb) from public, anon, authenticated;

-- Every tracker change becomes dated history, whoever made it. Nothing is invented for the past.
create function careerforge_internal.log_tracker_status()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
 if tg_op = 'INSERT' or new.status is distinct from old.status then
  perform careerforge_internal.log_application_event(new.user_id, new.job_id, 'status',
   jsonb_build_object('from', case when tg_op = 'UPDATE' then old.status end, 'to', new.status,
    'title', (select j.title from public.job_postings j where j.id = new.job_id), 'company', (select j.company from public.job_postings j where j.id = new.job_id)));
 end if;
 return null;
end $$;
revoke all on function careerforge_internal.log_tracker_status() from public, anon, authenticated;
create trigger careerforge_saved_job_history after insert or update on public.saved_jobs
 for each row execute function careerforge_internal.log_tracker_status();

create function public.save_application_settings(p_consent boolean, p_daily_limit integer, p_min_match integer, p_excluded text[])
returns void language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); before public.application_settings; v_excluded text[];
begin
 if uid is null then raise insufficient_privilege; end if;
 if p_consent is null then raise exception 'Invalid settings' using errcode = '22023'; end if;
 perform pg_advisory_xact_lock(hashtextextended('careerforge.applications:' || uid::text, 0));
 select * into before from public.application_settings s where s.user_id = uid;
 select coalesce(array_agg(name order by name), '{}') into v_excluded from (select distinct on (lower(btrim(n))) btrim(n) as name from unnest(coalesce(p_excluded, '{}')) n where btrim(n) <> '' order by lower(btrim(n)), n) names;
 insert into public.application_settings (user_id, consent_at, daily_limit, min_match, excluded_companies)
  values (uid, case when p_consent then clock_timestamp() end, p_daily_limit, p_min_match, v_excluded)
  on conflict (user_id) do update set consent_at = case when not p_consent then null else coalesce(before.consent_at, excluded.consent_at) end,
   daily_limit = excluded.daily_limit, min_match = excluded.min_match, excluded_companies = excluded.excluded_companies, updated_at = clock_timestamp();
 if p_consent and before.consent_at is null then perform careerforge_internal.log_application_event(uid, null, 'consent_given', null); end if;
 if not p_consent and before.consent_at is not null then perform careerforge_internal.log_application_event(uid, null, 'consent_withdrawn', null); end if;
 if (coalesce(before.daily_limit, 5), coalesce(before.min_match, 35), coalesce(before.excluded_companies, '{}')) is distinct from (p_daily_limit::smallint, p_min_match::smallint, v_excluded) then
  perform careerforge_internal.log_application_event(uid, null, 'rules_changed', jsonb_build_object('dailyLimit', p_daily_limit, 'minMatch', p_min_match, 'excluded', cardinality(v_excluded)));
 end if;
end $$;

-- Records what really happened: "sent" only if the inbox has it, whatever the caller believes.
create function public.finish_application_submission(p_id uuid, p_error text)
returns text language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); s public.application_submissions; r careerforge_internal.practice_inbox; v_detail jsonb;
begin
 if uid is null then raise insufficient_privilege; end if;
 perform pg_advisory_xact_lock(hashtextextended('careerforge.applications:' || uid::text, 0));
 select * into s from public.application_submissions a where a.id = p_id and a.user_id = uid;
 if not found then raise exception 'Unknown submission' using errcode = '22023'; end if;
 if s.status <> 'sending' then return s.status; end if;
 v_detail := jsonb_build_object('title', s.payload #>> '{job,title}', 'company', s.payload #>> '{job,company}');
 select * into r from careerforge_internal.practice_inbox i where i.idempotency_key = s.idempotency_key;
 if not found then
  update public.application_submissions a set status = 'failed', error = left(coalesce(nullif(btrim(p_error), ''), 'No answer from the employer system'), 200) where a.id = s.id;
  perform careerforge_internal.log_application_event(uid, s.job_id, 'send_failed', v_detail || jsonb_build_object('attempt', s.attempts));
  return 'failed';
 end if;
 update public.application_submissions a set status = 'sent', reference = r.reference, sent_at = r.received_at, error = null where a.id = s.id;
 perform careerforge_internal.log_application_event(uid, s.job_id, 'sent', v_detail || jsonb_build_object('reference', r.reference));
 insert into public.saved_jobs (user_id, job_id) values (uid, s.job_id) on conflict (user_id, job_id) do nothing;
 update public.saved_jobs t set status = 'Applied' where t.user_id = uid and t.job_id = s.job_id and t.status = 'Saved';
 return 'sent';
end $$;

create function public.begin_application_submission(p_job_id text, p_answers jsonb)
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

-- The practice employer: accepts a reserved submission, once per key, and answers with its reference.
create function public.deliver_to_practice_employer(p_id uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); s public.application_submissions; v_reference text;
begin
 if uid is null then raise insufficient_privilege; end if;
 select * into s from public.application_submissions a where a.id = p_id and a.user_id = uid and a.status = 'sending';
 if not found then raise exception 'Unknown submission' using errcode = '22023'; end if;
 insert into careerforge_internal.practice_inbox (idempotency_key, reference, user_id, job_id, payload)
  values (s.idempotency_key, 'PR-' || upper(substr(replace(s.id::text, '-', ''), 1, 10)), uid, s.job_id, s.payload) on conflict (idempotency_key) do nothing;
 select i.reference into v_reference from careerforge_internal.practice_inbox i where i.idempotency_key = s.idempotency_key;
 return v_reference;
end $$;

create function public.withdraw_application(p_job_id text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); s public.application_submissions;
begin
 if uid is null then raise insufficient_privilege; end if;
 perform pg_advisory_xact_lock(hashtextextended('careerforge.applications:' || uid::text, 0));
 update public.application_submissions a set status = 'withdrawn' where a.user_id = uid and a.job_id = p_job_id and a.status = 'sent' returning * into s;
 if not found then return false; end if;
 update careerforge_internal.practice_inbox i set withdrawn_at = clock_timestamp() where i.idempotency_key = s.idempotency_key;
 perform careerforge_internal.log_application_event(uid, p_job_id, 'withdrawn', jsonb_build_object('title', s.payload #>> '{job,title}', 'company', s.payload #>> '{job,company}', 'reference', s.reference));
 update public.saved_jobs t set status = 'Saved' where t.user_id = uid and t.job_id = p_job_id and t.status = 'Applied';
 return true;
end $$;

revoke all on function public.save_application_settings(boolean, integer, integer, text[]), public.begin_application_submission(text, jsonb), public.deliver_to_practice_employer(uuid),
 public.finish_application_submission(uuid, text), public.withdraw_application(text) from public, anon;
grant execute on function public.save_application_settings(boolean, integer, integer, text[]), public.begin_application_submission(text, jsonb), public.deliver_to_practice_employer(uuid),
 public.finish_application_submission(uuid, text), public.withdraw_application(text) to authenticated;

-- What was sent stays as it was sent: the prepared text cannot be replaced or deleted while it is with the employer.
create or replace function public.save_application_package(p_job_id text, p_status text, p_state jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
 if uid is null then raise exception 'Not authenticated' using errcode = '42501'; end if;
 perform pg_advisory_xact_lock(hashtextextended('careerforge.application_packages:' || uid::text, 0));
 if exists (select 1 from public.application_submissions s where s.user_id = uid and s.job_id = p_job_id and s.status in ('sending', 'sent')) then
  raise exception 'Already sent' using errcode = '55000';
 end if;
 if p_state is null then
  delete from public.application_packages a where a.user_id = uid and a.job_id = p_job_id;
  return;
 end if;
 insert into public.application_packages (user_id, job_id, status, state) values (uid, p_job_id, p_status, p_state)
  on conflict (user_id, job_id) do update set status = excluded.status, state = excluded.state, updated_at = clock_timestamp();
 delete from public.application_packages a where a.user_id = uid and a.job_id in (
  select o.job_id from public.application_packages o where o.user_id = uid order by o.updated_at desc offset 100);
end $$;
notify pgrst, 'reload schema';
