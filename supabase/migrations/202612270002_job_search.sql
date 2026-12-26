-- Broad job coverage: more permitted sources, professions, one entry per opening, matching inside the database,
-- job preferences, and a login that can only import jobs (used by the scheduled refresh).
create extension if not exists vector with schema extensions;

alter table public.job_postings
  add column field text not null default 'other',
  -- The same for one opening on several sites; computed at import.
  add column fingerprint text,
  -- The listing that is shown instead of this one.
  add column duplicate_of text,
  -- 64 numbers from the open model potion-base-2M, computed on our side.
  add column meaning extensions.vector(64),
  drop constraint job_postings_source_check,
  drop constraint job_postings_region_check;
alter table public.job_postings
  add constraint job_postings_source_check check (source in ('fictional', 'himalayas', 'greenhouse', 'workable', 'lever', 'ashby', 'jobicy', 'remotive', 'arbeitnow', 'jooble')),
  add constraint job_postings_region_check check (region is null or region in ('lebanon', 'mena', 'worldwide', 'international', 'abroad')),
  add constraint job_postings_field_check check (field in ('software', 'data', 'engineering', 'design', 'marketing', 'sales', 'support', 'finance', 'hr', 'product', 'operations', 'logistics', 'health',
    'education', 'hospitality', 'legal', 'writing', 'other')),
  add constraint job_postings_fingerprint_check check (char_length(fingerprint) <= 300);
create index job_postings_fingerprint_idx on public.job_postings (fingerprint) where fingerprint is not null;
update public.job_postings set field = case when id = '4' then 'data' else 'software' end where source = 'fictional';

-- What a student is looking for. It only changes the order of the results; nothing is hidden because of it.
create table public.job_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  fields text[] not null default '{}' check (cardinality(fields) <= 18 and char_length(array_to_string(fields, ',')) <= 400),
  regions text[] not null default '{}' check (regions <@ array['lebanon', 'mena', 'worldwide', 'international', 'abroad']),
  modes text[] not null default '{}' check (modes <@ array['Remote', 'Hybrid', 'On-site']),
  types text[] not null default '{}' check (types <@ array['Full-time', 'Part-time', 'Internship', 'Contract', 'Temporary']),
  updated_at timestamptz not null default clock_timestamp()
);
alter table public.job_preferences enable row level security;
revoke all on public.job_preferences from public, anon, authenticated;
grant select on public.job_preferences to authenticated;
-- The app saves with an upsert, which sets user_id again; the owner rule below keeps it the person's own.
grant insert (user_id, fields, regions, modes, types), update (user_id, fields, regions, modes, types) on public.job_preferences to authenticated;
create policy job_preferences_owner on public.job_preferences to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- Search, filter and rank in one place. Guests may use it too (a source we show forbids asking for an account first),
-- so it returns at most 48 current listings a call and never touches user data.
-- Points: skills 45, meaning 35, experience level 10 (minus 15 when far above the student), preferences 26, freshness 5.
create function public.search_jobs(
  p_terms text[] default '{}', p_region text default null, p_mode text default null, p_type text default null, p_level text default null, p_field text default null, p_listing text default null,
  p_skills text[] default '{}', p_meaning text default null, p_goal integer default null, p_fields text[] default '{}', p_regions text[] default '{}', p_modes text[] default '{}', p_types text[] default '{}',
  p_chosen boolean default false, p_newest boolean default false, p_limit integer default 24, p_offset integer default 0
) returns jsonb language sql stable security definer set search_path = '' as $$
  with current_jobs as materialized (
    select j.* from public.job_postings j where j.duplicate_of is null and public.careerforge_job_is_current(j)
  ), found as (
    select j.*, coalesce((select array_agg(s) from unnest(j.skills) s where lower(s) = any (select lower(k) from unnest(p_skills) k)), '{}') as matched,
      case when p_meaning is null or j.meaning is null then null else 1 - (j.meaning operator(extensions.<=>) p_meaning::extensions.vector) end as closeness,
      array_position(array['internship', 'entry', 'mid', 'senior', 'lead'], j.experience_level) - 1 as rank
    from current_jobs j
    where (p_region is null or j.region = p_region) and (p_mode is null or j.work_mode = p_mode) and (p_type is null or j.employment_type = p_type) and (p_field is null or j.field = p_field)
      and (p_level is null or (p_level = 'unstated' and j.experience_level is null) or j.experience_level = p_level)
      and (p_listing is null or (p_listing = 'demo') = j.is_fictional)
      and not exists (select 1 from unnest(p_terms[1:8]) t where position(lower(t) in lower(j.title || ' ' || j.company || ' ' || j.location || ' ' || array_to_string(j.skills, ' '))) = 0)
  ), scored as (
    -- A field or place the person chose counts for more than one read from the profile.
    select f.*, (
      case when cardinality(f.skills) = 0 then 0 else 24 * least(cardinality(f.matched), 5) / 5.0 + 12.0 * cardinality(f.matched) / cardinality(f.skills) end
      + 30 * greatest(0, least(1, (coalesce(f.closeness, 0) - 0.2) / 0.5))
      + case when p_goal is null or f.rank is null then 5 when f.rank - p_goal >= 2 then -15 else 10 - 4 * abs(f.rank - p_goal) end
      + case when f.field = any (p_fields) then case when p_chosen then 45 else 24 end else 0 end
      + case when f.region = any (p_regions) then 14 when cardinality(p_regions) = 0 then case f.region when 'lebanon' then 6 when 'abroad' then 0 else 3 end else 0 end
      + case when f.work_mode = any (p_modes) then 4 else 0 end + case when f.employment_type = any (p_types) then 4 else 0 end
      + 5 * exp(-extract(epoch from now() - coalesce(f.published_at, now() - interval '30 days')) / 1209600.0)
    )::real as fit
    from found f
  ), spread as (
    -- Each further opening of one company moves down a little, so one employer or one role in ten cities cannot fill the page.
    select s.*, row_number() over (partition by lower(s.company) order by case when p_newest then s.published_at end desc nulls last, s.fit desc, s.published_at desc nulls last, s.id) - 1 as repeat
    from scored s
  ), page as (
    select s.*, row_number() over (order by case when p_newest then s.published_at - s.repeat * interval '4 hours' end desc nulls last, s.fit - 3 * s.repeat desc, s.published_at desc nulls last, s.id) as place
    from spread s order by place limit greatest(1, least(p_limit, 48)) offset greatest(0, least(p_offset, 5000))
  )
  select jsonb_build_object(
    'total', (select count(*) from found), 'live', (select count(*) from current_jobs where not is_fictional), 'demo', (select count(*) from current_jobs where is_fictional),
    'jobs', coalesce((select jsonb_agg(jsonb_build_object(
      'id', id, 'title', title, 'company', company, 'initials', initials, 'location', location, 'work_mode', work_mode, 'employment_type', employment_type, 'skills', skills, 'description', description,
      'color', color, 'is_active', is_active, 'is_fictional', is_fictional, 'source', source, 'region', region, 'source_url', source_url, 'apply_url', apply_url, 'seniority', seniority,
      'experience_level', experience_level, 'salary_text', salary_text, 'published_at', published_at, 'expires_at', expires_at, 'fetched_at', fetched_at, 'field', field,
      'matched', matched, 'closeness', closeness, 'fit', fit) order by place) from page), '[]'::jsonb));
