-- How a student applied for a job: one answer per job. It is kept beside the history, so it survives "Undo", a
-- corrected status and a job removed from My jobs, all of which still count in My results.
create table public.application_channels (
 user_id uuid not null references auth.users(id) on delete cascade,
 job_id text not null check (job_id ~ '^[a-zA-Z0-9_-]{1,100}$'),
 channel text not null check (channel in ('website', 'board', 'message', 'person', 'recruiter', 'university')),
 updated_at timestamptz not null default now(),
 primary key (user_id, job_id)
);
alter table public.application_channels enable row level security;
revoke all on public.application_channels from public, anon, authenticated;
grant select on public.application_channels to authenticated;
create policy application_channels_owner on public.application_channels for select to authenticated using ((select auth.uid()) = user_id);

-- Only for a job this student applied for. An empty answer takes the earlier one back.
create function public.set_application_channel(p_job_id text, p_channel text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
 if uid is null then raise insufficient_privilege; end if;
 if p_channel is null then delete from public.application_channels c where c.user_id = uid and c.job_id = p_job_id; return true; end if;
 if not exists (select 1 from public.saved_jobs s where s.user_id = uid and s.job_id = p_job_id and s.status <> 'Saved')
  and not exists (select 1 from public.application_events e where e.user_id = uid and e.job_id = p_job_id and e.kind = 'status' and e.detail ->> 'to' <> 'Saved') then return false; end if;
 insert into public.application_channels (user_id, job_id, channel) values (uid, p_job_id, p_channel)
  on conflict (user_id, job_id) do update set channel = excluded.channel, updated_at = now();
 return true;
end $$;
revoke all on function public.set_application_channel(text, text) from public, anon;
grant execute on function public.set_application_channel(text, text) to authenticated;

do $$
declare v_def text := pg_get_functiondef('public.export_my_data()'::regprocedure); v_new text;
begin
 v_new := replace(v_def, $a$ 'job_preferences', ($a$, $b$ 'how_you_applied', (select jsonb_agg(jsonb_build_object('title', j.title, 'company', j.company, 'job_id', t.job_id, 'channel', t.channel, 'updated_at', t.updated_at) order by t.updated_at)
    from public.application_channels t left join public.job_postings j on j.id = t.job_id where t.user_id = uid),
  'job_preferences', ($b$);
 if v_new = v_def then raise exception 'Nothing to change in export_my_data'; end if;
 execute v_new;
end $$;
notify pgrst, 'reload schema';
