// Applies the CV-versions migration (if not yet applied) inside a transaction that is ALWAYS rolled back, then checks when a
// version is kept, that restore can be undone, what is removed and never removed, and that nobody else can reach a version.
//   node scripts/validate-cv-versions-migration.mjs        (development database)
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import nextEnv from "@next/env";
import { Client } from "pg";
import { resolveAdminDatabaseUrl } from "./database-url.mjs";

nextEnv.loadEnvConfig(process.cwd());
if (resolveAdminDatabaseUrl().includes("gmrribyxcpcmqlqhdwea")) throw new Error("Never run this against production.");
const client = new Client({ connectionString: resolveAdminDatabaseUrl(), connectionTimeoutMillis: 15000, statement_timeout: 30000 });
const a = randomUUID(), b = randomUUID();
const photo = "data:image/png;base64,iVBORw0KGgo=";
const draft = (data, rest = {}) => JSON.stringify({ notes: "", data: { name: "Rana", email: "rana@example.invalid", ...data }, theme: "indigo", custom: null, mode: "dark", photo: null, cvPhoto: true, cvStyle: "bullet", ...rest });
const call = async (sql, params = []) => (await client.query(sql, params)).rows[0].result;
async function as(id) {
  await client.query("reset role");
  if (!id) return;
  await client.query("select set_config('request.jwt.claim.sub', $1, true), set_config('request.jwt.claims', $2, true)", [id, JSON.stringify({ sub: id, role: "authenticated" })]);
  await client.query("set local role authenticated");
}
async function rejects(sql, params, code) {
  await client.query("savepoint attempt");
  try { await assert.rejects(client.query(sql, params), error => error.code === code, `expected ${code}: ${sql}`); } finally { await client.query("rollback to savepoint attempt"); }
}
let revision = null;
const save = async (data, rest) => { const saved = await call("select public.save_portfolio_site($1::jsonb, $2) as result", [draft(data, rest), revision]); assert.ok(saved.revision, JSON.stringify(saved)); revision = saved.revision; };
const list = () => call("select public.list_cv_versions() as result");
const summaries = async () => (await list()).versions.map(item => item.state.data.summary);
const pause = async (minutes, id = a) => { await as(); await client.query("update public.portfolio_sites set updated_at = updated_at - make_interval(mins => $2) where user_id = $1", [id, minutes]); await as(a); };

