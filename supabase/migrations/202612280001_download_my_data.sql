-- "Download my data": everything CareerForge keeps about the signed-in person, as one document.
-- It runs with owner rights because a few records are closed to the browser, so it filters every table by auth.uid() itself.
-- Left out on purpose: names of staff, file fingerprints, internal revision ids, and questions of a check or interview not taken yet.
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
