-- Earlier versions of the main CV (report FR-6.6): the builder used to keep only the latest draft.
-- A version is kept when an editing session ends, before a rewrite, when the student names one, when they mark a job as
-- applied, and before a restore. The student opens, names, restores or deletes them; nobody else can read them.
-- Photos are stored once per student, so fifty versions with the same photo do not store it fifty times.
create table public.cv_photos (
 user_id uuid not null references auth.users(id) on delete cascade,
 hash text not null check (hash ~ '^[0-9a-f]{64}$'),
 photo text not null,
 primary key (user_id, hash)
);
create table public.cv_versions (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 state jsonb not null check (jsonb_typeof(state) = 'object' and not state ? 'photo' and pg_column_size(state) <= 1000000),
 photo_hash text,
 name text check (char_length(name) between 1 and 80),
 -- The jobs this exact CV was current for: [{"jobId", "title", "company", "on"}].
 applications jsonb not null default '[]' check (jsonb_typeof(applications) = 'array'),
 edited_at timestamptz not null,
 created_at timestamptz not null default clock_timestamp(),
 foreign key (user_id, photo_hash) references public.cv_photos (user_id, hash)
);
create index cv_versions_owner on public.cv_versions (user_id, created_at desc);
alter table public.cv_photos enable row level security;
alter table public.cv_versions enable row level security;
-- Everything goes through the functions below.
revoke all on public.cv_photos, public.cv_versions from public, anon, authenticated;

create function careerforge_internal.drop_unused_cv_photos(p_user uuid) returns void language sql security definer set search_path = '' as $$
 delete from public.cv_photos p where p.user_id = p_user
  and not exists (select 1 from public.cv_versions v where v.user_id = p.user_id and v.photo_hash = p.hash);
$$;

