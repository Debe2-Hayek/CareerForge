import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { ASSISTANT_PAGES, isAssistantHref, shownPart, sourcesOf } from "../assistant/citations";
import { helpAnswers } from "./answers";
import { findHelp } from "./match";
import { helpKey, helpPages, helpParts, pageOfPart } from "./pages";
import { check, forAi, tuning, type HelpQuestion } from "./questions";
import { answerText, asksAboutPage, helpPassages, pageForAi, pageText } from "./reply";

const files = (folder: string): string[] => readdirSync(folder, { withFileTypes: true }).flatMap(entry => entry.isDirectory() ? files(join(folder, entry.name)) : [join(folder, entry.name)]);
const source = [...files("src/components"), ...files("src/app")].filter(file => /(?<!\.test)\.(tsx|jsx)$/.test(file)).map(file => readFileSync(file, "utf8")).join("\n").replace(/&amp;/g, "&").replace(/&rsquo;|&apos;/g, "'");
const more = files("src/lib").filter(file => /\.ts$/.test(file) && !/help|test/.test(file)).map(file => readFileSync(file, "utf8")).join("\n");

test("every signed-in student page has help, and help is only about pages that exist", () => {
  // Print layouts, old addresses that only redirect, the maker's own page and pages outside the student's workspace.
  const without = /^\/(admin|p|u|v|certificates|privacy|login|register|goodbye|email-link|confirm-email|forgot-password|reset-password|cv$|portfolio$|profile$|projects$|roadmap$|application-agent$|application-insights$)|\/print$|^\/learning-roadmap\/product$|^\/$/;
  const pages = files("src/app").filter(file => /[\\/]page\.tsx$/.test(file)).map(file => `/${file.replace(/\\/g, "/").replace(/^src\/app\//, "").replace(/\/?page\.tsx$/, "").split("/").filter(part => !/^\(/.test(part)).join("/")}`).map(path => path.replace(/\[(courseId|jobId)\]/, ":id"));
  assert.deepEqual(pages.filter(path => !without.test(path) && !Object.hasOwn(helpPages, path)), []);
  for (const path of Object.keys(helpPages)) assert.ok(pages.includes(path), path);
  assert.equal(helpKey("/learning-roadmap/frontend"), "/learning-roadmap/:id");
  assert.equal(helpKey("/applications/himalayas-12"), "/applications/:id"); assert.equal(helpKey("/applications/results"), "/applications/results");
  assert.equal(helpKey("/admin"), null);
});
test("the button names in the texts are on the pages", () => {
  // Words a browser or a person says, not CareerForge.
  const elsewhere = new Set(["Save as PDF", "find frontend internships in Lebanon", "add React to my skills", "start the Frontend roadmap", "what am I missing?", "guide", "data", "React", "Junior web developer", "Computer science student looking for a data internship"]);
  const texts = [...Object.values(helpPages).flatMap(page => [page.about, page.start, page.tip, ...page.parts.flatMap(part => [part.text, part.when ?? ""])]), ...helpAnswers.map(answer => answer.say)];
  for (const text of texts) for (const [, name] of text.matchAll(/"([^"]+?)[.,]?"/g)) if (!elsewhere.has(name)) assert.ok(source.includes(name) || more.includes(name), `"${name}" in: ${text}`);
  for (const part of helpParts.values()) if (!/^(\[|\.|#|main |h\d=)/.test(part.find)) assert.ok(source.includes(part.find) || more.includes(part.find), `${part.id}: ${part.find}`);
});
test("numbers in the texts match the code", () => {
  const say = (id: string) => helpAnswers.find(answer => answer.id === id)!.say, read = (file: string) => readFileSync(file, "utf8");
  assert.match(read("src/lib/skill-checks.ts"), /RETRY_HOURS = 24;\s+export const PASS_MARK = 4;\s+export const QUESTION_COUNT = 5;/);
  assert.match(say("check-retry"), /24 hours/); assert.match(say("check-format"), /Five questions, and four/);
  const limits = files("supabase/migrations").filter(file => /create or replace function public\.reserve_ai_run/i.test(read(file))).sort().at(-1)!;
  assert.match(read(limits), /'assistant_chat' then 20/); assert.match(say("ai-limit"), /20 messages a day/);
});
test("answers are short, have one id each, and lead to real places", () => {
  assert.equal(new Set(helpAnswers.map(answer => answer.id)).size, helpAnswers.length);
  assert.equal(helpParts.size, Object.values(helpPages).reduce((sum, page) => sum + page.parts.length, 0), "part names are used once");
  for (const answer of helpAnswers) {
    assert.ok(answer.say.length <= 420 && answer.ask.length >= 2, answer.id);
    if (answer.show) assert.ok(helpParts.has(answer.show), `${answer.id}: ${answer.show}`);
    if (answer.href) assert.ok(Object.hasOwn(ASSISTANT_PAGES, answer.href), `${answer.id}: ${answer.href}`);
  }
  for (const path of Object.keys(ASSISTANT_PAGES)) assert.ok(existsSync(join("src/app", path, "page.tsx")) || existsSync(join("src/app/(auth)", path, "page.tsx")), path);
  for (const part of helpParts.values()) assert.equal(shownPart(`${pageOfPart(part.id)}?show=${part.id}`), part.id);
  assert.equal(shownPart("/account?show=check-list"), null, "a part belongs to its own page");
  assert.equal(isAssistantHref("/account?show=nothing"), false);
});
test("the right text is reached, and an unclear question never gets a wrong answer", () => {
  const reach = (questions: HelpQuestion[]) => { let right = 0; const wrong: string[] = []; for (const [question, want] of questions) { const ids = want.split("|"), found = findHelp(question), shown = found.kind === "answer" ? [found.answer] : found.kind === "choose" ? found.answers : found.related; if (shown.some(answer => ids.includes(answer.id))) right++; else if (found.kind === "answer") wrong.push(question); } return { right, wrong }; };
  for (const [name, questions] of [["tuning", tuning], ["check", check]] as const) { const { right, wrong } = reach(questions); console.log(`${name}: ${right} of ${questions.length}`); assert.deepEqual(wrong, []); assert.ok(right / questions.length >= 0.95, name); }
  assert.deepEqual(forAi.filter(question => findHelp(question).kind === "answer"), [], "career and learning questions go to the AI");
  assert.ok(forAi.filter(question => findHelp(question).kind === "choose").length <= 1);
  for (const question of ["Am I ready to apply for frontend jobs?", "is my cv good?", "What is my GPA?", "is there a dark side to using ai for my cv"]) assert.equal(findHelp(question).kind, "none", question);
});
test("questions about the open page are understood", () => {
  for (const text of ["Explain this page", "what is this?", "What can I do here?", "help", "help me", "I don't understand this page", "how does this page work?", "what is this page for", "I'm confused", "where am i"]) assert.ok(asksAboutPage(text), text);
  for (const text of ["What is React?", "explain recursion", "help me find a job", "what is", "how does the interview work", "What does critical mean?"]) assert.equal(asksAboutPage(text), false, text);
});
test("a page is explained with all its parts; the AI gets the same facts", () => {
  for (const [path, help] of Object.entries(helpPages)) {
    const text = pageText(path.replace(":id", "frontend"))!;
    for (const part of help.parts) assert.ok(text.includes(part.text) && pageForAi(path.replace(":id", "frontend"))!.includes(part.text));
  }
  assert.equal(pageText("/admin"), null);
  assert.deepEqual(sourcesOf(answerText(helpAnswers.find(answer => answer.id === "verify-skill")!)), [], "a place on a page is not a source");
  for (const passage of helpPassages(helpAnswers)) assert.ok(isAssistantHref(passage.href), passage.href);
});
