-- Question pools for skill checks. A bank can now hold more than five questions, each with a topic:
--  * an attempt gets five questions, one per topic, and prefers those this person saw longest ago (or never);
--  * an attempt that was ended or lapsed gives the same questions next time, so ending early never shows new ones;
--  * the catalog no longer sends the questions, only which skills have a check;
--  * publishing a draft for a skill that has a pool adds its five questions instead of replacing the pool.
-- The questions and answers themselves are never in this public repository: see docs/SKILL_CHECKS.md.

create or replace function public.skill_check_catalog() returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
 if auth.uid() is null then raise insufficient_privilege; end if;
 return coalesce((select jsonb_agg(jsonb_build_object('skill', b.skill, 'version', b.version) order by lower(b.skill))
  from (select distinct on (lower(skill)) skill, version from careerforge_internal.skill_check_banks order by lower(skill), version desc) b), '[]'::jsonb);
end $$;

-- Positions (from 0) of the questions for a new attempt, in a random order.
create function careerforge_internal.pick_skill_questions(p_owner uuid, p_bank careerforge_internal.skill_check_banks)
returns integer[] language plpgsql volatile set search_path = '' as $$
declare previous public.skill_check_sessions; picked integer[];
begin
 select * into previous from public.skill_check_sessions
  where user_id = p_owner and skill = p_bank.skill and version = p_bank.version order by started_at desc limit 1;
 if found and previous.state in ('cancelled', 'expired') and cardinality(previous.question_order) = 5 then
  select array_agg(i order by random()) into picked from unnest(previous.question_order) i;
  return picked;
 end if;
 with pool as (
  select (n - 1)::integer as idx, coalesce(e->>'topic', e->>'id') as topic from jsonb_array_elements(p_bank.questions) with ordinality t(e, n)
 ), seen as (
  select i as idx, max(s.started_at) as last_seen from public.skill_check_sessions s cross join lateral unnest(s.question_order) i
   where s.user_id = p_owner and s.skill = p_bank.skill and s.version = p_bank.version group by i
 ), ranked as (
  select pool.idx, seen.last_seen, row_number() over (partition by pool.topic order by seen.last_seen nulls first, random()) as place
   from pool left join seen on seen.idx = pool.idx
 )
 -- One per topic first; a bank with fewer than five topics fills up with second questions.
 select array_agg(idx order by random()) into picked
  from (select idx from ranked order by place, last_seen nulls first, random() limit 5) chosen;
 return picked;
end $$;
revoke all on function careerforge_internal.pick_skill_questions(uuid, careerforge_internal.skill_check_banks) from public, anon, authenticated;

