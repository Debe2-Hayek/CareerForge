-- The profile portfolio listed a proven skill only when the pass was for version 1 of the React or SQL
-- check. A pass counts for every version and every published check, as on the profile, CV and trust page.
create or replace function careerforge_internal.portfolio_source(p_owner uuid) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'name', p.full_name, 'headline', p.headline, 'location', p.location,
    'bio', p.bio, 'education', p.education_summary, 'project', p.project_summary,
    'skills', coalesce((select jsonb_agg(s.skill order by s.position) from unnest(p.self_reported_skills) with ordinality s(skill,position)
      where exists (select 1 from public.skill_check_attempts a where a.user_id = p_owner
        and a.passed and lower(a.skill) = lower(btrim(s.skill)))), '[]'::jsonb)
  ) from public.profiles p where p.id = p_owner;
$$;
revoke all on function careerforge_internal.portfolio_source(uuid) from public, anon, authenticated;
