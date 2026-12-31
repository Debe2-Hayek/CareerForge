-- Skills, careers and courses an admin manages (report FR-A.2). The built-in lists stay in the code; these tables hold what an admin changes or adds.
-- Written only by functions that check the role themselves and write the action log.

create table public.career_settings (
 id text primary key check (id ~ '^[a-z0-9-]{1,60}$'),
 -- True: a career an admin added. False: changes to a career that has a roadmap in the code.
 own boolean not null,
 hidden boolean not null default false,
 title text check (char_length(btrim(title)) between 2 and 80),
 tagline text check (char_length(btrim(tagline)) between 2 and 200),
 field text check (field ~ '^[a-z]{2,20}$'),
 -- Words in a job title that belong to this career.
 titles text[] not null default '{}' check (cardinality(titles) <= 20),
 -- [{ "name": "Excel", "priority": "critical" }]
 skills jsonb not null default '[]' check (jsonb_typeof(skills) = 'array' and jsonb_array_length(skills) <= 40),
 -- { "topic-id": "optional" }: topics of a roadmap whose importance an admin changed.
 priorities jsonb not null default '{}' check (jsonb_typeof(priorities) = 'object' and octet_length(priorities::text) <= 8000),
 updated_at timestamptz not null default clock_timestamp(),
 constraint career_settings_own_is_complete check (not own or (title is not null and tagline is not null and field is not null and cardinality(titles) > 0 and jsonb_array_length(skills) >= 3))
);

create table public.skill_names (
 name text primary key check (name = btrim(name) and char_length(name) between 2 and 60),
 -- Other ways people write it.
 spellings text[] not null default '{}' check (cardinality(spellings) <= 15),
 updated_at timestamptz not null default clock_timestamp()
);
create unique index skill_names_once on public.skill_names (lower(name));

create table public.course_settings (
 url text primary key check (url ~ '^https?://' and char_length(url) <= 1000),
 -- True: a course an admin added. False: a course of the built-in list that is hidden.
 own boolean not null,
 hidden boolean not null default false,
 title text check (char_length(btrim(title)) between 2 and 160),
 author text check (char_length(author) <= 120),
 topic text check (char_length(btrim(topic)) between 2 and 60),
 updated_at timestamptz not null default clock_timestamp(),
 constraint course_settings_own_is_complete check (case when own then url ~ '^https://' and title is not null and topic is not null else hidden end)
);

alter table public.career_settings enable row level security;
alter table public.skill_names enable row level security;
alter table public.course_settings enable row level security;
revoke all on public.career_settings, public.skill_names, public.course_settings from public, anon, authenticated;
grant select on public.career_settings, public.skill_names, public.course_settings to authenticated;
-- The import finds the added skills in new listings.
grant select on public.skill_names to careerforge_job_importer;
create policy career_settings_read on public.career_settings for select to authenticated using (true);
create policy skill_names_read on public.skill_names for select to authenticated, careerforge_job_importer using (true);
create policy course_settings_read on public.course_settings for select to authenticated using (true);

-- A search pattern for whole words, whatever signs they contain ("C++", "Node.js").
create function careerforge_internal.whole_words(p_words text[], p_ending text default '') returns text language sql immutable set search_path = '' as $$
 select '(?<![[:alnum:]])(' || string_agg(regexp_replace(regexp_replace(btrim(w), '([^[:alnum:][:space:]])', '\\\1', 'g'), '\s+', '\\s+', 'g'), '|') || ')' || p_ending || '(?![[:alnum:]])' from unnest(p_words) w where btrim(w) <> '';
$$;
revoke all on function careerforge_internal.whole_words(text[], text) from public, anon, authenticated;

