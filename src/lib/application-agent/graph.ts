import { Annotation, END, START, StateGraph } from "@langchain/langgraph";
import type { AiProvider } from "@/lib/ai/provider";
import { runAi, type AiRunStore } from "@/lib/ai/runner";
import { sharedEmbeddings, similarity } from "@/lib/assistant/embeddings";
import { analyseFit, type CandidateInput, type JobInput } from "@/lib/cv-analysis/score";
import { SourceText } from "@/lib/ai/grounding";
import { closeSkills } from "@/lib/skill-fields";
import { askedSkills } from "@/lib/jobs/asked-skills";
import { detectSkills } from "@/lib/jobs/text-signals";
import { linkSkill, sameSkill } from "@/lib/skill-match";
import { learnSkill } from "@/lib/taxonomy/model";
import { analystRequest, analystSchema, ANALYST_PROMPT, judgeRequest, judgeSchema, JUDGE_PROMPT, reviewerRequest, reviewerSchema, REVIEWER_PROMPT, writerRequest, writerSchema, WRITER_PROMPT, type JobBrief } from "./agents";
import { allSentences, checkDraft, keepSupported, type CheckContext } from "./check";
import { MAX_REVISIONS, type AgentFact, type AgentNode, type AgentState, type CvData, type Requirement } from "./model";
import { buildCv, provenExtras, candidateChanges, entriesOf, entryFact, MAX_CV_BYTES, tailorRequest, tailorSchema, TAILOR_PROMPT } from "./tailor";

/**
 * The Application agent as a state graph (report M7):
 *
 *   eligibility -> evidence -> analyse -> write -> check -> review -> verify -> tailor -> finish
 *                                          ^        |         |         |
 *                                          +--------+---------+---------+   at most two revisions
 *
 * Code decides everything that can be decided: whether to write, which facts may be used, whether a
 * sentence breaks a hard rule, and when to stop. AI agents read the job, write, review, check the meaning and fit the CV. Nothing is sent anywhere:
 * the graph ends at the student's decision.
 */
export type AgentJob = JobInput & { id: string; demo: boolean; applyUrl: string | null; open: boolean; trackerStatus: string | null };
export type AgentDeps = { job: AgentJob; candidate: CandidateInput; facts: Omit<AgentFact, "id">[]; /** The applicant's whole CV; null leaves the CV tailor out. */ cv?: CvData | null; anyway: boolean; minMatch?: number; excluded?: readonly string[]; provider: AiProvider; runs: AiRunStore; now?: Date };

/** Under this match the agent asks first, unless the student set their own number. */
export const LOW_MATCH = 35;
const MAX_FACTS = 16;

export const initialState = (job: AgentJob): AgentState => ({
  job: { id: job.id, title: job.title.slice(0, 200), company: job.company.slice(0, 200), demo: job.demo, applyUrl: job.applyUrl },
  next: "eligibility", match: null, stopped: null, facts: [], requirements: [], draft: null, tailored: null, issues: [], revisions: 0, reviews: 0, log: [], removed: 0, result: null, test: false
});

const Graph = Annotation.Root({
  job: Annotation<AgentState["job"]>(), next: Annotation<AgentState["next"]>(), match: Annotation<AgentState["match"]>(), stopped: Annotation<AgentState["stopped"]>(),
  facts: Annotation<AgentState["facts"]>(), requirements: Annotation<AgentState["requirements"]>(), draft: Annotation<AgentState["draft"]>(), tailored: Annotation<AgentState["tailored"]>(), issues: Annotation<AgentState["issues"]>(),
  revisions: Annotation<number>(), reviews: Annotation<number>(), removed: Annotation<number>(), result: Annotation<AgentState["result"]>(), test: Annotation<boolean>(),
  log: Annotation<AgentState["log"]>({ reducer: (before, added) => [...before, ...added], default: () => [] })
});
type Update = Partial<AgentState> & { next: AgentState["next"] };
const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

/** Sentences the facts do not prove, by meaning. One without an answer counts as unproven. */
export async function judgeSentences(runs: AiRunStore, provider: AiProvider, job: Pick<JobInput, "title" | "company" | "description">, facts: readonly AgentFact[], sentences: readonly string[]) {
  const request = judgeRequest({ title: job.title, company: job.company, description: job.description.slice(0, 1500) }, facts, sentences);
  const { value } = await runAi(runs, provider, { feature: "application_agent", promptVersion: JUDGE_PROMPT, schema: judgeSchema, ...request, cacheKey: [JUDGE_PROMPT, request.user] });
  const answers = new Map(value.sentences.map(item => [item.id, item]));
  return sentences.flatMap((sentence, i) => {
    const answer = answers.get(`s${i + 1}`);
    return answer?.verdict ? [] : [{ text: sentence.slice(0, 300), problem: (answer?.claim ? `Your profile does not prove this: ${answer.claim}` : "This could not be confirmed from your profile.").slice(0, 300) }];
  });
}