try {
  await client.connect();
  await client.query("begin");
  if (!(await client.query("select to_regclass('public.cv_versions') is not null as present")).rows[0].present)
    await client.query((await readFile(new URL("../supabase/migrations/202612300001_cv_versions.sql", import.meta.url), "utf8")).replace(/\r\n/g, "\n"));
  await client.query("insert into auth.users (id, email) values ($1, $2), ($3, $4)", [a, `${a}@careerforge.invalid`, b, `${b}@careerforge.invalid`]);

  await as(a);
  assert.deepEqual(await list(), { current: null, versions: [] });
  assert.equal(await call("select public.name_cv_version(null, 'Mine') as result"), false, "no CV, nothing to keep");
  await save({ summary: "one" });
  await save({ summary: "two" });
  assert.deepEqual(await summaries(), [], "small edits close together are one session");
  await pause(11);
  await save({ summary: "three" });
  assert.deepEqual(await summaries(), ["two"], "after a pause the finished CV is kept");
  await save({ summary: "four", role: "Developer", skills: ["React"], experience: [{ company: "Acme" }] }, { photo });
  assert.deepEqual(await summaries(), ["three", "two"], "a rewrite keeps the CV before it at once");
  await pause(11);
  await save({ summary: "four", role: "Developer", skills: ["React"], experience: [{ company: "Acme" }] }, { photo });
  assert.equal((await list()).versions.length, 2, "saving without a change keeps nothing");

  await as();
  await client.query("update public.cv_versions set created_at = created_at - interval '31 minutes' where user_id = $1", [a]);
  await as(a);
  await save({ summary: "five" }, { photo });
  assert.deepEqual(await summaries(), ["four", "three", "two"], "half an hour of steady editing keeps one too");

  assert.equal(await call("select public.name_cv_version(null, '  Internships ') as result"), true);
  let all = (await list()).versions;
  assert.equal(all[0].name, "Internships");
  assert.equal(all[0].photoHash, all[1].photoHash, "the same photo is recognised");
  assert.equal("photo" in all[0].state, false);
  await as(); assert.equal(Number(await call("select count(*) as result from public.cv_photos where user_id = $1", [a])), 1, "and stored once"); await as(a);
  assert.equal((await call("select public.get_cv_version($1) as result", [all[0].id])).photo, photo, "opening a version gives its photo back");

  const job = await call("select id as result from public.job_postings order by id limit 1");
  await client.query("insert into public.saved_jobs (user_id, job_id) values ($1, $2)", [a, job]);
  await client.query("update public.saved_jobs set status = 'Applied' where user_id = $1", [a]);
  await client.query("update public.saved_jobs set status = 'Interview' where user_id = $1", [a]);
  await client.query("update public.saved_jobs set status = 'Applied' where user_id = $1", [a]);
  all = (await list()).versions;
  assert.equal(all.length, 4, "the CV was already kept, so it is not kept twice");
  assert.deepEqual(all[0].applications.map(item => item.jobId), [job], "the job is written on it, once");

  const target = all.find(item => item.state.data.summary === "two");
  const restore = (id, rev) => call("select public.restore_cv_version($1, $2) as result", [id, rev]);
  assert.deepEqual(await restore(target.id, randomUUID()), { conflict: true });
  assert.deepEqual(await restore(randomUUID(), revision), { missing: true });
  await save({ summary: "six" });
  assert.deepEqual(await restore(target.id, revision), { restored: true });
  let now = await list();
  assert.equal(now.current.state.data.summary, "two");
  assert.equal(now.versions[0].state.data.summary, "six", "the CV before the restore is kept, so it can be undone");
  assert.deepEqual(await restore(now.versions[0].id, now.current.revision), { restored: true });
  now = await list();
  assert.equal(now.current.state.data.summary, "six");
  revision = now.current.revision;

  await as(b);
  assert.equal(await call("select public.get_cv_version($1) as result", [target.id]), null, "another student gets nothing");
  assert.equal(await call("select public.name_cv_version($1, 'x') as result", [target.id]), false);
  assert.equal(await call("select public.delete_cv_version($1) as result", [target.id]), false);
  await rejects("select * from public.cv_versions", [], "42501");
  await rejects("select * from public.cv_photos", [], "42501");
  await rejects("select careerforge_internal.keep_cv_version($1)", [a], "42501");
  await client.query("reset role"); await client.query("set local role anon");
  await rejects("select public.list_cv_versions()", [], "42501");

  await as(a);
  for (let i = 0; i < 55; i++) { await pause(11); await save({ summary: `many ${i}` }); }
  all = (await list()).versions;
  assert.equal(all.filter(item => !item.name && !item.applications.length).length, 50, "the newest 50 plain versions stay");
  const named = all.find(item => item.name === "Internships");
  assert.equal(named?.applications.length, 1, "a named version, used for an application, is never pushed out");
  assert.equal(all.some(item => item.state.data.summary === "three"), false);

  const mine = await call("select public.export_my_data() as result");
  assert.equal(mine.data.cv_versions.length, 51);
  assert.equal(mine.data.cv_photos.length, 1);
  assert.equal(mine.data.cv_versions.find(item => item.name === "Internships").photo_number, 1);
  assert.equal(await call("select public.delete_cv_version($1) as result", [named.id]), true);
  await as(); assert.equal(Number(await call("select count(*) as result from public.cv_photos where user_id = $1", [a])), 0, "a photo nobody uses is removed"); await as(a);
  await save({ summary: "with photo" }, { photo });
  await call("select public.name_cv_version(null, 'Photo') as result");
  await as();
  await client.query("delete from auth.users where id = $1", [a]);
  assert.equal(Number(await call("select (select count(*) from public.cv_versions where user_id = $1) + (select count(*) from public.cv_photos where user_id = $1) as result", [a])), 0, "deleting the account removes everything");
  console.log("PASS: CV versions: when they are kept, photos once, applications, restore and undo, privacy, 50 newest plus named, download and deletion. Rolled back.");
} catch (error) {
  console.error("FAILED:", error.message, error.code ?? "", error.where ?? "", String(error.stack).split("\n").find(line => line.includes("validate-cv")) ?? "");
  process.exitCode = 1;
} finally { await client.query("rollback").catch(() => {}); await client.end().catch(() => {}); }
