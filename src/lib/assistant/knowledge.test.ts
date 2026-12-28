import assert from "node:assert/strict";
import { test } from "node:test";
import { getRoadmap } from "@/lib/roadmaps/catalog";
import { addCitations, isAssistantHref, linkify, sourcesOf, withoutCitations } from "./citations";
import { systemPrompt } from "./context";
import { passagesFor } from "./handlers";
import { allPassages, findPassages, stem, type Passage } from "./knowledge";
import { check, offTopic, site, tune, type RetrievalQuestion } from "./retrieval-questions";

const found = (questions: RetrievalQuestion[]) => {
  const missed = questions.filter(({ q, want }) => !findPassages(q).some(passage => want.test(`${passage.title} | ${passage.href}`))).map(item => item.q);
  return { share: 1 - missed.length / questions.length, missed };
};

test("the right passage is in the first five for at least 85% of the labelled questions", () => {
  for (const [name, questions] of [["tune", tune], ["check", check], ["site", site]] as const) {
    const { share, missed } = found(questions);
    console.log(`${name}: ${questions.length - missed.length} of ${questions.length}${missed.length ? `; missed: ${missed.join(" / ")}` : ""}`);
    assert.ok(share >= 0.85, `${name}: ${missed.join(" / ")}`);
  }
});

test("small talk and off-topic questions find nothing; the same question always finds the same", () => {
  for (const question of [...offTopic, "", "???"]) assert.deepEqual(findPassages(question), [], question);
  assert.deepEqual(findPassages("How do SQL joins work?"), findPassages("How do SQL joins work?"));
});

test("everyday words reach the subject's own name", () => {
  for (const question of ["How do I make a website work for blind people?", "Can deaf users follow my video?"]) assert.match(findPassages(question).map(passage => passage.title).join(" "), /accessib/i, question);
});

test("every passage links to a real topic, project, roadmap or page", () => {
  const passages = allPassages();
  assert.equal(new Set(passages.map(item => item.href)).size, passages.length, "no address twice");
  for (const { href, title, text } of passages) {
    assert.ok(isAssistantHref(href) && title && text, href);
    const [, id, kind, item] = /^\/learning-roadmap\/([a-z0-9-]+)(?:\?(topic|project)=(.+))?$/.exec(href) ?? [];
    if (!id || id === "projects") continue;
    const roadmap = getRoadmap(id);
    assert.ok(roadmap, href);
    if (kind === "topic") assert.ok(roadmap.sections.some(section => section.topics.some(topic => topic.id === item)), href);
    if (kind === "project") assert.ok(roadmap.projects.some(project => project.id === item), href);
  }
});

test("word endings meet", () => {
  assert.equal(stem("joins"), stem("joining"));
  assert.equal(stem("queries"), stem("query"));
  assert.equal(stem("caching"), stem("cached"));
  assert.equal(stem("css"), "css");
});

const passages = [{ title: "SQL joins", href: "/learning-roadmap/sql?topic=joins" }, { title: "Keys [advanced]", href: "/learning-roadmap/sql?topic=keys" }];
test("citations: only numbers that were offered become links, and invented links lose their address", () => {
  const answer = addCitations("Joins combine rows [1]. Keys match them [2, 1] and more [7]. See [this](https://evil.example) or [that](/admin/claims).", passages);
  assert.equal(answer, "Joins combine rows [SQL joins](/learning-roadmap/sql?topic=joins). Keys match them [Keys advanced](/learning-roadmap/sql?topic=keys) [SQL joins](/learning-roadmap/sql?topic=joins) and more. See this or that.");
  assert.deepEqual(sourcesOf(answer).map(source => source.title), ["SQL joins", "Keys advanced"]);
  assert.equal(withoutCitations(answer), "Joins combine rows. Keys match them and more. See this or that.");
  assert.equal(addCitations("Use items[0] first.", passages), "Use items[0] first.");
  assert.equal(addCitations("No sources [1].", []), "No sources.");
  assert.equal(addCitations("Save it as a .py file [1].", passages), "Save it as a .py file [SQL joins](/learning-roadmap/sql?topic=joins).");
  assert.deepEqual(sourcesOf("[x](/admin/claims) [y](//evil.example)"), []);
  assert.deepEqual(linkify("A [SQL joins](/learning-roadmap/sql?topic=joins) at /jobs"), [{ text: "A " }, { source: passages[0] }, { text: " at " }, { href: "/jobs", label: "Find opportunities" }]);
});

test("a follow-up without its own subject uses the question before it", () => {
  const asked: string[] = [];
  const hit = { href: "/jobs", title: "t", kind: "page", text: "x" } satisfies Passage;
  const search = (question: string) => { asked.push(question); return question.includes("joins") ? [hit] : []; };
  assert.deepEqual(passagesFor([{ role: "user", content: "How do joins work?" }, { role: "assistant", content: "joins!" }, { role: "user", content: "Why?" }], search), [hit]);
  assert.deepEqual(asked, ["Why?", "How do joins work? Why?"]);
});

test("the prompt numbers the passages, and says when there are none", () => {
  assert.match(systemPrompt("", [{ title: "SQL joins", text: "Combine rows." }]), /\n\[1\] SQL joins: Combine rows\./);
  assert.match(systemPrompt(""), /No CareerForge passage matches/);
});