function buildGraph(deps: AgentDeps) {
  const { job, candidate, provider, runs } = deps;
  const skills = candidate.skills.map(skill => skill.name);
  const context = (state: AgentState): CheckContext => ({ facts: state.facts, job, skills });
  const step = (node: AgentNode, note: string, update: Update) => ({ ...update, log: [{ node, note }] });
  const brief = (state: AgentState): JobBrief => ({ title: job.title, company: job.company, asksFor: state.match?.matched ?? [], priorities: state.requirements.filter(item => item.facts.length).slice(0, 6).map(item => ({ need: item.text, facts: item.facts })), description: job.description.slice(0, 2500) });

  function eligibility() {
    const fit = analyseFit(job, candidate, deps.now);
    const match = { score: fit.score, label: fit.label, matched: fit.skills.filter(skill => skill.matched).map(skill => skill.name), missing: fit.skills.filter(skill => !skill.matched).map(skill => skill.name) };
    const stop = (code: NonNullable<AgentState["stopped"]>["code"], text: string) => step("eligibility", text, { match, stopped: { code, text }, next: "end" });
    if (!job.open) return stop("closed", "This listing is closed or out of date.");
    if (job.trackerStatus && job.trackerStatus !== "Saved") return stop("applied", `My jobs already says "${job.trackerStatus}" for this job.`);
    if (deps.excluded?.some(name => name.trim().toLowerCase() === job.company.trim().toLowerCase())) return stop("excluded", `${job.company} is on your list of companies to leave out.`);
    if (!skills.length && !candidate.experience.length && !candidate.project) return stop("empty_profile", "Your profile has no skills, work or projects yet, so there is nothing true to write from.");
    const asks = match.matched.length + match.missing.length, missing = match.missing.slice(0, 5).join(", "), close = closeSkills(job.title, match.missing, skills).filter(skill => !sameSkill(skill, "Git"));
    if (asks && !match.matched.length && !close.length && !deps.anyway) return stop("no_match", `None of your skills match what it asks for: ${missing}.`);
    if (fit.score < (deps.minMatch ?? LOW_MATCH) && !deps.anyway) return stop("low_match", asks ? !match.matched.length ? `It asks for ${missing}, which your profile does not show. You are close: you have ${close.slice(0, 4).join(", ")}.` : match.missing.length ? `You have ${match.matched.length} of the ${asks} skills it asks for. Missing: ${missing}.` : "You have the skills it asks for, but it wants more experience than your profile shows." : "The posting names no clear skills, so CareerForge cannot tell how well you fit. Read it again and decide.");
    return step("eligibility", `Open, not applied to yet, ${fit.score}% match.`, { match, stopped: null, next: "evidence" });
  }

  /** Retrieval over the applicant's own records: skills the job asks for first, then the closest in meaning. */
  function evidence(state: AgentState) {
    const embed = sharedEmbeddings();
    const target = embed?.(`${job.title}. ${job.skills.join(", ")}. ${job.description.slice(0, 1200)}`);
    const wanted = new Set(state.match?.matched.map(name => name.toLowerCase()));
    const always = (fact: Omit<AgentFact, "id">) => fact.kind === "experience" || fact.kind === "about" ? 1 : fact.kind === "skill" && [...wanted].some(name => fact.text.toLowerCase().includes(name)) ? 1 : 0;
    const chosen = deps.facts.map(fact => ({ fact, first: always(fact), score: embed && target ? similarity(target, embed(fact.text)) : 0 }))
      .sort((a, b) => b.first - a.first || b.score - a.score).slice(0, MAX_FACTS)
      .map(({ fact }, i): AgentFact => ({ ...fact, text: fact.text.slice(0, 900), id: `f${i + 1}` }));
    return step("evidence", `Chose ${plural(chosen.length, "fact")} from your profile.`, { facts: chosen, next: "analyse" });
  }

  /** What the job asks for. A requirement counts only if its words are in the posting, and for a named skill code decides whether the applicant has it. */
  async function analyse(state: AgentState) {
    const request = analystRequest({ title: job.title, company: job.company, skills: job.skills, description: job.description }, state.facts);
    const { value } = await runAi(runs, provider, { feature: "application_agent", promptVersion: ANALYST_PROMPT, schema: analystSchema, ...request, cacheKey: [ANALYST_PROMPT, request.user] });
    const posting = new SourceText(`${job.title}\n${job.skills.join("\n")}\n${job.description}`), ids = new Set(state.facts.map(fact => fact.id)), seen = new Set<string>();
    const requirements = value.requirements.filter(item => posting.hasPhrase(item.quote) && !seen.has(item.text.toLowerCase()) && seen.add(item.text.toLowerCase())).slice(0, 10).map((item): Requirement => {
      // A spoken language is a fact of its own kind, not a skill.
      const tongue = state.facts.filter(fact => fact.kind === "language" && new RegExp(`\\b${fact.text.slice("Language: ".length).split(/[(:,–-]/)[0].trim().replace(/[^\p{L} ]/gu, "")}\\b`, "iu").test(item.text));
      if (tongue.length) return { text: item.text, quote: item.quote, need: item.need, facts: tongue.slice(0, 2).map(fact => fact.id), learn: null };
      const named = detectSkills(item.text), has = (skill: string) => { const link = linkSkill(skill, skills); return link && link.relation !== "related" ? link.via : null; };
      const own = named.flatMap(skill => has(skill) ?? []), missing = named.find(skill => !has(skill));
      const shown = item.facts.filter(id => ids.has(id));
      // "Python or Java" is met by one of them.
      const naming = (id: string) => { const held = detectSkills(state.facts.find(fact => fact.id === id)!.text); return own.some(skill => { const link = linkSkill(skill, held); return link && link.relation !== "related"; }); };
      // Evidence for a named skill must name it. Work and projects say more than the bare skill.
      const proof = named.length ? [...shown, ...state.facts.filter(fact => fact.kind === "experience" || fact.kind === "project").map(fact => fact.id), ...ids].filter(naming) : shown;
      const facts = named.length && !own.length ? [] : [...new Set(proof)].slice(0, 2);
      return { text: item.text, quote: item.quote, need: item.need, facts, learn: !facts.length && missing ? learnSkill(missing) : null };
    });
    const met = requirements.filter(item => item.facts.length).length;
    return step("analyse", requirements.length ? `Found ${plural(requirements.length, "requirement")}. You can show ${met}.` : "The posting names no clear requirements.", { requirements, next: "write" });
  }

  async function write(state: AgentState) {
    const before = state.draft && state.issues.length ? { draft: state.draft, issues: state.issues } : null;
    const request = writerRequest(brief(state), state.facts, before);
    const { value } = await runAi(runs, provider, { feature: "application_agent", promptVersion: WRITER_PROMPT, schema: writerSchema, ...request, cacheKey: [WRITER_PROMPT, request.user] });
    return step("write", before ? `Rewrote the draft (revision ${state.revisions + 1} of ${MAX_REVISIONS}).` : "Wrote a first draft.",
      { draft: value, issues: [], revisions: state.revisions + (before ? 1 : 0), test: value.summary[0].text.startsWith("Test draft:"), next: "check" });
  }

  function check(state: AgentState) {
    const issues = checkDraft(state.draft!, context(state));
    const canRevise = state.revisions < MAX_REVISIONS;
    if (issues.length && canRevise) return step("check", `${plural(issues.length, "sentence")} not backed by your profile, sent back to the writer.`, { issues, next: "write" });
    if (issues.length) {
      const { draft, removed } = keepSupported(state.draft!, context(state));
      return step("check", `Left out ${plural(removed, "sentence")} not backed by your profile.`, { draft, removed: state.removed + removed, issues: [], next: "verify" });
    }
    // A review can only help while a revision is still possible.
    return step("check", "No skill, number or name that you do not have.", { issues: [], next: canRevise ? "review" : "verify" });
  }

  async function review(state: AgentState) {
    const request = reviewerRequest(brief(state), state.facts, state.draft!);
    const { value } = await runAi(runs, provider, { feature: "application_agent", promptVersion: REVIEWER_PROMPT, schema: reviewerSchema, ...request, cacheKey: [REVIEWER_PROMPT, request.user] });
    const issues = value.issues.map(issue => ({ by: "review" as const, ...issue }));
    return step("review", issues.length ? `Asked for ${plural(issues.length, "change")}.` : "No changes needed.", { issues, reviews: state.reviews + 1, next: issues.length ? "write" : "verify" });
  }

  /** The last gate: whatever reaches the student has passed this check of meaning, or is left out. */
  async function verify(state: AgentState) {
    const sentences = allSentences(state.draft!);
    if (!sentences.length) return step("verify", "Nothing left to check.", { issues: [], next: "tailor" });
    const issues = (await judgeSentences(runs, provider, job, state.facts, sentences)).slice(0, 20).map(issue => ({ by: "check" as const, ...issue }));
    if (!issues.length) return step("verify", "Your facts prove every sentence.", { issues: [], next: "tailor" });
    if (state.revisions < MAX_REVISIONS) return step("verify", `${plural(issues.length, "sentence")} not proven by your facts, sent back to the writer.`, { issues, next: "write" });
    const { draft, removed } = keepSupported(state.draft!, context(state), new Set(issues.map(issue => issue.text)));
    return step("verify", `Left out ${plural(removed, "sentence")} your facts do not prove.`, { draft, removed: state.removed + removed, issues: [], next: "tailor" });
  }

  /** The whole CV for this job. Each reworded line is checked by code and by meaning; one that fails stays as it was. */
  async function tailor(state: AgentState) {
    const cv = deps.cv;
    if (!cv) return step("tailor", "There is no CV to fit yet.", { next: "finish" });
    if (new TextEncoder().encode(JSON.stringify(cv)).length > MAX_CV_BYTES) return step("tailor", "Your CV is too long to fit automatically. The summary and letter are ready.", { next: "finish" });
    const entries = entriesOf(cv), wanted = [...new Set([...askedSkills(job.skills, job.title), ...state.requirements.flatMap(item => detectSkills(item.text))])];
    let answer = { entries: [] } as typeof tailorSchema._output, accepted: ReturnType<typeof candidateChanges>["changes"] = [], refused = 0;
    if (entries.length) {
      const request = tailorRequest(job, state.requirements, entries);
      answer = (await runAi(runs, provider, { feature: "application_agent", promptVersion: TAILOR_PROMPT, schema: tailorSchema, ...request, cacheKey: [TAILOR_PROMPT, request.user] })).value;
      const found = candidateChanges(entries, answer);
      accepted = found.changes; refused = found.refused;
      if (accepted.length) {
        const unproven = new Set((await judgeSentences(runs, provider, job, entries.map((entry, i) => entryFact(entry, `f${i + 1}`)), accepted.map(item => item.sentence))).map(issue => issue.text));
        const proven = accepted.filter(item => !unproven.has(item.sentence.slice(0, 300)));
        refused += accepted.length - proven.length; accepted = proven;
      }
    }
    const tailored = { ...buildCv(cv, entries, answer, accepted, wanted, job), own: [], back: [], proven: provenExtras(candidate.skills, cv, wanted), style: "ats" as const, website: "", proof: "", refused };
    return step("tailor", `Reworded ${plural(tailored.changes.length, "line")} for this job.${refused ? ` Kept your own words in ${refused}, where the new ones were not proven.` : ""}${tailored.leftOut.length ? ` Left out ${plural(tailored.leftOut.length, "skill")} this job does not ask for.` : ""}`, { tailored, test: state.test, next: "finish" });
  }

  function finish(state: AgentState) {
    const draft = state.draft!, removed = state.removed;
    const matched = new Set(state.match?.matched.map(name => name.toLowerCase()));
    // A letter that does not say what it is for starts with the one sentence that is always true.
    const body = draft.letter.map(item => item.text).join("\n\n"), opening = `I am applying for the ${job.title} role at ${job.company}.`;
    const letter = [job.title, job.company].some(name => body.toLowerCase().includes(name.toLowerCase())) ? body : `${opening}\n\n${body}`;
    const ordered = [...skills].sort((a, b) => Number(matched.has(b.toLowerCase())) - Number(matched.has(a.toLowerCase())));
    return step("finish", "Ready for your decision.", {
      issues: [], next: "end",
      result: { headline: draft.headline || candidate.headline.slice(0, 200), summary: draft.summary.map(item => item.text).join(" "), highlights: draft.highlights.map(item => item.text),
        skills: ordered.slice(0, 40).map(name => name.slice(0, 80)), letter: letter.trim(), edited: false }
    });
  }

  const route = (state: AgentState) => state.next === "end" ? END : state.next;
  // Starting from `next` is what lets a run continue where it was cut off.
  return new StateGraph(Graph)
    .addNode("eligibility", eligibility).addNode("evidence", evidence).addNode("analyse", analyse).addNode("write", write).addNode("check", check).addNode("review", review).addNode("verify", verify).addNode("tailor", tailor).addNode("finish", finish)
    .addConditionalEdges(START, route, ["eligibility", "evidence", "analyse", "write", "check", "review", "verify", "tailor", "finish", END])
    .addConditionalEdges("eligibility", route, ["evidence", END])
    .addConditionalEdges("evidence", route, ["analyse"])
    .addConditionalEdges("analyse", route, ["write"])
    .addConditionalEdges("write", route, ["check"])
    .addConditionalEdges("check", route, ["write", "review", "verify"])
    .addConditionalEdges("review", route, ["write", "verify"])
    .addConditionalEdges("verify", route, ["write", "tailor"])
    .addConditionalEdges("tailor", route, ["finish"])
    .addConditionalEdges("finish", route, [END])
    .compile();
}

/** Runs the graph and hands over the whole state after every step, so it can be saved and shown. */
export async function* runAgent(from: AgentState, deps: AgentDeps): AsyncGenerator<AgentState> {
  if (from.next === "end") return;
  let first = true;
  for await (const state of await buildGraph(deps).stream(from, { streamMode: "values", recursionLimit: 25 })) {
    // The first value is the input itself.
    if (first) { first = false; continue; }
    yield state as AgentState;
  }
}
