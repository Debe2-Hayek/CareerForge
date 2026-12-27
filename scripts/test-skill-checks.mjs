// Database rules for skill checks (untimed since migration 202611260002), checked inside one
// transaction that is always rolled back. Run on DEVELOPMENT only: npm run test:skill-checks
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import nextEnv from "@next/env";
import { Client } from "pg";

nextEnv.loadEnvConfig(process.cwd());
const url = (process.env.DIRECT_URL || process.env.DATABASE_URL || "").trim();
const db = new Client({ connectionString: url, connectionTimeoutMillis: 15000, statement_timeout: 15000 });
const [a, b] = [randomUUID(), randomUUID()];

async function asUser(id) {
  await db.query("reset role");
  await db.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: id, role: "authenticated" })]);
  await db.query("set local role authenticated");
}
async function asOwner() { await db.query("reset role"); }
async function rejected(sql, params = []) {
  await db.query("savepoint rejected");
  try { await assert.rejects(db.query(sql, params)); }
  finally { await db.query("rollback to savepoint rejected"); }
}
const rpc = async (sql, params = []) => (await db.query(`select ${sql} as data`, params)).rows[0].data;
/** Moves this person's history back in time, so the one-minute and 24-hour rules can be tested now. */
async function age(id, interval) {
  await asOwner();
  await db.query(`update public.skill_check_attempts set taken_at = taken_at - interval '${interval}' where user_id = $1`, [id]);
  await db.query(`update public.skill_check_sessions set started_at = started_at - interval '${interval}', deadline_at = deadline_at - interval '${interval}' where user_id = $1`, [id]);
}
/** The answers a person gives in the shown order: right ones from the bank, or wrong ones. */
function answersFor(session, bank, correct) {
  return Object.fromEntries(session.questions.map(question => {
    const source = bank.find(item => item.id === question.id);
    const right = question.options.indexOf(source.options[source.answer]);
    return [question.id, correct ? right : (right + 1) % 3];
  }));
}

