import assert from "node:assert/strict";

/** Application sending on a real database, inside the caller's transaction: every rule, no duplicates, owner-only. */
export async function verifyApplicationSending(client, { a, b, asUser, denied }) {
  const one = async (sql, values) => (await client.query(sql, values)).rows[0];
  const begin = async (job, answers = "[]") => (await one("select public.begin_application_submission($1, $2::jsonb) r", [job, answers])).r;
  const deliver = id => one("select public.deliver_to_practice_employer($1) r", [id]);
  const finish = async (id, error = null) => (await one("select public.finish_application_submission($1, $2) r", [id, error])).r;
  const rules = (consent, limit = 5, excluded = []) => client.query("select public.save_application_settings($1, $2, 35, $3)", [consent, limit, excluded]);
  const asAdmin = async (sql, values) => { await client.query("reset role"); const result = await client.query(sql, values); await asUser(a); return result; };
  const prepare = (job, status = "approved") => client.query("select public.save_application_package($1, $2, $3::jsonb)", [job, status, JSON.stringify({ result: { headline: "H", summary: "S", highlights: [], skills: [], letter: "L", edited: false } })]);
  const blocked = async (job, reason) => assert.deepEqual(await begin(job), { status: "blocked", reason });
  const status = async job => (await one("select status from public.saved_jobs where job_id = $1", [job]))?.status;

  await client.query("delete from public.saved_jobs where user_id = $1", [a]);
  await client.query("insert into public.job_postings (id, title, company, initials, location, work_mode, employment_type, skills, description, color, is_fictional, source, region, external_id, source_url, apply_url, fetched_at, published_at, expires_at) values ('real-job', 'Real', 'Real Co', 'R', 'Beirut', 'Remote', 'Full-time', array['SQL'], 'x', 'mint', false, 'himalayas', 'lebanon', 'ext-send-test', 'https://example.com/a', 'https://example.com/a', now(), now(), now() + interval '9 days')");
  const [first, second, third] = (await client.query("select id from public.job_postings where is_fictional and is_active order by id limit 3")).rows.map(row => row.id);
  const company = (await one("select company from public.job_postings where id = $1", [first])).company;
  await asUser(a);
  const baseline = (await one("select count(*)::int n from public.application_events")).n;

  // Each rule stops it, and is read at that moment.
  await blocked("no-such-job", "closed");
  await prepare("real-job"); await rules(true);
  await blocked("real-job", "not_practice");
  await prepare(first, "review");
  await blocked(first, "not_approved");
  await prepare(first); await rules(false);
  await blocked(first, "consent");
  await rules(true, 5, [` ${company.toUpperCase()} `]);
  await blocked(first, "excluded");
  await rules(true);

  // A failed try records the failure, keeps one submission and one key, and can be repeated.
  let sent = await begin(first);
  assert.equal(sent.status, "ready");
  await blocked(first, "in_progress");
  assert.equal(await finish(sent.id, "Employer system unavailable"), "failed");
  assert.equal(await status(first), undefined, "a failure does not mark the job as applied");
  const again = await begin(first, '[{"label":"Start","value":"Now"}]');
  assert.equal(again.id, sent.id);
  const reference = (await deliver(again.id)).r;
  assert.equal((await deliver(again.id)).r, reference, "the same key gives the same application");
  // The reply was lost: the caller reports an error, but the inbox has it.
  assert.equal(await finish(again.id, "Timed out"), "sent");
  assert.equal(await status(first), "Applied");
  assert.deepEqual(await begin(first), { status: "sent" }, "sending again changes nothing");
  assert.equal((await asAdmin("select 1 from careerforge_internal.practice_inbox where user_id = $1", [a])).rowCount, 1);
  const row = await one("select status, reference, attempts, payload from public.application_submissions");
  assert.deepEqual([row.status, row.reference, row.attempts, /^Dear .+ hiring team,\n\nL\n\nKind regards,/.test(row.payload.letter), row.payload.answers[0].value, row.payload.cv.letter], ["sent", reference, 2, true, "Now", undefined]);
  await denied("select public.save_application_package($1, null, null)", [first], "55000");

  // The daily limit counts a withdrawn application, and opens again the next day.
  await rules(true, 1); await prepare(second);
  await blocked(second, "daily_limit");
  assert.equal((await one("select public.withdraw_application($1) r", [first])).r, true);
  assert.equal(await status(first), "Saved");
  assert.equal((await one("select public.withdraw_application($1) r", [first])).r, false);
  await blocked(second, "daily_limit");
  await asAdmin("update public.application_submissions set started_at = started_at - interval '25 hours' where user_id = $1", [a]);

  // A crash after delivery: the next try finds it instead of sending twice.
  sent = await begin(second);
  await deliver(sent.id);
  assert.deepEqual(await begin(second), { status: "sent" });
  // A job already applied to by hand is not sent.
  await rules(true, 20); await prepare(third);
  await client.query("insert into public.saved_jobs (user_id, job_id) values ($1, $2)", [a, third]);
  await client.query("update public.saved_jobs set status = 'Interview' where job_id = $1", [third]);
  await blocked(third, "applied");

  await asAdmin("delete from public.job_postings where id = 'real-job'");
  const kinds = (await client.query("select kind, detail from public.application_events order by id offset $1", [baseline])).rows;
  for (const kind of ["consent_given", "consent_withdrawn", "rules_changed", "send_started", "send_failed", "sent", "withdrawn", "status"]) assert.ok(kinds.some(event => event.kind === kind), `history has ${kind}`);
  assert.ok(kinds.some(event => event.kind === "status" && event.detail.from === "Saved" && event.detail.to === "Interview"));

  // Nobody writes these tables directly, and nobody sees or touches another student's.
  for (const table of ["application_settings", "application_submissions", "application_events"]) { await denied(`delete from public.${table}`); await denied(`insert into public.${table} (user_id) values ('${a}')`); }
  await denied("select 1 from careerforge_internal.practice_inbox");
  await denied("select public.save_application_settings(true, 21, 35, '{}')", [], "23514");
  await asUser(b);
  for (const table of ["application_settings", "application_submissions", "application_events"]) assert.equal((await client.query(`select 1 from public.${table} where user_id = $1`, [a])).rowCount, 0);
  await denied("select public.finish_application_submission($1, null)", [sent.id], "22023");
  await denied("select public.deliver_to_practice_employer($1)", [sent.id], "22023");
  assert.equal((await one("select public.withdraw_application($1) r", [second])).r, false);
  await client.query("reset role");
  await client.query("delete from public.saved_jobs where user_id = $1", [a]);
  await client.query("set local role anon");
  for (const call of ["save_application_settings(true, 5, 35, '{}')", "begin_application_submission('1', '[]')", "withdraw_application('1')"]) await denied(`select public.${call}`);
  console.log("PASS: application sending: every rule, one application per key, lost replies, daily limit, withdrawal, history, owner-only");
}