$$;
revoke all on function public.search_jobs(text[], text, text, text, text, text, text, text[], text, integer, text[], text[], text[], text[], boolean, boolean, integer, integer) from public;
grant execute on function public.search_jobs(text[], text, text, text, text, text, text, text[], text, integer, text[], text[], text[], text[], boolean, boolean, integer, integer) to anon, authenticated;

-- After an import: show each opening once (the employer's own board first, then the site that had it first) and
-- remove closed rows nobody saved.
create function public.finish_job_import() returns void language plpgsql security definer set search_path = '' as $$
begin
  delete from public.job_postings j where j.source <> 'fictional'
    and (not j.is_active or j.expires_at <= now() or j.fetched_at < now() - interval '7 days')
    and not exists (select 1 from public.saved_jobs s where s.job_id = j.id);
  update public.job_postings j set duplicate_of = r.shown from (
    select k.id, nullif(first_value(k.id) over (partition by k.fingerprint
      order by array_position(array['greenhouse', 'lever', 'ashby', 'workable', 'himalayas', 'jobicy', 'remotive', 'arbeitnow', 'jooble'], k.source), k.published_at nulls last, k.id), k.id) as shown
    from public.job_postings k where k.source <> 'fictional' and k.fingerprint is not null and public.careerforge_job_is_current(k)
  ) r where r.id = j.id and j.duplicate_of is distinct from r.shown;
end;
$$;

-- The scheduled refresh signs in as this role. It can write live listings and nothing else: no users, no demo jobs.
-- It has no password until the owner sets one, so it cannot sign in before that.
do $$ begin
  if not exists (select 1 from pg_catalog.pg_roles where rolname = 'careerforge_job_importer') then create role careerforge_job_importer login noinherit connection limit 3; end if;
end $$;
grant usage on schema public, extensions to careerforge_job_importer;
grant select, insert, update on public.job_postings to careerforge_job_importer;
create policy job_postings_import on public.job_postings to careerforge_job_importer using (source <> 'fictional') with check (source <> 'fictional');
revoke all on function public.finish_job_import() from public, anon, authenticated;
grant execute on function public.finish_job_import() to careerforge_job_importer;
notify pgrst, 'reload schema';
