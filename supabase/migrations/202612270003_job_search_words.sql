-- The job search also accepts words that mean the same ("nurse" finds "Nursing Assistant"). The app sends them with each
-- term (src/lib/jobs/search-words.ts). Same signature, so the site keeps working before and after the new version is deployed.
create or replace function public.search_jobs(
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
      -- Each term is "typed|same meaning|...": every typed word may be anywhere, the others only in the title.
      and not exists (select 1 from unnest(p_terms[1:8]) t where exists (select 1 from unnest(string_to_array(split_part(lower(t), '|', 1), ' ')) w where position(w in lower(j.title || ' ' || j.company || ' ' || j.location || ' ' || array_to_string(j.skills, ' '))) = 0)
        and not exists (select 1 from unnest((string_to_array(lower(t), '|'))[2:20]) w where w <> '' and position(w in ' ' || translate(lower(j.title), '()/,:&', '      ') || ' ') > 0))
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
    )::real as fit,
      -- What was searched for in the title counts more than the same word in a skill list.
      (select count(*) from unnest(p_terms[1:8]) t where exists (select 1 from unnest(string_to_array(lower(t), '|')) w where w <> '' and position(w in ' ' || translate(lower(f.title), '()/,:&', '      ') || ' ') > 0)) as in_title
    from found f
  ), spread as (
    -- Each further opening of one company moves down a little, so one employer or one role in ten cities cannot fill the page.
    select s.*, row_number() over (partition by lower(s.company) order by case when p_newest then s.published_at end desc nulls last, s.fit + 25 * s.in_title desc, s.published_at desc nulls last, s.id) - 1 as repeat
    from scored s
  ), page as (
    select s.*, row_number() over (order by case when p_newest then s.published_at - s.repeat * interval '4 hours' end desc nulls last, s.fit + 25 * s.in_title - 3 * s.repeat desc, s.published_at desc nulls last, s.id) as place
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
notify pgrst, 'reload schema';