-- What changed between two rows, for the log.
create function careerforge_internal.changes_between(p_was jsonb, p_now jsonb) returns jsonb language sql immutable set search_path = '' as $$
 select jsonb_object_agg(key, jsonb_build_object('from', left(a.value #>> '{}', 300), 'to', left(b.value #>> '{}', 300))) from jsonb_each(p_was) a join jsonb_each(p_now) b using (key)
  where a.value is distinct from b.value and key <> 'updated_at';
$$;
revoke all on function careerforge_internal.changes_between(jsonb, jsonb) from public, anon, authenticated;

-- p_id null adds a career. p_title is only for the log of a built-in career, whose name is in the code.
create function public.save_career(p_id text, p jsonb, p_title text) returns text language plpgsql security definer set search_path = '' as $$
declare was public.career_settings; now_ public.career_settings; v_new boolean := p_id is null; v_changes jsonb; v_name text;
begin
 perform careerforge_internal.admin_only();
 if jsonb_typeof(p) is distinct from 'object' or octet_length(p::text) > 24000 then raise exception 'Invalid career' using errcode = '22023'; end if;
 if exists (select 1 from jsonb_array_elements(p->'skills') s where coalesce(s->>'priority', '') not in ('critical', 'important', 'optional') or char_length(btrim(coalesce(s->>'name', ''))) not between 1 and 60)
  or exists (select 1 from jsonb_each_text(p->'priorities') t where t.value not in ('critical', 'important', 'optional')) then raise exception 'Invalid priority' using errcode = '22023'; end if;
 if not v_new then select * into was from public.career_settings c where c.id = p_id for update; end if;
 if not v_new and was.id is null and p->>'title' is not null then raise exception 'Career not found' using errcode = 'P0002'; end if;
 now_.own := v_new or coalesce(was.own, false);
 now_.id := coalesce(p_id, left(btrim(regexp_replace(lower(p->>'title'), '[^a-z0-9]+', '-', 'g'), '-'), 40) || '-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));
 now_.id := ltrim(now_.id, '-');
 now_.hidden := coalesce((p->>'hidden')::boolean, false); now_.skills := coalesce(p->'skills', '[]'); now_.priorities := case when now_.own then '{}' else coalesce(p->'priorities', '{}') end; now_.updated_at := clock_timestamp(); now_.titles := '{}';
 if now_.own then
  now_.title := btrim(p->>'title'); now_.tagline := btrim(p->>'tagline'); now_.field := p->>'field';
  select coalesce(array_agg(btrim(value)), '{}') into now_.titles from jsonb_array_elements_text(p->'titles') where btrim(value) <> '';
 end if;
 insert into public.career_settings select now_.* on conflict (id) do update set hidden = excluded.hidden, title = excluded.title, tagline = excluded.tagline, field = excluded.field, titles = excluded.titles, skills = excluded.skills, priorities = excluded.priorities, updated_at = excluded.updated_at;
 v_name := coalesce(now_.title, p_title, now_.id);
 if v_new then perform careerforge_internal.log_admin('career.added', v_name, now_.id);
 else
  if was.id is null then was := now_; was.hidden := false; was.skills := '[]'; was.priorities := '{}'; end if;
  v_changes := careerforge_internal.changes_between(to_jsonb(was), to_jsonb(now_));
  if v_changes is not null then
   perform careerforge_internal.log_admin(case when was.hidden = now_.hidden then 'career.edited' when now_.hidden then 'career.hidden' else 'career.shown' end, v_name, now_.id, jsonb_build_object('changes', v_changes - 'hidden'));
  end if;
 end if;
 return now_.id;
end $$;

-- Deletes an added career, or puts a built-in one back to its standard.
create function public.delete_career(p_id text, p_title text) returns void language plpgsql security definer set search_path = '' as $$
declare c public.career_settings;
begin
 perform careerforge_internal.admin_only();
 delete from public.career_settings t where t.id = p_id returning * into c;
 if c.id is null then raise exception 'Career not found' using errcode = 'P0002'; end if;
 perform careerforge_internal.log_admin(case when c.own then 'career.deleted' else 'career.reset' end, coalesce(c.title, p_title, p_id), p_id);
end $$;

-- What current job adverts with these words in the title ask for. An admin builds a career from it.
create function public.career_suggestions(p_titles text[]) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_pattern text;
begin
 perform careerforge_internal.admin_only();
 if cardinality(p_titles) not between 1 and 20 or exists (select 1 from unnest(p_titles) w where char_length(btrim(w)) not between 2 and 60) then raise exception 'Invalid titles' using errcode = '22023'; end if;
 v_pattern := careerforge_internal.whole_words(p_titles, 's?');
 return (with jobs as (
   select distinct on (lower(j.company), lower(j.title)) j.title, j.company, j.skills from public.job_postings j
   where not j.is_fictional and public.careerforge_job_is_current(j) and j.duplicate_of is null and j.title ~* v_pattern order by lower(j.company), lower(j.title)
  ), counted as (select s as name, count(*)::int as jobs from jobs, unnest(jobs.skills) s group by s order by 2 desc, 1 limit 25)
  select jsonb_build_object('jobs', (select count(*) from jobs), 'companies', (select count(distinct lower(company)) from jobs), 'titles', (select coalesce(jsonb_agg(title), '[]') from (select distinct title from jobs order by title limit 8) t),
   'skills', (select coalesce(jsonb_agg(jsonb_build_object('name', name, 'jobs', jobs) order by jobs desc, name), '[]') from counted)));
end $$;

-- How many current listings contain these words, so a word that is too common is seen before it is saved.
create function public.skill_in_jobs(p_words text[]) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_pattern text;
begin
 perform careerforge_internal.admin_only();
 if cardinality(p_words) not between 1 and 16 or exists (select 1 from unnest(p_words) w where char_length(btrim(w)) not between 2 and 60) then raise exception 'Invalid words' using errcode = '22023'; end if;
 v_pattern := careerforge_internal.whole_words(p_words);
 return (with jobs as (select j.title from public.job_postings j where not j.is_fictional and public.careerforge_job_is_current(j) and j.duplicate_of is null and (j.title ~* v_pattern or j.description ~* v_pattern))
  select jsonb_build_object('jobs', (select count(*) from jobs), 'titles', (select coalesce(jsonb_agg(title), '[]') from (select distinct title from jobs order by title limit 5) t)));
end $$;

-- Adds a skill or changes its spellings, and marks it on the imported listings that mention it. The next imports find it by themselves.
create function public.save_skill(p_name text, p_spellings text[]) returns integer language plpgsql security definer set search_path = '' as $$
declare was public.skill_names; v_name text := btrim(p_name); v_spellings text[]; v_pattern text; v_jobs integer;
begin
 perform careerforge_internal.admin_only();
 select coalesce(array_agg(distinct btrim(s)), '{}') into v_spellings from unnest(p_spellings) s where btrim(s) <> '' and lower(btrim(s)) <> lower(v_name);
 if v_name is null or exists (select 1 from unnest(v_spellings) s where char_length(s) not between 2 and 60) then raise exception 'Invalid skill' using errcode = '22023'; end if;
 if exists (select 1 from public.skill_names n where lower(n.name) <> lower(v_name) and (lower(n.name) = any (select lower(s) from unnest(v_spellings) s) or exists (select 1 from unnest(n.spellings) o where lower(o) = lower(v_name) or lower(o) = any (select lower(s) from unnest(v_spellings) s)))) then
  raise exception 'Word belongs to another skill' using errcode = '23505'; end if;
 select * into was from public.skill_names n where lower(n.name) = lower(v_name) for update;
 v_name := coalesce(was.name, v_name);
 insert into public.skill_names (name, spellings) values (v_name, v_spellings) on conflict (name) do update set spellings = excluded.spellings, updated_at = clock_timestamp();
 v_pattern := careerforge_internal.whole_words(v_spellings || v_name);
 update public.job_postings j set skills = j.skills || v_name, updated_at = now()
  where j.source not in ('fictional', 'careerforge') and j.is_active and cardinality(j.skills) < 25 and not exists (select 1 from unnest(j.skills) s where lower(s) = lower(v_name)) and (j.title ~* v_pattern or j.description ~* v_pattern);
 get diagnostics v_jobs = row_count;
 if was.name is null then perform careerforge_internal.log_admin('skill.added', v_name, null, jsonb_build_object('jobs', v_jobs));
 elsif was.spellings is distinct from v_spellings then perform careerforge_internal.log_admin('skill.edited', v_name, null, jsonb_build_object('changes', jsonb_build_object('spellings', jsonb_build_object('from', array_to_string(was.spellings, ', '), 'to', array_to_string(v_spellings, ', '))))); end if;
 return v_jobs;
end $$;

-- p_everywhere: also takes the skill off the imported listings. False for a skill the code knows, which only loses the added spellings.
create function public.delete_skill(p_name text, p_everywhere boolean) returns void language plpgsql security definer set search_path = '' as $$
begin
 perform careerforge_internal.admin_only();
 delete from public.skill_names n where n.name = p_name;
 if not found then raise exception 'Skill not found' using errcode = 'P0002'; end if;
 if p_everywhere then update public.job_postings j set skills = array_remove(j.skills, p_name), updated_at = now() where j.source not in ('fictional', 'careerforge') and j.skills @> array[p_name]; end if;
 perform careerforge_internal.log_admin('skill.deleted', p_name, null);
end $$;

-- Adds a course (own), edits it, or hides one of the built-in list.
create function public.save_course(p_url text, p jsonb, p_title text) returns void language plpgsql security definer set search_path = '' as $$
declare was public.course_settings; now_ public.course_settings; v_changes jsonb;
begin
 perform careerforge_internal.admin_only();
 select * into was from public.course_settings c where c.url = p_url for update;
 now_.url := p_url; now_.own := coalesce(was.own, coalesce((p->>'own')::boolean, false)); now_.hidden := coalesce((p->>'hidden')::boolean, false); now_.updated_at := clock_timestamp();
 if now_.own then now_.title := btrim(p->>'title'); now_.author := btrim(coalesce(p->>'author', '')); now_.topic := btrim(p->>'topic'); end if;
 insert into public.course_settings select now_.* on conflict (url) do update set hidden = excluded.hidden, title = excluded.title, author = excluded.author, topic = excluded.topic, updated_at = excluded.updated_at;
 if was.url is null then perform careerforge_internal.log_admin(case when now_.own then 'course.added' else 'course.hidden' end, coalesce(now_.title, p_title, p_url), null);
 else
  v_changes := careerforge_internal.changes_between(to_jsonb(was), to_jsonb(now_));
  if v_changes is not null then perform careerforge_internal.log_admin(case when was.hidden = now_.hidden then 'course.edited' when now_.hidden then 'course.hidden' else 'course.shown' end, coalesce(now_.title, p_title, p_url), null, jsonb_build_object('changes', v_changes - 'hidden')); end if;
 end if;
end $$;

-- Deletes an added course, or shows a hidden one of the built-in list again.
create function public.delete_course(p_url text, p_title text) returns void language plpgsql security definer set search_path = '' as $$
declare c public.course_settings;
begin
 perform careerforge_internal.admin_only();
 delete from public.course_settings t where t.url = p_url returning * into c;
 if c.url is null then raise exception 'Course not found' using errcode = 'P0002'; end if;
 perform careerforge_internal.log_admin(case when c.own then 'course.deleted' else 'course.shown' end, coalesce(c.title, p_title, p_url), null);
end $$;

revoke all on function public.save_career(text, jsonb, text), public.delete_career(text, text), public.career_suggestions(text[]), public.skill_in_jobs(text[]), public.save_skill(text, text[]), public.delete_skill(text, boolean), public.save_course(text, jsonb, text), public.delete_course(text, text) from public, anon;
grant execute on function public.save_career(text, jsonb, text), public.delete_career(text, text), public.career_suggestions(text[]), public.skill_in_jobs(text[]), public.save_skill(text, text[]), public.delete_skill(text, boolean), public.save_course(text, jsonb, text), public.delete_course(text, text) to authenticated;
notify pgrst, 'reload schema';
