import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

// Database checks for the job search, preferences and the import-only login. Runs inside the rolled-back test transaction.
export async function verifyJobSearch(client, asUser, denied) {
  await client.query("reset role");
  const a = randomUUID(), b = randomUUID(), tag = `zq${randomUUID().slice(0, 8)}`;
  await client.query("insert into auth.users (id, email) values ($1, $2), ($3, $4)", [a, `${a}@careerforge.invalid`, b, `${b}@careerforge.invalid`]);
  const vector = first => `[${[first, ...Array(63).fill(0)].map((value, i) => i === 1 && first === 0 ? 1 : value).join(",")}]`;
  const add = (id, extra = {}) => {
    const row = { id: `${tag}-${id}`, title: `Role ${id} ${tag}`, company: "Test Co", initials: "T", location: "Beirut, Lebanon", work_mode: "Remote", employment_type: "Full-time", skills: [], description: "x", color: "mint", is_fictional: false, source: "arbeitnow",
      external_id: `${tag}:${id}`, source_url: "https://www.arbeitnow.com/x", apply_url: "https://www.arbeitnow.com/x", region: "lebanon", fetched_at: new Date(), published_at: new Date(Date.now() - 86_400_000), field: "health", experience_level: "entry", ...extra };
    return client.query(`insert into public.job_postings (${Object.keys(row).join(",")}) values (${Object.keys(row).map((_, i) => `$${i + 1}`).join(",")})`, Object.values(row));
  };
  await add("match", { skills: ["Nursing", "First Aid"], meaning: vector(1) });
  await add("far", { skills: ["Python"], meaning: vector(0), field: "software" });
  await add("senior", { skills: ["Nursing", "First Aid"], meaning: vector(1), experience_level: "lead" });
  await add("expired", { expires_at: new Date(Date.now() - 3_600_000) });
  await add("stale", { fetched_at: new Date(Date.now() - 8 * 86_400_000) });
  await add("board", { source: "greenhouse", source_url: "https://boards.greenhouse.io/x", apply_url: "https://boards.greenhouse.io/x", fingerprint: `${tag}|same` });
  await add("copy", { fingerprint: `${tag}|same`, published_at: new Date(Date.now() - 9 * 86_400_000) });

  const search = async (args = {}) => { const names = Object.keys(args); return (await client.query(`select public.search_jobs(${names.map((name, i) => `${name} => $${i + 1}`).join(", ")}) r`, Object.values(args))).rows[0].r; };
  const ids = page => page.jobs.map(job => job.id.replace(`${tag}-`, ""));
  // Duplicates are marked by the importer's function, run exactly as the importer.
  await client.query("grant careerforge_job_importer to current_user with set true"); // Rolled back with the test.
  await client.query("set local role careerforge_job_importer");
  await client.query("select public.finish_job_import()");
  for (const sql of ["select count(*) from public.profiles", "select count(*) from public.saved_jobs", "select count(*) from auth.users", "select count(*) from careerforge_internal.practice_inbox", "delete from public.job_postings"]) await denied(sql, []);
  assert.equal((await client.query("select count(*)::int n from public.job_postings where source = 'fictional'")).rows[0].n, 0, "the importer cannot see demo jobs");
  assert.equal((await client.query("update public.job_postings set title = 'x' where id = '1'")).rowCount, 0, "or change them");
  await denied("update public.job_postings set source = 'fictional', is_fictional = true, external_id = null, source_url = null, apply_url = null, fetched_at = null where id = $1", [`${tag}-far`]);

  for (const role of ["anon", "user"]) {
    if (role === "user") await asUser(a); else { await client.query("reset role"); await client.query("set local role anon"); }
    assert.deepEqual(ids(await search({ p_terms: [tag] })).sort(), ["board", "far", "match", "senior"], `${role}: expired, stale and duplicate listings are not shown`);
    await denied("select public.finish_job_import()", []);
  }
  await client.query("reset role"); await client.query("set local role anon");
  await denied("select count(*) from public.job_postings", []);
  await denied("select count(*) from public.job_preferences", []);

  await asUser(a);
  const person = { p_terms: [tag], p_skills: ["nursing", "First Aid"], p_meaning: vector(1), p_goal: 1 };
  const ranked = await search(person);
  assert.equal(ids(ranked)[0], "match", "shared skills, meaning and level rank first");
  assert.deepEqual([ranked.jobs[0].matched, ranked.jobs[0].closeness], [["Nursing", "First Aid"], 1]);
  assert.ok(ids(ranked).indexOf("senior") > 0, "a role far above the person's level ranks lower");
  assert.equal(ranked.total, 4);
  assert.deepEqual(ids(await search({ ...person, p_field: "software" })), ["far"]);
  assert.deepEqual(ids(await search({ ...person, p_level: "lead" })), ["senior"]);
  assert.deepEqual(ids(await search({ ...person, p_limit: 1, p_offset: 3 })).length, 1);
  assert.deepEqual(ids(await search({ p_terms: [tag, "greenhouse-does-not-exist"] })), []);
  // A job in Europe needs a visa: only someone who asks for it sees it.
  await client.query("reset role"); await client.query("update public.job_postings set region = 'abroad' where id = $1", [`${tag}-far`]); await asUser(a);
  assert.ok(!ids(await search({ p_terms: [tag] })).includes("far"), "abroad is hidden by default");
  assert.deepEqual(ids(await search({ p_terms: [tag], p_region: "abroad" })), ["far"], "the filter shows it");
  assert.ok(ids(await search({ p_terms: [tag], p_regions: ["abroad"] })).includes("far"), "so does a saved choice");
  await client.query("reset role"); await client.query("update public.job_postings set region = 'lebanon' where id = $1", [`${tag}-far`]); await asUser(a);
  // "typed|same meaning": a typed word may be anywhere, a word that means the same only in the title.
  assert.deepEqual(ids(await search({ p_terms: [tag, "zzz|role far"] })), ["far"]);
  assert.deepEqual(ids(await search({ p_terms: [tag, "zzz|beirut"] })), [], "a place is not a job word");
  assert.equal(ids(await search({ p_terms: [`${tag} lebanon role`] })).length, 4, "typed words need not stand together");
  await client.query("reset role"); await client.query("update public.job_postings set title = title || ' Linux' where id = $1", [`${tag}-far`]); await asUser(a);
  assert.deepEqual([ids(await search({ p_terms: [tag, "linux"] })), ids(await search({ p_terms: [tag, "ux"] }))], [["far"], []], "two letters are a word of their own");
  assert.ok((await search({ p_limit: 5000 })).jobs.length <= 48, "one call never returns the whole catalogue");
  assert.equal((await search({ p_terms: ["%"] })).jobs.every(job => `${job.title}${job.company}${job.location}${job.skills}`.includes("%")), true, "search text is not a pattern");

  // The statement the app's upsert becomes.
  const upsert = `insert into public.job_preferences (user_id, fields, regions, modes, types) values ($1, $2, '{lebanon}', '{}', '{}')
    on conflict (user_id) do update set user_id = excluded.user_id, fields = excluded.fields, regions = excluded.regions, modes = excluded.modes, types = excluded.types`;
  for (const field of ["software", "health"]) await client.query(upsert, [a, [field]]);
  assert.deepEqual((await client.query("select fields from public.job_preferences")).rows, [{ fields: ["health"] }]);
  await denied("update public.job_preferences set user_id = $1", [b]);
  await denied("insert into public.job_preferences (user_id) values ($1)", [b]);
  await client.query("savepoint bad_choice");
  await assert.rejects(client.query("update public.job_preferences set regions = '{mars}' where user_id = $1", [a]), error => error.code === "23514");
  await client.query("rollback to savepoint bad_choice");
  await asUser(b);
  assert.equal((await client.query("select * from public.job_preferences")).rowCount, 0, "preferences are private");
  await client.query("reset role");
  console.log("PASS: job search ranks, filters and hides expired/stale/duplicate listings; guests see listings only; preferences are private; the import login can only import jobs");
}
