import assert from "node:assert/strict";
import { test } from "node:test";
import { analyseCareer, type SkillWithStatus } from "@/lib/career-analysis/score";
import type { LearningSnapshot } from "@/lib/learning/api";
import { roleRoadmaps } from "@/lib/roadmaps/catalog";
import type { TopicMarks } from "@/lib/roadmaps/marks";
import { chooseCareer, levelFor, parseProjectTopics, pickReason, planProjects, projectCandidates } from "./recommend";

const role = (id: string) => roleRoadmaps.find(item => item.id === id)!;
const career = (id: string, skills: string[] = [], marks: TopicMarks = {}) => analyseCareer(role(id), skills.map((name): SkillWithStatus => ({ name, status: "self_declared" })), marks);
const progress = (state: "building" | "completed", ...keys: string[]) => Object.fromEntries(keys.map(key => key.split("/")).map(([id, project]) => [id, { topics: {}, projects: { [project]: { state, evidenceUrl: null } } }])) as LearningSnapshot["progress"];
const keys = (plan: ReturnType<typeof planProjects>) => plan.picks.map(pick => `${pick.roadmap.id}/${pick.project.id}`);

test("every career project says which core topics it practises, at least three", () => {
  const mapped = new Set(projectCandidates.map(item => `${item.roadmap.id}/${item.project.id}`));
  assert.deepEqual(roleRoadmaps.flatMap(item => item.projects.map(project => `${item.id}/${project.id}`)).filter(key => !mapped.has(key)), []);
  for (const item of projectCandidates) assert.ok(item.topics.size >= 3, `${item.roadmap.id}/${item.project.id}`);
});

test("mistakes in the map are rejected", () => {
  assert.throws(() => parseProjectTopics("backend/expense-tracker-api python", roleRoadmaps), /Malformed/);
  assert.throws(() => parseProjectTopics("backend/nothing = python", roleRoadmaps), /unknown project/);
  assert.throws(() => parseProjectTopics("backend/url-shortener = react", roleRoadmaps), /not a core topic/);
  assert.throws(() => parseProjectTopics("backend/url-shortener = rest\nbackend/url-shortener = redis", roleRoadmaps), /Duplicate/);
});

test("every career gets several projects, each practising two or more real gaps", () => {
  for (const { id } of roleRoadmaps) for (const skills of [[], ["Python", "SQL"], ["React", "Git", "Docker"]]) {
    const detail = career(id, skills);
    const gaps = new Set(detail.topics.filter(topic => topic.priority !== "optional" && topic.evidence === "none").map(topic => topic.id));
    const plan = planProjects(detail, null);
    assert.ok(plan.picks.length >= 2, `${id} with ${skills}`);
    assert.equal(new Set(keys(plan)).size, plan.picks.length);
    const covered = new Set(plan.picks.flatMap(pick => pick.gaps.map(gap => gap.id)));
    assert.equal(plan.covered, covered.size);
    assert.equal(plan.gaps, gaps.size);
    for (const pick of plan.picks) {
      assert.ok(pick.gaps.length >= (pick.roadmap.id === id ? 2 : 3), `${id}: ${pick.project.id}`);
      for (const gap of pick.gaps) assert.ok(gaps.has(gap.id), `${id}: ${gap.id} is not a gap`);
    }
    assert.deepEqual(planProjects(detail, null), plan, "the same input gives the same plan");
  }
});

test("known skills are never named as a reason", () => {
  const before = planProjects(career("backend"), null).picks.flatMap(pick => pick.gaps.map(gap => gap.title));
  const after = planProjects(career("backend", ["Python", "SQL"]), null).picks.flatMap(pick => pick.gaps.map(gap => gap.title));
  assert.ok(before.includes("Python") && !after.includes("Python") && !after.includes("SQL"));
});

test("a started project comes first; a finished one is not offered or counted again", () => {
  const detail = career("backend");
  const started = planProjects(detail, progress("building", "backend/event-driven-store"));
  assert.equal(keys(started)[0], "backend/event-driven-store");
  assert.equal(started.picks[0].building, true);
  const done = planProjects(detail, progress("completed", "backend/expense-tracker-api"));
  assert.equal(done.finished, 1);
  assert.ok(!keys(done).includes("backend/expense-tracker-api"));
  const practised = new Set(["python", "sql", "db-design", "rest", "input-validation", "unit-testing"]);
  assert.ok(done.picks.every(pick => pick.gaps.every(gap => !practised.has(gap.id))));
});

test("the level follows the match, and a mastered career has no picks", () => {
  assert.deepEqual([0, 24, 25, 49, 50, 100].map(levelFor), ["beginner", "beginner", "intermediate", "intermediate", "advanced", "advanced"]);
  const all = Object.fromEntries(role("backend").sections.flatMap(section => section.topics).map(topic => [topic.id, { state: "completed" as const, via: null }]));
  assert.deepEqual(planProjects(career("backend", [], all), null), { picks: [], covered: 0, gaps: 0, finished: 0 });
});

test("the target is the chosen career, then the roadmap used last", () => {
  const ids = new Set(roleRoadmaps.map(item => item.id));
  const enrolment = (courseId: string, lastActiveAt: string) => ({ courseId, goalId: "complete", level: "new" as const, weeklyHours: 6, format: "mixed" as const, contentVersion: 1, startedAt: lastActiveAt, lastActiveAt });
  const snapshot = { enrollments: [enrolment("qa", "2026-11-01T00:00:00Z"), enrolment("docker", "2026-12-20T00:00:00Z"), enrolment("backend", "2026-12-01T00:00:00Z")] };
  assert.deepEqual(chooseCareer("devops", snapshot, ids), { id: "devops", reason: "chosen" });
  assert.deepEqual(chooseCareer("not-a-career", snapshot, ids), { id: "backend", reason: "started" });
  assert.deepEqual(chooseCareer(undefined, snapshot, ids), { id: "backend", reason: "started" });
  assert.equal(chooseCareer(undefined, null, ids), null);
});

test("the reason counts the gaps by priority", () => {
  const gap = (priority: "critical" | "important") => ({ id: "x", title: "X", section: "S", priority, evidence: "none" as const, detail: "", href: "" });
  assert.equal(pickReason([gap("critical"), gap("critical"), gap("important")]), "Practises 3 of your gaps at once: 2 Critical, 1 Important.");
  assert.equal(pickReason([gap("important"), gap("important")]), "Practises 2 of your gaps at once: 2 Important.");
});