-- Keeps the present CV and gives the version's id. The same CV is never kept twice in a row.
create function careerforge_internal.keep_cv_version(p_user uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare site public.portfolio_sites; latest public.cv_versions; v_state jsonb; v_photo text; v_hash text; v_id uuid;
begin
 select * into site from public.portfolio_sites s where s.user_id = p_user for update;
 if not found then return null; end if;
 v_state := site.draft - 'photo';
 v_photo := site.draft ->> 'photo';
 if v_photo is not null then v_hash := encode(sha256(convert_to(v_photo, 'UTF8')), 'hex'); end if;
 select * into latest from public.cv_versions v where v.user_id = p_user order by v.created_at desc limit 1;
 if found and latest.state = v_state and latest.photo_hash is not distinct from v_hash then return latest.id; end if;
 if v_hash is not null then insert into public.cv_photos values (p_user, v_hash, v_photo) on conflict do nothing; end if;
 insert into public.cv_versions (user_id, state, photo_hash, edited_at) values (p_user, v_state, v_hash, site.updated_at) returning id into v_id;
 -- The newest 50 stay, and so do versions that were named or used for an application (200 at most).
 delete from public.cv_versions v where v.id in (
  select o.id from (select x.id, x.name is null and x.applications = '[]' as plain,
    row_number() over (partition by x.name is null and x.applications = '[]' order by x.created_at desc) as place
   from public.cv_versions x where x.user_id = p_user) o
  where o.place > case when o.plain then 50 else 200 end);
 perform careerforge_internal.drop_unused_cv_photos(p_user);
 return v_id;
end $$;

create or replace function public.save_portfolio_site(p_draft jsonb, p_revision uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare owner_id uuid := auth.uid(); item public.portfolio_sites; v_last timestamptz; v_changed integer;
begin
  if owner_id is null then raise insufficient_privilege; end if;
  if p_draft is null or jsonb_typeof(p_draft) <> 'object' then raise invalid_parameter_value; end if;
  select * into item from public.portfolio_sites where user_id = owner_id for update;
  if not found then
    if p_revision is not null then return jsonb_build_object('conflict', true); end if;
    insert into public.portfolio_sites (user_id, draft) values (owner_id, p_draft);
  elsif item.revision is distinct from p_revision then
    return jsonb_build_object('conflict', true);
  else
    -- The CV about to be replaced is kept when its editing session was over (a 10 minute pause), when it is being rewritten
    -- (three or more parts change in one save, as AI does), or when 30 minutes of steady editing have passed.
    -- The built-in example person is not somebody's CV.
    if item.draft is distinct from p_draft and coalesce(item.draft #>> '{data,email}', '') <> 'sara.khoury@email.com' then
      select max(v.created_at) into v_last from public.cv_versions v where v.user_id = owner_id;
      select count(*) into v_changed from unnest(array['name', 'role', 'summary', 'experience', 'education', 'projects', 'skills']) part
       where item.draft -> 'data' -> part is distinct from p_draft -> 'data' -> part;
      if item.updated_at < clock_timestamp() - interval '10 minutes' or v_changed >= 3
        or coalesce(v_last, item.created_at) < clock_timestamp() - interval '30 minutes' then
        perform careerforge_internal.keep_cv_version(owner_id);
      end if;
    end if;
    update public.portfolio_sites set draft = p_draft, revision = gen_random_uuid(), updated_at = clock_timestamp()
     where user_id = owner_id;
  end if;
  return public.get_portfolio_site();
end $$;

-- "Which CV did I have when I applied?" Marking a job as applied keeps the CV of that moment and writes the job on it.
create function careerforge_internal.keep_cv_on_apply() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
 if new.status = 'Applied' and (tg_op = 'INSERT' or old.status is distinct from new.status) then
  v_id := careerforge_internal.keep_cv_version(new.user_id);
  update public.cv_versions v set applications = v.applications || coalesce((select jsonb_build_array(jsonb_build_object('jobId', j.id, 'title', j.title, 'company', j.company, 'on', current_date))
    from public.job_postings j where j.id = new.job_id), '[]')
   where v.id = v_id and jsonb_array_length(v.applications) < 200
    and not v.applications @> jsonb_build_array(jsonb_build_object('jobId', new.job_id));
 end if;
 return null;
end $$;
create trigger careerforge_saved_job_cv after insert or update of status on public.saved_jobs
 for each row execute function careerforge_internal.keep_cv_on_apply();

-- Newest first, without photos and private notes. The application compares them to say what changed.
create function public.list_cv_versions() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
 if uid is null then raise insufficient_privilege; end if;
 return jsonb_build_object(
  'current', (select jsonb_build_object('state', s.draft - 'photo', 'photoHash', case when s.draft ->> 'photo' is not null then encode(sha256(convert_to(s.draft ->> 'photo', 'UTF8')), 'hex') end,
    'editedAt', s.updated_at, 'revision', s.revision) from public.portfolio_sites s where s.user_id = uid),
  'versions', coalesce((select jsonb_agg(jsonb_build_object('id', v.id, 'state', v.state, 'photoHash', v.photo_hash, 'name', v.name, 'applications', v.applications, 'editedAt', v.edited_at) order by v.created_at desc)
    from public.cv_versions v where v.user_id = uid), '[]'));
end $$;

create function public.get_cv_version(p_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
 select v.state || jsonb_build_object('photo', p.photo) from public.cv_versions v
  left join public.cv_photos p on p.user_id = v.user_id and p.hash = v.photo_hash
  where v.id = p_id and v.user_id = auth.uid();
$$;

-- Without an id it keeps the CV as it is now, under this name. An empty name removes the name.
create function public.name_cv_version(p_id uuid, p_name text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); v_id uuid := p_id; v_name text := nullif(btrim(p_name), '');
begin
 if uid is null then raise insufficient_privilege; end if;
 if char_length(v_name) > 80 or (p_id is null and v_name is null) then raise invalid_parameter_value; end if;
 if v_id is null then v_id := careerforge_internal.keep_cv_version(uid); end if;
 update public.cv_versions v set name = v_name where v.id = v_id and v.user_id = uid;
 return found;
end $$;

-- The present CV is kept first, so a restore can always be undone. The published website stays as it is.
create function public.restore_cv_version(p_id uuid, p_revision uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); v_revision uuid; v_state jsonb;
begin
 if uid is null then raise insufficient_privilege; end if;
 select s.revision into v_revision from public.portfolio_sites s where s.user_id = uid for update;
 v_state := public.get_cv_version(p_id);
 if v_state is null then return jsonb_build_object('missing', true); end if;
 if v_revision is distinct from p_revision then return jsonb_build_object('conflict', true); end if;
 perform careerforge_internal.keep_cv_version(uid);
 update public.portfolio_sites set draft = v_state, revision = gen_random_uuid(), updated_at = clock_timestamp() where user_id = uid;
 return jsonb_build_object('restored', true);
end $$;

create function public.delete_cv_version(p_id uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); v_found boolean;
begin
 if uid is null then raise insufficient_privilege; end if;
 delete from public.cv_versions v where v.id = p_id and v.user_id = uid;
 v_found := found;
 perform careerforge_internal.drop_unused_cv_photos(uid);
 return v_found;
end $$;

revoke all on function careerforge_internal.drop_unused_cv_photos(uuid), careerforge_internal.keep_cv_version(uuid), careerforge_internal.keep_cv_on_apply(),
 public.list_cv_versions(), public.get_cv_version(uuid), public.name_cv_version(uuid, text), public.restore_cv_version(uuid, uuid), public.delete_cv_version(uuid) from public, anon, authenticated;
grant execute on function public.list_cv_versions(), public.get_cv_version(uuid), public.name_cv_version(uuid, text), public.restore_cv_version(uuid, uuid), public.delete_cv_version(uuid) to authenticated;

-- "Download my data" now includes the versions; the rest of this function is unchanged.
create or replace function public.export_my_data() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
 uid uuid := auth.uid();
 -- Internal columns that mean nothing to the person, removed wherever they appear.
 h constant text[] := array['user_id', 'revision', 'request_id', 'creation_payload', 'idempotency_key', 'source_revision', 'published_revision',
  'decided_by', 'checked_by', 'read_by', 'issued_by', 'revoked_by', 'marked_by', 'claim_id', 'evidence_id', 'link_id', 'content_version'];
 result jsonb;
begin
 if uid is null then raise exception 'Not authenticated' using errcode = '42501'; end if;
 select jsonb_build_object(
  'account', (select jsonb_build_object('email', u.email, 'created_at', u.created_at, 'last_sign_in_at', u.last_sign_in_at) from auth.users u where u.id = uid),
  'profile', (select to_jsonb(p) - 'id' from public.profiles p where p.id = uid),
  'education', (select jsonb_agg(to_jsonb(t) - h - 'id' order by t.created_at) from public.education_records t where t.user_id = uid),
  'experience', (select jsonb_agg(to_jsonb(t) - h - 'id' order by t.created_at) from public.experience_records t where t.user_id = uid),
  'languages', (select jsonb_agg(to_jsonb(t) - h - 'id' order by t.created_at) from public.profile_languages t where t.user_id = uid),
  'verification', (select jsonb_agg((to_jsonb(c) - h - array['id', 'education_id', 'experience_id', 'language_id']) || jsonb_build_object(
     'files', (select jsonb_agg(jsonb_build_object('file_name', e.file_name, 'size_bytes', e.size_bytes, 'created_at', e.created_at,
        'text_read_from_it', (select x.text from public.evidence_text x where x.evidence_id = e.id),
        'automatic_check', (select to_jsonb(k) - h from public.evidence_checks k where k.evidence_id = e.id)) order by e.created_at)
       from public.claim_evidence e where e.claim_id = c.id),
     'links', (select jsonb_agg(jsonb_build_object('url', l.url, 'created_at', l.created_at,
        'automatic_check', (select to_jsonb(k) - h from public.link_checks k where k.link_id = l.id)) order by l.created_at)
       from public.claim_links l where l.claim_id = c.id),
     'history', (select jsonb_agg(jsonb_build_object('by', v.actor, 'action', v.action, 'note', v.note, 'created_at', v.created_at) order by v.created_at)
       from public.claim_events v where v.claim_id = c.id)) order by c.created_at)
    from public.claims c where c.user_id = uid),
  'skill_checks', (select jsonb_agg(to_jsonb(t) - h - 'id' order by t.taken_at) from public.skill_check_attempts t where t.user_id = uid),
  'skill_check_sessions', (select jsonb_agg(to_jsonb(t) - h - array['id', 'result_id', 'question_order', 'option_orders'] order by t.started_at) from public.skill_check_sessions t where t.user_id = uid),
  'project_interviews', (select jsonb_agg(to_jsonb(t) - h - 'id'
     - case when t.submitted_at is null and t.decided_at is null then array['questions'] else '{}'::text[] end
     - case when t.decided_at is null then array['ai_review', 'ai_reviewed_at'] else '{}'::text[] end order by t.created_at)
    from public.project_interviews t where t.user_id = uid),
  'saved_jobs', (select jsonb_agg((to_jsonb(t) - h) || jsonb_build_object('title', j.title, 'company', j.company, 'link', j.source_url) order by t.created_at)
    from public.saved_jobs t left join public.job_postings j on j.id = t.job_id where t.user_id = uid),
  'job_preferences', (select to_jsonb(t) - h from public.job_preferences t where t.user_id = uid),
  'application_history', (select jsonb_agg(to_jsonb(t) - h - 'id' order by t.created_at) from public.application_events t where t.user_id = uid),
  'prepared_applications', (select jsonb_agg(to_jsonb(t) - h order by t.created_at) from public.application_packages t where t.user_id = uid),
  'sent_applications', (select jsonb_agg(to_jsonb(t) - h - 'id' order by t.started_at) from public.application_submissions t where t.user_id = uid),
  'application_settings', (select to_jsonb(t) - h from public.application_settings t where t.user_id = uid),
  'cv_and_portfolio', (select to_jsonb(t) - h from public.portfolio_sites t where t.user_id = uid),
  'cv_versions', (select jsonb_agg((to_jsonb(t) - h - array['id', 'created_at', 'photo_hash']) || jsonb_build_object('photo_number',
     (select n.number from (select x.hash, row_number() over (order by x.hash) as number from public.cv_photos x where x.user_id = uid) n where n.hash = t.photo_hash)) order by t.created_at desc)
    from public.cv_versions t where t.user_id = uid),
  'cv_photos', (select jsonb_agg(jsonb_build_object('number', n.number, 'photo', n.photo) order by n.number)
    from (select x.photo, row_number() over (order by x.hash) as number from public.cv_photos x where x.user_id = uid) n),
  'profile_portfolio', (select to_jsonb(t) - h - 'id' from public.portfolios t where t.user_id = uid),
  'checked_facts_page', (select to_jsonb(t) - h from public.trust_pages t where t.user_id = uid),
  'roadmaps', (select jsonb_agg(to_jsonb(t) - h order by t.started_at) from public.learning_enrollments t where t.user_id = uid),
  'roadmap_progress', (select jsonb_agg(to_jsonb(t) - h order by t.updated_at) from public.learning_progress t where t.user_id = uid),
  'roadmap_feedback', (select jsonb_agg(to_jsonb(t) - h - 'id' order by t.created_at) from public.roadmap_feedback t where t.user_id = uid),
  'adapted_projects', (select jsonb_agg(to_jsonb(t) - h order by t.updated_at) from public.project_adaptations t where t.user_id = uid),
  'degree_plan', (select to_jsonb(t) - h from public.degree_plans t where t.user_id = uid),
  'courses', (select jsonb_agg(to_jsonb(t) - h - 'id' order by t.created_at) from public.plan_courses t where t.user_id = uid),
  'saved_workshops', (select jsonb_agg(to_jsonb(t) - h order by t.created_at) from public.workshop_bookmarks t where t.user_id = uid),
  'suggested_workshops', (select jsonb_agg(to_jsonb(t) - h order by t.created_at) from public.workshop_suggestions t where t.user_id = uid),
  'workshop_enrollments', (select jsonb_agg((to_jsonb(t) - h - 'id') || jsonb_build_object('title', w.title) order by t.created_at)
    from public.workshop_enrollments t left join public.certified_workshops w on w.id = t.workshop_id where t.user_id = uid),
  'workshop_certificates', (select jsonb_agg((to_jsonb(t) - h - 'enrollment_id') || jsonb_build_object('title', w.title) order by t.issued_at)
    from public.workshop_certificates t left join public.certified_workshops w on w.id = t.workshop_id where t.user_id = uid),
  'assistant_chats', (select jsonb_agg(to_jsonb(t) - h - 'id' order by t.created_at) from public.assistant_chats t where t.user_id = uid),
  'ai_answers', (select jsonb_agg(jsonb_build_object('tool', t.feature, 'model', t.model, 'status', t.status, 'answer', t.output, 'created_at', t.created_at) order by t.created_at)
    from public.ai_runs t where t.user_id = uid),
  'fault_reports', (select jsonb_agg(to_jsonb(t) - h - array['id', 'fingerprint'] order by t.first_seen) from public.diagnostic_snapshots t where t.user_id = uid)
 ) into result;
 return jsonb_build_object('data', jsonb_strip_nulls(result), 'files', coalesce((
  select jsonb_agg(jsonb_build_object('path', o.name, 'name', coalesce(e.file_name, 'file')) order by o.created_at, o.name)
  from storage.objects o left join lateral (select x.file_name from public.claim_evidence x where x.storage_path = o.name limit 1) e on true
  where o.bucket_id = 'claim-evidence' and (storage.foldername(o.name))[1] = uid::text), '[]'::jsonb));
end $$;
revoke all on function public.export_my_data() from public, anon;
grant execute on function public.export_my_data() to authenticated;
notify pgrst, 'reload schema';
