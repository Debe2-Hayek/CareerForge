import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import nextEnv from "@next/env";
import { Client } from "pg";
import { resolveAdminDatabaseUrl } from "./database-url.mjs";
import { verifyTrackerRls } from "./verify-tracker-rls.mjs";
import { verifyApplicationSending } from "./verify-application-sending.mjs";
import { verifyAcademicPlanner } from "./verify-academic-planner.mjs";
import { verifyApplicationInsights } from "./verify-application-insights.mjs";
import { verifyJobSearch } from "./verify-job-search.mjs";
import { verifyLiveJobsRls } from "./verify-live-jobs-rls.mjs";
import { verifyOwnJobsRls } from "./verify-own-jobs-rls.mjs";

nextEnv.loadEnvConfig(process.cwd());
const client = new Client({ connectionString: resolveAdminDatabaseUrl(), connectionTimeoutMillis: 15000, statement_timeout: 15000 });
const a = randomUUID(), b = randomUUID();
async function denied(sql, params = [], code = "42501") {
  await client.query("savepoint blocked_operation");
  try {
    await assert.rejects(client.query(sql, params), error => error.code === code);
  } finally { await client.query("rollback to savepoint blocked_operation"); }
}
async function asUser(id) {
  await client.query("reset role");
  await client.query("select set_config('request.jwt.claim.sub', $1, true), set_config('request.jwt.claims', $2, true)", [id, JSON.stringify({ sub: id, role: "authenticated" })]);
  await client.query("set local role authenticated");
}
try {
  await client.connect();
  await client.query("begin");
  await client.query("insert into auth.users (id, email) values ($1, $2), ($3, $4)", [a, `${a}@careerforge.invalid`, b, `${b}@careerforge.invalid`]);
  const enabled = await client.query("select relrowsecurity from pg_class where oid='public.profiles'::regclass");
  assert.equal(enabled.rows[0].relrowsecurity, true);
  await asUser(a);
  assert.equal((await client.query("select id from public.profiles")).rows.length, 1);
  assert.equal((await client.query("select id from public.profiles where id=$1", [b])).rowCount, 0);
  assert.equal((await client.query("update public.profiles set full_name='Blocked' where id=$1", [b])).rowCount, 0);
  assert.equal((await client.query("delete from public.profiles where id=$1", [b])).rowCount, 0);
  await denied("insert into public.profiles (id, full_name) values ($1, 'Blocked')", [b]);
  await denied("update public.profiles set role='admin' where id=$1", [a]);
  await denied("update public.profiles set id=$1 where id=$2", [b, a]);
  assert.equal((await client.query("update public.profiles set full_name='Owner A' where id=$1", [a])).rowCount, 1);
  assert.equal((await client.query("delete from public.profiles where id=$1", [a])).rowCount, 1);
  assert.equal((await client.query("insert into public.profiles (id, full_name) values ($1, 'Owner A') returning id", [a])).rowCount, 1);
  await asUser(b);
  assert.equal((await client.query("select id from public.profiles")).rows.length, 1);
  assert.equal((await client.query("select id from public.profiles where id=$1", [a])).rowCount, 0);
  assert.equal((await client.query("update public.profiles set full_name='Blocked' where id=$1", [a])).rowCount, 0);
  assert.equal((await client.query("delete from public.profiles where id=$1", [a])).rowCount, 0);
  await denied("insert into public.profiles (id) values ($1)", [a]);
  await client.query("reset role");
  await client.query("set local role anon");
  await denied("select id from public.profiles");
  console.log("PASS: profile trigger, owner CRUD, two-way isolation, role/id protection, anonymous denial");
  await client.query("reset role");
  await asUser(a);
  await client.query("select public.save_project_adaptation('frontend', 'recipe-finder', '{\"steps\":[]}'::jsonb)");
  await client.query("select public.save_project_adaptation('frontend', 'recipe-finder', '{\"steps\":[1]}'::jsonb)");
  assert.deepEqual((await client.query("select plan from public.project_adaptations")).rows, [{ plan: { steps: [1] } }], "one version per project");
  await denied("insert into public.project_adaptations (user_id, roadmap_id, project_id, plan) values ($1, 'x', 'x', '{}')", [a]);
  await denied("select public.save_project_adaptation('Bad id', 'x', '{}'::jsonb)", [], "23514");
  await denied("select public.save_project_adaptation('x', 'x', jsonb_build_object('a', repeat('x', 17000)))", [], "23514");
  await asUser(b);
  assert.equal((await client.query("select 1 from public.project_adaptations")).rowCount, 0);
  await client.query("select public.save_project_adaptation('frontend', 'recipe-finder', null)");
  await asUser(a);
  assert.equal((await client.query("select 1 from public.project_adaptations")).rowCount, 1, "another user cannot remove it");
  await client.query("select public.save_project_adaptation('frontend', 'recipe-finder', null)");
  assert.equal((await client.query("select 1 from public.project_adaptations")).rowCount, 0);
  assert.equal((await client.query("select public.reserve_ai_run('project_adapt', repeat('a', 64), 'project-adapt.v1') r")).rows[0].r.remaining, 4);
  assert.equal((await client.query("select public.reserve_ai_run('assistant_chat', repeat('a', 64), 'assistant.v2') r")).rows[0].r.remaining, 19, "earlier limits are kept");
  await client.query("reset role");
  await client.query("set local role anon");
  await denied("select public.save_project_adaptation('x', 'x', '{}'::jsonb)");
  await denied("select 1 from public.project_adaptations");
  console.log("PASS: adapted projects are owner-only, one per project, bounded; AI limits kept");
  await client.query("reset role");
  await asUser(a);
  await client.query("select public.save_application_package('job-1', 'review', '{\"n\":1}'::jsonb)");
  await client.query("select public.save_application_package('job-1', 'approved', '{\"n\":2}'::jsonb)");
  assert.deepEqual((await client.query("select status, state from public.application_packages")).rows, [{ status: "approved", state: { n: 2 } }], "one package per job");
  await denied("insert into public.application_packages (user_id, job_id, status, state) values ($1, 'x', 'review', '{}')", [a]);
  await denied("update public.application_packages set status = 'review'");
  await denied("select public.save_application_package('job-1', 'sent', '{}'::jsonb)", [], "23514");
  await denied("select public.save_application_package('bad id', 'review', '{}'::jsonb)", [], "23514");
  await denied("select public.save_application_package('x', 'review', jsonb_build_object('a', repeat('x', 81000)))", [], "23514");
  await asUser(b);
  assert.equal((await client.query("select 1 from public.application_packages")).rowCount, 0);
  await client.query("select public.save_application_package('job-1', null, null)");
  await asUser(a);
  assert.equal((await client.query("select 1 from public.application_packages")).rowCount, 1, "another user cannot remove it");
  await client.query("select public.save_application_package('job-1', null, null)");
  assert.equal((await client.query("select 1 from public.application_packages")).rowCount, 0);
  assert.equal((await client.query("select public.reserve_ai_run('application_agent', repeat('b', 64), 'agent-writer.v1') r")).rows[0].r.remaining, 59);
  assert.equal((await client.query("select public.reserve_ai_run('project_adapt', repeat('b', 64), 'project-adapt.v1') r")).rows[0].r.remaining, 3, "earlier limits are kept");
  await client.query("reset role");
  await client.query("set local role anon");
  await denied("select public.save_application_package('x', 'review', '{}'::jsonb)");
  await denied("select 1 from public.application_packages");
  console.log("PASS: application packages are owner-only, one per job, bounded; AI limits kept");
  await client.query("reset role");
  await verifyApplicationSending(client, { a, b, asUser, denied });
  await client.query("reset role");
  await verifyApplicationInsights(client, { a, b, asUser, denied });
  await client.query("reset role");
  await verifyAcademicPlanner(client, { a, b, asUser, denied });
  await client.query("reset role");
  await verifyTrackerRls(client, asUser, denied, a, b);
  await verifyLiveJobsRls(client, asUser, denied);
  await verifyOwnJobsRls(client, asUser, denied);
  await verifyJobSearch(client, asUser, denied);
} catch (error) {
  console.error("RLS verification failed:", error.code ?? error.name);
  process.exitCode = 1;
} finally {
  await client.query("rollback").catch(() => {});
  await client.end().catch(() => {});
  console.log("Test transaction rolled back; no test users or profiles retained.");
}
