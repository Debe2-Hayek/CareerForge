import assert from "node:assert/strict";

/** Degree plan and courses: owner-only, checked values, repeats allowed, a limit, on a real database inside the caller's transaction. */
export async function verifyAcademicPlanner(client, { a, b, asUser, denied }) {
  const course = "insert into public.plan_courses (user_id, code, name, credits, status, grade, term, teaches, requires) values ($1, $2, 'Databases', $3, $4, $5, $6, $7, $8) returning id, revision";
  const values = (over = {}) => Object.values({ user: a, code: "CS310", credits: 3, status: "passed", grade: "85", term: "Fall 2025", teaches: ["SQL"], requires: ["CS201"], ...over });
  const plan = "insert into public.degree_plans (user_id, program, required_credits, scale, pass_mark) values ($1, 'BS Computer Science', $2, $3, $4) returning revision";
  await asUser(a);
  for (const bad of [[a, 0, "100", 60], [a, 601, "100", 60], [a, 100, "20", 60], [a, 100, "other", 10]]) await denied(plan, bad, "23514");
  await denied(plan, [b, 100, "100", 60], "42501");
  const first = (await client.query(plan, [a, 102, "100", 60])).rows[0].revision;
  const second = (await client.query("update public.degree_plans set required_credits = 100 returning revision")).rows[0].revision;
  assert.notEqual(first, second, "every change gets a new revision");
  await denied("update public.degree_plans set revision = gen_random_uuid()", [], "42501");

  const saved = (await client.query(course, values())).rows[0];
  await denied(course, values(), "23505");
  await client.query(course, values({ term: "Spring 2026" }));
  for (const bad of [{ credits: -1 }, { credits: 61 }, { status: "done" }, { status: "planned" }, { grade: "Z" }, { term: "Autumn 2025" }, { code: "cs 310" }, { requires: ["cs 1"] }, { teaches: ["x".repeat(1001)] }, { teaches: Array(13).fill("SQL") }]) await denied(course, values({ code: "CS999", ...bad }), "23514");
  await denied(course, values({ user: b }), "42501");
  await denied("update public.plan_courses set user_id = $1", [b], "42501");

  // Graduation simulator: terms a course runs in, and credits per term.
  for (const bad of [["Winter"], ["Fall", "Fall", "Spring", "Summer"], [null]]) await denied("update public.plan_courses set offered = $2 where id = $1", [saved.id, bad], "23514");
  assert.equal((await client.query("update public.plan_courses set offered = '{Fall}' where id = $1", [saved.id])).rowCount, 1);
  for (const bad of ["term_credits = 0", "term_credits = 61", "summer_credits = -1"]) await denied(`update public.degree_plans set ${bad}`, [], "23514");
  await client.query("update public.degree_plans set term_credits = 18, summer_credits = 6");

  // Another student can neither see, change nor remove it.
  await asUser(b);
  for (const table of ["degree_plans", "plan_courses"]) assert.equal((await client.query(`select 1 from public.${table}`)).rowCount, 0);
  assert.equal((await client.query("update public.plan_courses set grade = '10' where id = $1", [saved.id])).rowCount, 0);
  assert.equal((await client.query("delete from public.plan_courses where id = $1", [saved.id])).rowCount, 0);

  await asUser(a);
  await client.query("insert into public.plan_courses (user_id, name, credits) select $1, 'Course ' || n, 3 from generate_series(1, 198) n", [a]);
  await denied("insert into public.plan_courses (user_id, name, credits) values ($1, 'One too many', 3)", [a], "P0001");
  assert.equal((await client.query("delete from public.plan_courses where id = $1", [saved.id])).rowCount, 1);
  await client.query("reset role"); await client.query("set local role anon");
  for (const table of ["degree_plans", "plan_courses"]) await denied(`select 1 from public.${table}`, [], "42501");
  console.log("PASS: academic planner: owner-only plan and courses, checked values, repeats in another term, revisions, 200-course limit");
}