-- Start (or resume) the check for a skill: as before, with the questions picked from the pool.
create or replace function public.start_untimed_skill_check(p_skill text, p_add_to_profile boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
 owner_id uuid := auth.uid(); session_row public.skill_check_sessions; bank careerforge_internal.skill_check_banks;
 checked_at timestamptz; latest timestamptz; last_fail timestamptz; last_pass timestamptz; v_count integer; v_qorder integer[]; v_oorders jsonb;
begin
 if owner_id is null then raise insufficient_privilege; end if;
 if p_skill is null or char_length(btrim(p_skill)) not between 1 and 60 then raise exception 'INVALID_INPUT' using errcode = '22023'; end if;
 select * into bank from careerforge_internal.skill_check_banks where lower(skill) = lower(btrim(p_skill)) order by version desc limit 1;
 if not found then raise exception 'INVALID_INPUT' using errcode = '22023'; end if;

 perform pg_advisory_xact_lock(hashtextextended(owner_id::text, 76211));
 if not exists (select 1 from public.profiles p, unnest(p.self_reported_skills) s where p.id = owner_id and lower(btrim(s)) = lower(bank.skill)) then
  if not coalesce(p_add_to_profile, false) then return jsonb_build_object('skillNotSelected', true); end if;
  if (select cardinality(coalesce(self_reported_skills, '{}')) from public.profiles where id = owner_id) >= 40 then return jsonb_build_object('profileFull', true); end if;
  update public.profiles set self_reported_skills = array_append(coalesce(self_reported_skills, '{}'), bank.skill) where id = owner_id;
 end if;

 checked_at := clock_timestamp();
 update public.skill_check_sessions set state = 'expired', finished_at = checked_at where user_id = owner_id and state = 'active' and deadline_at <= checked_at;
 select * into session_row from public.skill_check_sessions where user_id = owner_id and state = 'active' for update;
 if found then
  if lower(session_row.skill) = lower(bank.skill) then return jsonb_build_object('session', careerforge_internal.skill_check_attempt_payload(session_row, checked_at)); end if;
  return jsonb_build_object('conflict', true, 'activeSkill', session_row.skill);
 end if;

 -- 24 hours after a failed attempt at this skill (unless a later attempt passed).
 select max(taken_at) filter (where not passed), max(taken_at) filter (where passed) into last_fail, last_pass
  from public.skill_check_attempts where user_id = owner_id and lower(skill) = lower(bank.skill);
 if last_fail is not null and (last_pass is null or last_pass < last_fail) and last_fail > checked_at - interval '24 hours' then
  return jsonb_build_object('cooldown', true, 'retryAt', last_fail + interval '24 hours');
 end if;
 select max(event_time) into latest from (
  select started_at as event_time from public.skill_check_sessions where user_id = owner_id
  union all select taken_at from public.skill_check_attempts where user_id = owner_id) events;
 if latest > checked_at - interval '60 seconds' then
  return jsonb_build_object('rateLimited', true, 'retryAfter', greatest(1, ceil(extract(epoch from latest + interval '60 seconds' - checked_at))::integer));
 end if;

 v_qorder := careerforge_internal.pick_skill_questions(owner_id, bank);
 v_count := cardinality(v_qorder);
 -- Each question gets its own option order (the inner query refers to n, so it runs once per question).
 select jsonb_agg((select jsonb_agg(o order by random()) from generate_series(0, 2) o where n > 0) order by n) into v_oorders from generate_series(1, v_count) n;
 insert into public.skill_check_sessions(user_id, skill, version, timing_mode, started_at, deadline_at, question_order, option_orders)
  values(owner_id, bank.skill, bank.version, 'untimed', checked_at, checked_at + interval '24 hours', v_qorder, v_oorders)
  returning * into session_row;
 return jsonb_build_object('session', careerforge_internal.skill_check_attempt_payload(session_row, checked_at));
end $$;

-- Grade an attempt: as before, for the questions of this attempt only.
create or replace function public.submit_untimed_skill_check(p_session_id uuid, p_answers jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
 owner_id uuid := auth.uid(); session_row public.skill_check_sessions; bank careerforge_internal.skill_check_banks;
 result public.skill_check_attempts; checked_at timestamptz; latest timestamptz; points integer := 0; k integer; q jsonb; asked integer[]; asked_ids text[]; given text; original text;
begin
 if owner_id is null then raise insufficient_privilege; end if;
 perform pg_advisory_xact_lock(hashtextextended(owner_id::text, 76211));
 select * into session_row from public.skill_check_sessions where id = p_session_id and user_id = owner_id for update;
 if not found then return jsonb_build_object('notFound', true); end if;
 if session_row.state = 'submitted' then
  -- A lost reply can be retried: the same result comes back, never a second grade.
  select * into result from public.skill_check_attempts where id = session_row.result_id and user_id = owner_id;
 else
  checked_at := clock_timestamp();
  if session_row.state = 'expired' or (session_row.state = 'active' and session_row.deadline_at <= checked_at) then
   if session_row.state = 'active' then update public.skill_check_sessions set state = 'expired', finished_at = checked_at where id = session_row.id; end if;
   return jsonb_build_object('expired', true);
  end if;
  if session_row.state <> 'active' then return jsonb_build_object('notFound', true); end if;
  select * into bank from careerforge_internal.skill_check_banks where skill = session_row.skill and version = session_row.version;
  if not found then
   update public.skill_check_sessions set state = 'cancelled', finished_at = checked_at where id = session_row.id;
   return jsonb_build_object('bankChanged', true);
  end if;
  -- Exactly the questions of this attempt must be answered, not the whole pool.
  asked := coalesce(session_row.question_order, array[0, 1, 2, 3, 4]);
  select array_agg(bank.questions -> i ->> 'id') into asked_ids from unnest(asked) i;
  if jsonb_typeof(p_answers) is distinct from 'object' or (select count(*) from jsonb_object_keys(p_answers)) <> cardinality(asked)
   or exists (select 1 from unnest(asked_ids) id where jsonb_typeof(p_answers -> id) is distinct from 'number' or (p_answers ->> id) !~ '^[0-2]$')
   then raise exception 'INVALID_INPUT' using errcode = '22023'; end if;
  select max(taken_at) into latest from public.skill_check_attempts where user_id = owner_id;
  if latest > checked_at - interval '60 seconds' then
   return jsonb_build_object('rateLimited', true, 'retryAfter', greatest(1, ceil(extract(epoch from latest + interval '60 seconds' - checked_at))::integer));
  end if;
  for k in 0 .. cardinality(asked) - 1 loop
   q := bank.questions -> asked[k + 1];
   given := p_answers ->> (q->>'id');
   original := coalesce(session_row.option_orders -> k ->> given::int, given);
   if original = q->>'answer' then points := points + 1; end if;
  end loop;
  insert into public.skill_check_attempts(user_id, skill, version, score, passed, taken_at)
   values(owner_id, bank.skill, bank.version, points, points >= 4, checked_at) returning * into result;
  update public.skill_check_sessions set state = 'submitted', result_id = result.id, finished_at = checked_at where id = session_row.id;
 end if;
 return jsonb_build_object('skill', result.skill, 'version', result.version, 'score', result.score, 'total', 5, 'passed', result.passed, 'takenAt', result.taken_at,
  'retryAt', case when result.passed then null else result.taken_at + interval '24 hours' end);
end $$;

-- Publish a draft: as before, but a pool grows instead of being replaced.
create or replace function public.publish_skill_check_draft(p_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
 draft public.skill_check_drafts;
 next_version integer;
 bank_skill text;
 published jsonb;
 current_questions jsonb;
begin
 if not public.careerforge_is_admin() then raise exception 'Reviewer access required' using errcode = '42501'; end if;
 select * into draft from public.skill_check_drafts where id = p_id and status = 'draft' for update;
 if not found then raise exception 'Draft not found' using errcode = 'P0002'; end if;
 if not careerforge_internal.valid_skill_questions(draft.questions) then raise exception 'Questions are not complete' using errcode = '23514'; end if;
 perform pg_advisory_xact_lock(hashtextextended('careerforge.skill_banks', 0));
 -- Keep the spelling of an existing skill so profile matching and old results stay aligned.
 select skill into bank_skill from careerforge_internal.skill_check_banks where lower(skill) = lower(draft.skill) order by version desc limit 1;
 bank_skill := coalesce(bank_skill, draft.skill);
 select coalesce(max(version), 0) + 1 into next_version from careerforge_internal.skill_check_banks where skill = bank_skill;
 -- Only id, prompt, options and answer are published: explanations stay in the draft.
 select jsonb_agg(jsonb_build_object('id', 'q' || n, 'prompt', btrim(e->>'prompt'), 'options',
   (select jsonb_agg(btrim(o)) from jsonb_array_elements_text(e->'options') o), 'answer', (e->>'answer')::integer) order by n)
  into published from jsonb_array_elements(draft.questions) with ordinality as t(e, n);
 -- A skill with a pool keeps it: the new questions join as one more topic, with ids of their own.
 select questions into current_questions from careerforge_internal.skill_check_banks where skill = bank_skill order by version desc limit 1;
 if jsonb_array_length(current_questions) > 5 then
  select current_questions || jsonb_agg(e || jsonb_build_object('id', 'v' || next_version || (e->>'id'), 'topic', 'v' || next_version)) into published
   from jsonb_array_elements(published) e;
 end if;
 insert into careerforge_internal.skill_check_banks (skill, version, questions, source) values (bank_skill, next_version, published, 'ai_reviewed');
 update public.skill_check_drafts set status = 'published', published_by = auth.uid(), published_at = clock_timestamp(),
  published_version = next_version, updated_at = clock_timestamp() where id = draft.id;
 return jsonb_build_object('skill', bank_skill, 'version', next_version);
end $$;
