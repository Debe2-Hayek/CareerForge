import assert from "node:assert/strict";

/** Correcting days and leaving an application out, on a real database inside the caller's transaction. */
export async function verifyApplicationInsights(client, { a, b, asUser, denied }) {
  const rows = async () => (await client.query("select id, detail, happened_on::text as day, created_at from public.application_events where kind = 'status' and job_id = $1 order by id", [job])).rows;
  const set = (id, dates) => client.query("select public.set_application_dates($1, $2::jsonb)", [id, JSON.stringify(dates)]);
  const refused = dates => denied("select public.set_application_dates($1, $2::jsonb)", [job, JSON.stringify(dates)], "22023");
  const leaveOut = async () => (await client.query("select public.leave_out_application($1) r", [job])).rows[0].r;
  await client.query("delete from public.saved_jobs where user_id = $1", [a]);
  await client.query("delete from public.application_events where user_id = $1", [a]);
  const job = (await client.query("select id from public.job_postings where is_fictional and is_active order by id limit 1")).rows[0].id;
  const day = async offset => (await client.query("select (current_date - $1::int)::text d", [offset])).rows[0].d;

  await asUser(a);
  await client.query("insert into public.saved_jobs (user_id, job_id) values ($1, $2)", [a, job]);
  for (const status of ["Applied", "Interview"]) await client.query("update public.saved_jobs set status = $2 where job_id = $1", [job, status]);
  const [saved, applied, interview] = await rows();
  assert.equal(applied.detail.practice, true); assert.ok(applied.detail.mode, "history keeps how the job is done");
  await set(job, [{ id: applied.id, on: await day(20) }, { id: interview.id, on: await day(8) }]);
  assert.deepEqual((await rows()).map(row => row.day), [null, await day(20), await day(8)]);
  assert.deepEqual((await rows()).map(row => +row.created_at), [saved, applied, interview].map(row => +row.created_at), "the recorded moment never changes");
  await refused([{ id: applied.id, on: await day(3) }, { id: interview.id, on: await day(8) }]);
  await refused([{ id: applied.id, on: await day(-5) }]);
  await refused([{ id: applied.id, on: await day(4000) }]);
  await refused([{ id: saved.id, on: await day(30) }]);
  await refused([]);
  await denied("update public.application_events set happened_on = current_date");

  // How it was sent: one answer, which can be changed, and only for a job that was applied for.
  const say = async way => (await client.query("select public.set_application_channel($1, $2) r", [job, way])).rows[0].r, ways = async () => (await client.query("select job_id, channel from public.application_channels")).rows;
  assert.equal(await say("person"), true); assert.equal(await say("board"), true);
  assert.deepEqual(await ways(), [{ job_id: job, channel: "board" }]);
  await denied("select public.set_application_channel($1, 'telepathy')", [job], "23514");
  await denied("insert into public.application_channels (user_id, job_id, channel) values ($1, 'x', 'person')", [a]);
  await denied("update public.application_channels set channel = 'person'"); await denied("delete from public.application_channels");
  const exported = (await client.query("select public.export_my_data() #> '{data,how_you_applied}' d")).rows[0].d;
  assert.deepEqual([exported.length, exported[0].channel, !!exported[0].title], [1, "board", true]);

  // Another student can neither change nor see it.
  await asUser(b);
  assert.deepEqual(await ways(), []); assert.equal(await say("person"), false, "not without an application");
  await refused([{ id: applied.id, on: await day(20) }]);
  assert.equal(await leaveOut(), false);
  assert.equal((await rows()).length, 0);

  await asUser(a);
  assert.equal(await leaveOut(), false, "a job in the tracker is changed in the tracker");
  await client.query("delete from public.saved_jobs where job_id = $1", [job]);
  assert.deepEqual([(await ways()).length, await say("website")], [1, true], "a removed application still counts, so its answer stays");
  assert.equal(await leaveOut(), true);
  assert.equal(await leaveOut(), false, "once is enough");
  const last = (await rows()).at(-1);
  assert.deepEqual([last.detail.from, last.detail.to, last.detail.left_out, (await rows()).length], ["Interview", "Saved", true, 4], "nothing is deleted");
  await refused([{ id: applied.id, on: await day(20) }]);
  assert.equal(await say(null), true); assert.deepEqual(await ways(), []);
  await client.query("insert into public.saved_jobs (user_id, job_id) values ($1, $2)", [a, job]);
  await client.query("reset role"); await client.query("delete from public.application_events where user_id = $1", [a]); await asUser(a);
  assert.equal(await say("person"), false, "a job that is only saved was not applied for");
  await client.query("delete from public.saved_jobs where user_id = $1", [a]);
  await client.query("reset role"); await client.query("set local role anon");
  await denied("select public.set_application_channel('1', 'person')"); await denied("select * from public.application_channels");
  await denied("select public.leave_out_application('1')"); await denied("select public.set_application_dates('1', '[]')");
  console.log("PASS: application insights: corrected days stay in order, recorded history never changes, leaving out, how it was sent, owner-only");
}
