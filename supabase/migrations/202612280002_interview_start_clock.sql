-- The start read the clock twice. When the readings differed by a microsecond, the rule "deadline = start + 20 minutes" refused
-- the start, about once in twenty times. One reading is now used for both.
create or replace function public.start_project_interview(p_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare item public.project_interviews; started constant timestamptz := clock_timestamp();
begin
 if auth.uid() is null then raise exception 'Not authenticated' using errcode = '42501'; end if;
 update public.project_interviews set status = 'in_progress', started_at = started, deadline_at = started + interval '20 minutes'
 where id = p_id and user_id = auth.uid() and status = 'ready' returning * into item;
 if not found then raise exception 'Interview not ready' using errcode = '23514'; end if;
 return jsonb_build_object('startedAt', item.started_at, 'deadlineAt', item.deadline_at, 'serverNow', clock_timestamp());
end $$;