try {
  if (url.includes("gmrribyxcpcmqlqhdwea")) throw new Error("Never run this against production.");
  await db.connect();
  await db.query("begin");
  for (const id of [a, b]) await db.query("insert into auth.users(id,email) values($1,$2)", [id, `${id}@careerforge.invalid`]);
  await db.query("update public.profiles set self_reported_skills = array['SQL'] where id = $1", [a]);
  const banks = Object.fromEntries((await db.query("select distinct on (lower(skill)) skill, questions from careerforge_internal.skill_check_banks order by lower(skill), version desc")).rows.map(row => [row.skill, row.questions]));

  await asUser(a);
  assert.equal(JSON.stringify(await rpc("public.skill_check_catalog()")).includes('"answer"'), false, "the catalog never contains answers");
  assert.equal(JSON.stringify(await rpc("public.skill_check_catalog()")).includes("prompt"), false, "nor the questions");
  await rejected("select * from careerforge_internal.skill_check_banks");
  await rejected("insert into public.skill_check_attempts(user_id,skill,version,score,passed) values($1,'React',1,5,true)", [a]);
  await rejected("select public.start_skill_check('React',1,'standard')");
  await rejected("select public.submit_timed_skill_check($1,'{}'::jsonb)", [randomUUID()]);
  assert.equal((await rpc("public.start_untimed_skill_check('React', false)")).skillNotSelected, true, "a skill missing from the profile needs consent");

  const first = (await rpc("public.start_untimed_skill_check('react', true)")).session;
  assert.equal(first.timingMode, "untimed");
  assert.equal(Date.parse(first.deadlineAt) - Date.parse(first.startedAt), 86400000, "an open attempt lapses after 24 hours");
  assert.equal(first.questions.length, 5);
  assert.equal(JSON.stringify(first).includes('"answer"'), false, "no answers in the attempt");
  await asOwner();
  assert.ok((await db.query("select 'React' = any(self_reported_skills) v from public.profiles where id = $1", [a])).rows[0].v, "consent adds the skill to the profile");
  const order = (await db.query("select question_order, option_orders from public.skill_check_sessions where id = $1", [first.id])).rows[0];
  assert.equal(new Set(order.question_order).size, 5, "five different questions");
  assert.ok(order.option_orders.every(item => [...item].sort().join() === "0,1,2"), "every option appears once");
  await asUser(a);
  assert.equal((await rpc("public.start_untimed_skill_check('React', false)")).session.id, first.id, "starting again resumes the open attempt");
  assert.equal((await rpc("public.start_untimed_skill_check('SQL', false)")).conflict, true, "one open attempt at a time");
  await asUser(b);
  assert.equal((await rpc("public.submit_untimed_skill_check($1, $2::jsonb)", [first.id, JSON.stringify(answersFor(first, banks.React, true))])).notFound, true, "another person cannot submit");

  await age(a, "2 minutes");
  await asUser(a);
  await rejected("select public.submit_untimed_skill_check($1, $2::jsonb)", [first.id, JSON.stringify({ r1: 9 })]);
  const passed = await rpc("public.submit_untimed_skill_check($1, $2::jsonb)", [first.id, JSON.stringify(answersFor(first, banks.React, true))]);
  assert.equal(passed.score, 5, "right answers in the shown order are mapped back and graded");
  assert.equal(passed.passed, true);
  assert.equal(passed.retryAt, null);
  assert.equal((await rpc("public.submit_untimed_skill_check($1, $2::jsonb)", [first.id, JSON.stringify(answersFor(first, banks.React, false))])).score, 5, "a repeated submit returns the recorded result");
  assert.equal((await rpc("public.start_untimed_skill_check('SQL', false)")).rateLimited, true, "one minute between attempts");

  await age(a, "2 minutes");
  await asUser(a);
  const second = (await rpc("public.start_untimed_skill_check('SQL', false)")).session;
  await age(a, "2 minutes");
  await asUser(a);
  const failed = await rpc("public.submit_untimed_skill_check($1, $2::jsonb)", [second.id, JSON.stringify(answersFor(second, banks.SQL, false))]);
  assert.equal(failed.passed, false);
  assert.equal(Date.parse(failed.retryAt) - Date.parse(failed.takenAt), 86400000, "a failed attempt names its retry time");
  await age(a, "2 minutes");
  await asUser(a);
  assert.equal((await rpc("public.start_untimed_skill_check('SQL', false)")).cooldown, true, "a failed skill waits 24 hours");
  assert.ok((await rpc("public.start_untimed_skill_check('React', false)")).session, "other skills are not blocked");
  await asOwner();
  await db.query("update public.skill_check_sessions set state = 'cancelled', finished_at = now() where user_id = $1 and state = 'active'", [a]);
  await age(a, "25 hours");
  await asUser(a);
  assert.ok((await rpc("public.start_untimed_skill_check('SQL', false)")).session, "after 24 hours it can be taken again");
  assert.equal((await rpc("public.cancel_skill_check($1)", [second.id])).cancelled, true);

  // A pool of 20: one question per topic, none twice until all were seen, and ending early shows nothing new.
  await asOwner();
  const pool = Array.from({ length: 20 }, (_, i) => ({ id: `p${i}`, topic: `t${i % 5}`, prompt: `Pool question number ${i}`, options: ["right", "wrong", "other"], answer: 0 }));
  await db.query("insert into careerforge_internal.skill_check_banks (skill, version, questions, source) values ('Pooltest', 1, $1, 'original')", [JSON.stringify(pool)]);
  await db.query("update public.profiles set self_reported_skills = array['Pooltest'] where id = $1", [b]);
  const start = async () => { await age(b, "2 minutes"); await asUser(b); return (await rpc("public.start_untimed_skill_check('Pooltest', false)")).session; };
  const ids = session => session.questions.map(question => question.id).sort().join();
  const ended = await start();
  assert.equal(JSON.stringify(ended).includes("topic"), false, "the topic is not shown");
  await rpc("public.cancel_skill_check($1)", [ended.id]);
  const seen = new Set();
  for (let round = 0; round < 4; round++) {
    const session = await start();
    if (!round) assert.equal(ids(session), ids(ended), "ending an attempt early gives the same questions again");
    assert.equal(new Set(session.questions.map(question => pool.find(item => item.id === question.id).topic)).size, 5, "one question from each topic");
    session.questions.forEach(question => seen.add(question.id));
    await age(b, "2 minutes"); await asUser(b);
    if (!round) {
      const other = pool.find(item => !session.questions.some(question => question.id === item.id)).id;
      const { [session.questions[0].id]: _left, ...rest } = answersFor(session, pool, true);
      await rejected("select public.submit_untimed_skill_check($1, $2::jsonb)", [session.id, JSON.stringify({ ...rest, [other]: 0 })]);
    }
    assert.equal((await rpc("public.submit_untimed_skill_check($1, $2::jsonb)", [session.id, JSON.stringify(answersFor(session, pool, true))])).score, 5);
  }
  assert.equal(seen.size, 20, "four attempts show all twenty questions, none twice");
  // Publishing a draft adds to a pool instead of replacing it.
  await asOwner();
  await db.query("update public.profiles set role = 'admin' where id = $1", [b]);
  const extra = Array.from({ length: 5 }, (_, i) => ({ prompt: `Added question number ${i}`, options: ["one", "two", "three"], answer: 1, explanation: "Because." }));
  await asUser(b);
  const draft = await rpc("public.save_skill_check_draft(null, 'Pooltest', '', $1::jsonb, null)", [JSON.stringify(extra)]);
  const next = await rpc("public.publish_skill_check_draft($1)", [typeof draft === "string" ? draft : draft.id]);
  await asOwner();
  const grown = (await db.query("select questions from careerforge_internal.skill_check_banks where skill = 'Pooltest' and version = $1", [next.version])).rows[0].questions;
  assert.equal(grown.length, 25);
  assert.equal(new Set(grown.map(item => item.id)).size, 25, "every question keeps its own id");
  await asUser(b);
  await rejected("select careerforge_internal.pick_skill_questions($1, null)", [b]);

  await asOwner();
  await db.query("select set_config('request.jwt.claims', '', true)");
  await db.query("set local role anon");
  await rejected("select public.start_untimed_skill_check('SQL', false)");
  await rejected("select public.submit_untimed_skill_check($1, '{}'::jsonb)", [first.id]);
  console.log("PASS: untimed attempts with a 24-hour lifetime, consent to add the skill, question pools (one per topic, unseen first, same questions after ending early, drafts added), per-attempt question and option shuffling mapped back for grading, resume, one open attempt, owner-only submit, idempotent results, one-minute pacing, 24-hour wait after a fail (per skill), retired timed functions, anonymous denial");
} catch (error) {
  console.error("Skill-check DB verification failed:", error.code ?? "", error.message);
  process.exitCode = 1;
} finally {
  await db.query("rollback").catch(() => {});
  await db.end().catch(() => {});
  console.log("Temporary DB verification transaction rolled back.");
}
