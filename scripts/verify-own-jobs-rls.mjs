import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

// Jobs students add themselves. Called inside the existing rolled-back RLS transaction, with its own synthetic users.
export async function verifyOwnJobsRls(client, asUser, denied) {
  await client.query("reset role");
  const [a, b, admin] = [randomUUID(), randomUUID(), randomUUID()], one = async (sql, params) => (await client.query(sql, params)).rows[0];
  for (const id of [a, b, admin]) await client.query("insert into auth.users (id, email) values ($1, $2)", [id, `${id}@careerforge.invalid`]);
  await client.query("update public.profiles set role = 'admin' where id = $1", [admin]);
  const job = { title: "Backend Developer", company: "Cedar Labs", initials: "CL", color: "mint", location: "Beirut", mode: "Hybrid", type: "Full-time", level: "entry", field: "software", region: "lebanon", skills: ["Python", "Zanzibar Script"], description: `Build services. ${"x".repeat(9000)}`, salary: "", applyUrl: "https://cedar.example/jobs/9", applyEmail: "", expiresAt: null };
  const save = async (p = {}, id = null) => (await one("select public.save_own_job($1, $2) as id", [id, JSON.stringify({ ...job, ...p })])).id;

  await asUser(a);
  const id = await save();
  assert.match(id, /^own-[0-9a-f]{24}$/);
  assert.deepEqual(await one("select status, job_id from public.saved_jobs"), { status: "Saved", job_id: id }, "it goes straight into My jobs");
  assert.equal((await one("select title, source, is_fictional, fetched_at from public.job_postings where id = $1", [id])).source, "own");
  await save({ title: "Backend Engineer", applyUrl: "", applyEmail: "hr@cedar.example" }, id);
  assert.deepEqual(await one("select title, apply_url, apply_email from public.job_postings where id = $1", [id]), { title: "Backend Engineer", apply_url: null, apply_email: "hr@cedar.example" });
  await denied("update public.job_postings set title = 'x' where id = $1", [id]);
  await denied("insert into public.job_postings (id, owner_id, source, is_fictional, title, company, initials, location, work_mode, employment_type, skills, description, color) values ('own-x', $1, 'own', false, 'x', 'x', 'x', 'x', 'Remote', 'Full-time', '{}', 'x', 'mint')", [a]);
  for (const [bad, code] of [[{ applyUrl: "http://cedar.example" }, "23514"], [{ applyUrl: "javascript:alert(1)" }, "23514"], [{ applyEmail: "not an address" }, "23514"], [{ title: "" }, "23514"], [{ mode: "Moon" }, "23514"], [{ description: "x".repeat(12001) }, "23514"]]) await denied("select public.save_own_job(null, $1)", [JSON.stringify({ ...job, ...bad })], code);
  await denied("select public.save_own_job('wk-1', $1)", [JSON.stringify(job)], "22023");
  assert.equal((await one("select public.export_my_data() #> '{data,jobs_you_added}' as jobs")).jobs[0].title, "Backend Engineer");

  // Another student, a visitor and an admin never see it, by any way in.
  const search = "select public.search_jobs(p_terms => array['Backend Engineer'], p_limit => 48) as found";
  for (const other of [b, admin]) {
    await asUser(other);
    assert.equal((await client.query("select id from public.job_postings where id = $1 or owner_id is not null", [id])).rowCount, 0, "not readable");
    await denied("insert into public.saved_jobs (user_id, job_id) values ($1, $2)", [other, id], "23514");
    await denied("select public.save_own_job($1, $2)", [id, JSON.stringify(job)], "P0002");
  }
  await asUser(admin);
  await denied("select public.set_admin_job_hidden($1, true)", [id], "P0002"); await denied("select public.delete_admin_job($1)", [id], "P0002"); await denied("select public.save_admin_job($1, $2)", [id, JSON.stringify(job)], "P0002");
  await client.query("select public.save_skill('Zanzibar Script', array['zanzibarscript'])"); await client.query("select public.delete_skill('Zanzibar Script', true)");
  for (const who of [a, null]) {
    if (who) await asUser(who); else { await client.query("reset role"); await client.query("set local role anon"); }
    assert.ok(!(await one(search)).found.jobs.some(item => item.id === id), "not in the job search, not even the owner's");
  }
  await denied("select public.save_own_job(null, $1)", [JSON.stringify(job)]);

  await client.query("reset role");
  assert.deepEqual((await one("select skills from public.job_postings where id = $1", [id])).skills, job.skills, "a skill an admin deletes stays in a student's own job");
  assert.notEqual((await one("select public.careerforge_job_is_current(j) as open from public.job_postings j where id = $1", [id])).open, true, "never counted as a listing");
  await client.query("select public.finish_job_import()");
  assert.equal((await client.query("select 1 from public.job_postings where id = $1", [id])).rowCount, 1, "the import leaves it alone");

  // Removing it from My jobs removes the job. It can be put back under its id, by its owner only.
  await asUser(a);
  await client.query("delete from public.saved_jobs where job_id = $1", [id]);
  assert.equal((await client.query("select 1 from public.job_postings where id = $1", [id])).rowCount, 0);
  assert.equal(await save({}, id), id); await save({ title: "Second" });
  await client.query("reset role");
  await client.query(`insert into public.job_postings (id, owner_id, source, is_fictional, title, company, initials, location, work_mode, employment_type, skills, description, color)
    select 'own-fill-' || n, $1, 'own', false, 'x', 'x', 'x', 'x', 'Remote', 'Full-time', '{}', 'x', 'mint' from generate_series(1, 198) n`, [a]);
  await asUser(a);
  await denied("select public.save_own_job(null, $1)", [JSON.stringify(job)], "54000");
  await client.query("reset role");
  await client.query("delete from auth.users where id = $1", [a]);
  assert.equal((await client.query("select 1 from public.job_postings where owner_id = $1", [a])).rowCount, 0, "deleting the account deletes them");
  // A catalogue job somebody saved still cannot be deleted under them.
  await asUser(b); await client.query("insert into public.saved_jobs (user_id, job_id) values ($1, '1')", [b]);
  await client.query("reset role"); await denied("delete from public.job_postings where id = '1'", [], "23503");
  console.log("PASS: own jobs are private to their owner (students, admins, search, import), bounded, editable, removed with My jobs and with the account");
}
