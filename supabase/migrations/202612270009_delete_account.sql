-- "Delete my account": the signed-in person removes everything CareerForge holds about them.
-- 1. begin_account_deletion(): withdraws their proof records and lists their files.
-- 2. The server removes the files through the Storage API (SQL may not delete stored files).
-- 3. finish_account_deletion(): refuses while a file remains, then deletes the user. Every table follows by cascade.
-- Both steps need a password typed in the last few minutes, checked here and not only in the app.

create or replace function careerforge_internal.password_is_recent() returns boolean
language sql stable set search_path = '' as $$
 select exists (
  select 1 from jsonb_array_elements(case when jsonb_typeof(auth.jwt() -> 'amr') = 'array' then auth.jwt() -> 'amr' else '[]'::jsonb end) entry
  where entry ->> 'method' = 'password' and entry ->> 'timestamp' ~ '^[0-9]{1,12}$'
   and to_timestamp((entry ->> 'timestamp')::bigint) > clock_timestamp() - interval '5 minutes')
$$;
revoke all on function careerforge_internal.password_is_recent() from public, anon, authenticated;

create or replace function careerforge_internal.withdraw_claims(p_user uuid) returns void
language plpgsql set search_path = '' as $$
begin
 -- A reviewer's saved AI answers can repeat what a proof or an interview said, and do not name the student.
 -- They only save a second request, so all of them are emptied. The rows stay, so daily limits still count.
 if exists (select 1 from public.claims c where c.user_id = p_user)
  or exists (select 1 from public.claim_evidence e where e.user_id = p_user)
  or exists (select 1 from public.project_interviews i where i.user_id = p_user) then
  update public.ai_runs set output = null, status = 'failed'
   where feature in ('evidence_check', 'interview_review') and output is not null;
 end if;
 delete from public.claim_evidence where user_id = p_user;
 delete from public.claims where user_id = p_user;
end $$;
revoke all on function careerforge_internal.withdraw_claims(uuid) from public, anon, authenticated;

create or replace function public.begin_account_deletion() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
 uid uuid := auth.uid();
 files jsonb;
begin
 if uid is null then raise exception 'Not authenticated' using errcode = '42501'; end if;
 if public.careerforge_is_admin() then return jsonb_build_object('status', 'admin'); end if;
 if not careerforge_internal.password_is_recent() then return jsonb_build_object('status', 'password'); end if;
 -- Badges go before the files: nobody can remove a proof and keep what it proved.
 perform careerforge_internal.withdraw_claims(uid);
 select coalesce(jsonb_agg(f.name), '[]'::jsonb) into files from (
  select o.name from storage.objects o
   where o.bucket_id = 'claim-evidence' and (storage.foldername(o.name))[1] = uid::text order by o.name limit 500) f;
 return jsonb_build_object('status', 'ready', 'files', files);
end $$;
revoke all on function public.begin_account_deletion() from public, anon;
grant execute on function public.begin_account_deletion() to authenticated;

create or replace function public.finish_account_deletion() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
 uid uuid := auth.uid();
begin
 if uid is null then raise exception 'Not authenticated' using errcode = '42501'; end if;
 if public.careerforge_is_admin() then return jsonb_build_object('status', 'admin'); end if;
 if not careerforge_internal.password_is_recent() then return jsonb_build_object('status', 'password'); end if;
 if exists (select 1 from storage.objects o where o.bucket_id = 'claim-evidence' and (storage.foldername(o.name))[1] = uid::text) then
  return jsonb_build_object('status', 'files');
 end if;
 perform careerforge_internal.withdraw_claims(uid);
 -- Sessions point at attempts without a cascade, so they go first.
 delete from public.skill_check_sessions where user_id = uid;
 delete from auth.flow_state where user_id = uid; -- the one sign-in table without a link to the user
 delete from auth.users where id = uid;
 return jsonb_build_object('status', 'deleted');
end $$;
revoke all on function public.finish_account_deletion() from public, anon;
grant execute on function public.finish_account_deletion() to authenticated;

-- A sign-in token stays valid for up to an hour after the account is gone. Without this, it could still store a file.
create or replace function public.careerforge_has_account() returns boolean
language sql stable security definer set search_path = '' as $$
 select exists (select 1 from public.profiles p where p.id = (select auth.uid()))
$$;
revoke all on function public.careerforge_has_account() from public, anon;
grant execute on function public.careerforge_has_account() to authenticated;
alter policy claim_evidence_files_owner_insert on storage.objects
 with check (bucket_id = 'claim-evidence' and (storage.foldername(name))[1] = (select auth.uid())::text and (select public.careerforge_has_account()));
