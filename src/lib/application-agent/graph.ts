import { Annotation, END, START, StateGraph } from "@langchain/langgraph";
import type { AiProvider } from "@/lib/ai/provider";
import { runAi, type AiRunStore } from "@/lib/ai/runner";
import { sharedEmbeddings, similarity } from "@/lib/assistant/embeddings";
import { analyseFit, type CandidateInput, type JobInput } from "@/lib/cv-analysis/score";
import { judgeRequest, judgeSchema, JUDGE_PROMPT, reviewerRequest, reviewerSchema, REVIEWER_PROMPT, writerRequest, writerSchema, WRITER_PROMPT, type JobBrief } from "./agents";
import { allSentences, checkDraft, keepSupported, type CheckContext } from "./check";
import { MAX_REVISIONS, type AgentFact, type AgentNode, type AgentState } from "./model";

/**
 * The Application agent as a state graph (report M7):
 *
 *   eligibility -> evidence -> write -> check -> review -> verify -> finish
 *                               ^        |         |         |
 *                               +--------+---------+---------+   at most two revisions
 *
 * Code decides everything that can be decided: whether to write, which facts may be used, whether a
 * sentence breaks a hard rule, and when to stop. AI agents write, review and check the meaning. Nothing is sent anywhere:
 * the graph ends at the student's decision.
 */
export type AgentJob = JobInput & { id: string; demo: boolean; applyUrl: string | null; open: boolean; trackerStatus: string | null };
export type AgentDeps = { job: AgentJob; candidate: CandidateInput; facts: Omit<AgentFact, "id">[]; anyway: boolean; minMatch?: number; excluded?: readonly string[]; provider: AiProvider; runs: AiRunStore; now?: Date };

/** Under this match the agent asks first, unless the student set their own number. */
export const LOW_MATCH = 35;
const MAX_FACTS = 16;

export const initialState = (job: AgentJob): AgentState => ({
  job: { id: job.id, title: job.title.slice(0, 200), company: job.company.slice(0, 200), demo: job.demo, applyUrl: job.applyUrl },
  next: "eligibility", match: null, stopped: null, facts: [], draft: null, issues: [], revisions: 0, reviews: 0, log: [], removed: 0, result: null, test: false
});

const Graph = Annotation.Root({
  job: Annotation<AgentState["job"]>(), next: Annotation<AgentState["next"]>(), match: Annotation<AgentState["match"]>(), stopped: Annotation<AgentState["stopped"]>(),
  facts: Annotation<AgentState["facts"]>(), draft: Annotation<AgentState["draft"]>(), issues: Annotation<AgentState["issues"]>(),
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
  const brief = (state: AgentState): JobBrief => ({ title: job.title, company: job.company, asksFor: state.match?.matched ?? [], description: job.description.slice(0, 2500) });

  function eligibility() {
    const fit = analyseFit(job, candidate, deps.now);
    const match = { score: fit.score, label: fit.label, matched: fit.skills.filter(skill => skill.matched).map(skill => skill.name), missing: fit.skills.filter(skill => !skill.matched).map(skill => skill.name) };
    const stop = (code: NonNullable<AgentState["stopped"]>["code"], text: string) => step("eligibility", text, { match, stopped: { code, text }, next: "end" });
    if (!job.open) return stop("closed", "This listing is closed or out of date.");
    if (job.trackerStatus && job.trackerStatus !== "Saved") return stop("applied", `Your tracker already says "${job.trackerStatus}" for this job.`);
    if (deps.excluded?.some(name => name.trim().toLowerCase() === job.company.trim().toLowerCase())) return stop("excluded", `${job.company} is on your list of companies to leave out.`);
    if (!skills.length && !candidate.experience.length && !candidate.project) return stop("empty_profile", "Your profile has no skills, work or projects yet, so there is nothing true to write from.");
    if (fit.score < (deps.minMatch ?? LOW_MATCH) && !deps.anyway) return stop("low_match", `Your match is ${fit.score}%. ${match.missing.length ? `The job also asks for ${match.missing.slice(0, 4).join(", ")}.` : "The job asks for more than your profile shows."}`);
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
    return step("evidence", `Chose ${plural(chosen.length, "fact")} from your profile.`, { facts: chosen, next: "write" });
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
    if (!sentences.length) return step("verify", "Nothing left to check.", { issues: [], next: "finish" });
    const issues = (await judgeSentences(runs, provider, job, state.facts, sentences)).slice(0, 20).map(issue => ({ by: "check" as const, ...issue }));
    if (!issues.length) return step("verify", "Your facts prove every sentence.", { issues: [], next: "finish" });
    if (state.revisions < MAX_REVISIONS) return step("verify", `${plural(issues.length, "sentence")} not proven by your facts, sent back to the writer.`, { issues, next: "write" });
    const { draft, removed } = keepSupported(state.draft!, context(state), new Set(issues.map(issue => issue.text)));
    return step("verify", `Left out ${plural(removed, "sentence")} your facts do not prove.`, { draft, removed: state.removed + removed, issues: [], next: "finish" });
  }

  function finish(state: AgentState) {
    const draft = state.draft!, removed = state.removed;
    const matched = new Set(state.match?.matched.map(name => name.toLowerCase()));
    const ordered = [...skills].sort((a, b) => Number(matched.has(b.toLowerCase())) - Number(matched.has(a.toLowerCase())));
    return step("finish", "Ready for your decision.", {
      issues: [], next: "end",
      result: { headline: draft.headline || candidate.headline.slice(0, 200), summary: draft.summary.map(item => item.text).join(" "), highlights: draft.highlights.map(item => item.text),
        skills: ordered.slice(0, 40).map(name => name.slice(0, 80)), letter: draft.letter.map(item => item.text).join("\n\n"), edited: false }
    });
  }

  const route = (state: AgentState) => state.next === "end" ? END : state.next;
  // Starting from `next` is what lets a run continue where it was cut off.
  return new StateGraph(Graph)
    .addNode("eligibility", eligibility).addNode("evidence", evidence).addNode("write", write).addNode("check", check).addNode("review", review).addNode("verify", verify).addNode("finish", finish)
    .addConditionalEdges(START, route, ["eligibility", "evidence", "write", "check", "review", "verify", "finish", END])
    .addConditionalEdges("eligibility", route, ["evidence", END])
    .addConditionalEdges("evidence", route, ["write"])
    .addConditionalEdges("write", route, ["check"])
    .addConditionalEdges("check", route, ["write", "review", "verify"])
    .addConditionalEdges("review", route, ["write", "verify"])
    .addConditionalEdges("verify", route, ["write", "finish"])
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
