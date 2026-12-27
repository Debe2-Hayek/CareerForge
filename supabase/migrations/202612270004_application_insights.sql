-- Application insights: a student can say when something really happened, and leave an application out of the numbers.
-- History itself is still never edited: the moment each change was recorded stays in created_at.
alter table public.application_events add column happened_on date;

-- New history also says whether the job was practice and how it was done, so the numbers stay right after a job is removed.
create or replace function careerforge_internal.log_tracker_status()
returns trigger language plpgsql security definer set search_path = '' as $$
declare j public.job_postings;
begin
 if tg_op = 'INSERT' or new.status is distinct from old.status then
  select * into j from public.job_postings p where p.id = new.job_id;
  perform careerforge_internal.log_application_event(new.user_id, new.job_id, 'status',
   jsonb_build_object('from', case when tg_op = 'UPDATE' then old.status end, 'to', new.status, 'title', j.title, 'company', j.company,
    'practice', j.is_fictional, 'mode', j.work_mode, 'region', j.region));
 end if;
 return null;
end $$;
revoke all on function careerforge_internal.log_tracker_status() from public, anon, authenticated;

-- p_dates: [{"id": 12, "on": "2026-12-27"}]. All steps of one application change together, and must stay in order.
create function public.set_application_dates(p_job_id text, p_dates jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); v_count integer; v_since bigint;
begin
 if uid is null then raise insufficient_privilege; end if;
 if jsonb_typeof(p_dates) is distinct from 'array' or jsonb_array_length(p_dates) not between 1 and 10 then raise exception 'Invalid dates' using errcode = '22023'; end if;
 perform pg_advisory_xact_lock(hashtextextended('careerforge.applications:' || uid::text, 0));
 -- Only steps after the job was last merely saved belong to the present application.
 select coalesce(max(e.id), 0) into v_since from public.application_events e where e.user_id = uid and e.job_id = p_job_id and e.kind = 'status' and e.detail ->> 'to' = 'Saved';
 update public.application_events e set happened_on = d."on"
  from jsonb_to_recordset(p_dates) d(id bigint, "on" date)
  where e.id = d.id and e.user_id = uid and e.job_id = p_job_id and e.kind = 'status' and e.id > v_since
   -- One day of room, because "today" starts earlier in Beirut than on the server.
   and d."on" between current_date - 1095 and current_date + 1;
 get diagnostics v_count = row_count;
 if v_count <> jsonb_array_length(p_dates) then raise exception 'Invalid dates' using errcode = '22023'; end if;
 if exists (select 1 from (select d."on", lag(d."on") over (order by d.id) as before from jsonb_to_recordset(p_dates) d(id bigint, "on" date)) steps where steps.before > steps."on") then
  raise exception 'Dates out of order' using errcode = '22023';
 end if;
end $$;

-- An application that is no longer in the tracker still counts, or removing refusals would flatter the numbers.
-- This leaves one out on request, by adding a line to the history instead of deleting any.
create function public.leave_out_application(p_job_id text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); v_last public.application_events;
begin
 if uid is null then raise insufficient_privilege; end if;
 perform pg_advisory_xact_lock(hashtextextended('careerforge.applications:' || uid::text, 0));
 if exists (select 1 from public.saved_jobs s where s.user_id = uid and s.job_id = p_job_id) then return false; end if;
 select * into v_last from public.application_events e where e.user_id = uid and e.job_id = p_job_id and e.kind = 'status' order by e.id desc limit 1;
 if not found or v_last.detail ->> 'to' = 'Saved' then return false; end if;
 perform careerforge_internal.log_application_event(uid, p_job_id, 'status', v_last.detail || jsonb_build_object('from', v_last.detail ->> 'to', 'to', 'Saved', 'left_out', true));
 return true;
end $$;
revoke all on function public.set_application_dates(text, jsonb), public.leave_out_application(text) from public, anon;
grant execute on function public.set_application_dates(text, jsonb), public.leave_out_application(text) to authenticated;
notify pgrst, 'reload schema';
