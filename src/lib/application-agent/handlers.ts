import { failure, isSameOrigin, json } from "@/lib/account/http";
import { readBoundedJson } from "@/lib/account/request-body";
import { AiError, type AiProvider } from "@/lib/ai/provider";
import { AiLimitError, type AiRunStore } from "@/lib/ai/runner";
import type { CandidateInput } from "@/lib/cv-analysis/score";
import { problemWith, sentencesOf, type Section } from "./check";
import { initialState, judgeSentences, runAgent, type AgentJob } from "./graph";
import { decideSchema, proofLine, removeSchema, startSchema, type CvProof, type AgentEvent, type AgentFact, type AgentRun, type AgentState, type CvData, type EditWarning, type RunStatus } from "./model";

export type AgentAccess = {
  job(id: string): Promise<AgentJob | null>;
  /** True when an admin decided that applications for this job's source happen on the employer's page alone. */
  employerPageOnly?(jobId: string): Promise<boolean>;
  /** What the student can add to the CV as proof. */
  proof?(): Promise<CvProof>;
  applicant(): Promise<{ candidate: CandidateInput; facts: Omit<AgentFact, "id">[]; cv?: CvData | null }>;
  read(jobId: string): Promise<AgentRun | null>;
  /** The student's own rules for the first step. */
  rules(): Promise<{ minMatch: number; excluded: string[] }>;
  /** True while the application is with an employer: then its text may not change. */
  locked(jobId: string): Promise<boolean>;
  save(jobId: string, status: RunStatus, state: AgentState): Promise<void>;
  remove(jobId: string): Promise<void>;
  /** Adds the job to the owner's tracker as "Saved", if it is not there yet. */
  track(jobId: string): Promise<void>;
  runs: AiRunStore;
};

const statusOf = (state: AgentState): RunStatus => state.next !== "end" ? "running" : state.stopped ? "stopped" : "review";

/** /api/v1/application-agent: POST prepares (live steps, one JSON object per line), PATCH decides, DELETE removes. */
export function agentHandlers(authorize: () => Promise<AgentAccess | null>, provider: () => AiProvider | null) {
  async function open(request: Request) {
    if (!isSameOrigin(request)) return failure("FORBIDDEN", "This request must come from CareerForge.", 403);
    try { return (await authorize()) ?? failure("UNAUTHORIZED", "Sign in to write an application.", 401); }
    catch { return failure("AUTH_UNAVAILABLE", "Your session could not be verified. Please try again.", 503); }
  }
  const unavailable = () => failure("AGENT_UNAVAILABLE", "Your application could not be reached. Please try again.", 503);

  const alreadySent = () => failure("ALREADY_SENT", "This application was sent. Withdraw it before you change or delete it.", 409);

  async function POST(request: Request) {
    const access = await open(request);
    if (access instanceof Response) return access;
    const input = startSchema.safeParse(await readBoundedJson(request, 1024));
    if (!input.success) return failure("INVALID_INPUT", "Choose a job.", 400);
    const ai = provider();
    if (!ai) return failure("AI_NOT_CONFIGURED", "The AI is not available right now.", 501);
    const { jobId, anyway, resume } = input.data;
    let job: AgentJob | null, applicant: Awaited<ReturnType<AgentAccess["applicant"]>>, before: AgentRun | null, rules: Awaited<ReturnType<AgentAccess["rules"]>>, locked: boolean, alone: boolean;
    try { [job, applicant, before, rules, locked, alone] = await Promise.all([access.job(jobId), access.applicant(), access.read(jobId), access.rules(), access.locked(jobId), access.employerPageOnly?.(jobId) ?? false]); }
    catch { return unavailable(); }
    if (locked) return alreadySent();
    if (!job) return failure("NOT_FOUND", "This job is no longer available.", 404);
    if (alone) return failure("EMPLOYER_PAGE_ONLY", "For this job you apply on the employer's own page. Open the job and press Apply.", 409);
    const found = job;
    // Writing for a job means being interested in it: it belongs in "My jobs" from now on. The writing goes on if that fails.
    await access.track(jobId).catch(() => {});
    const from = resume && before?.status === "running" ? before.state : initialState(found);

    const encoder = new TextEncoder();
    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        // A closed page must not stop the work: every step is saved, so nothing already paid for is lost.
        const send = (event: AgentEvent) => { try { controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`)); } catch { /* the page has gone */ } };
        const run = (state: AgentState): AgentRun => ({ jobId, status: statusOf(state), state, updatedAt: new Date().toISOString() });
        let state = from;
        try {
          for await (const next of runAgent(from, { job: found, ...applicant, anyway, minMatch: rules.minMatch, excluded: rules.excluded, provider: ai, runs: access.runs })) {
            state = next;
            await access.save(jobId, statusOf(state), state);
            const last = state.log[state.log.length - 1];
            send({ type: "step", node: last.node, note: last.note, next: state.next });
          }
          send({ type: "done", run: run(state) });
        } catch (error) {
          const [code, message] = error instanceof AiLimitError ? [error.code, `${error.message} Your progress is saved.`]
            : error instanceof AiError ? [error.code, "The AI could not finish this step. Your progress is saved, so you can continue."]
            : ["AGENT_UNAVAILABLE", "The writing stopped before it finished. You can continue in a moment."];
          send({ type: "error", code, message, run: state.log.length ? run(state) : null });
        } finally { try { controller.close(); } catch { /* already closed */ } }
      }
    });
    return new Response(stream, { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store", "X-Accel-Buffering": "no" } });
  }

  /** Checks only the sentences the student wrote or changed, against all their facts. */
  async function checkEdits(access: AgentAccess, run: AgentRun, before: string[], after: [Section, string][]): Promise<EditWarning> {
    const known = new Set(before.flatMap(text => text.split(/\n+/).flatMap(sentencesOf)));
    const fresh = after.flatMap(([section, text]) => text.split(/\n+/).flatMap(sentencesOf).filter(sentence => !known.has(sentence)).map(sentence => ({ section, sentence }))).slice(0, 40);
    if (!fresh.length) return { issues: [], meaningChecked: true };
    const [job, { candidate, facts: own }] = await Promise.all([access.job(run.jobId), access.applicant()]);
    const facts = own.slice(0, 60).map((fact, i): AgentFact => ({ ...fact, id: `f${i + 1}` })), ids = facts.map(fact => fact.id);
    const context = { facts, job: job ?? { ...run.state.job, description: "" }, skills: candidate.skills.map(skill => skill.name) };
    const issues = fresh.flatMap(({ section, sentence }) => { const problem = problemWith(sentence, ids, section, context); return problem ? [{ text: sentence, problem }] : []; });
    const rest = fresh.map(item => item.sentence).filter(sentence => !issues.some(issue => issue.text === sentence));
    const ai = provider();
    if (!rest.length || !ai) return { issues, meaningChecked: !rest.length };
    try { return { issues: [...issues, ...await judgeSentences(access.runs, ai, context.job, facts, rest)], meaningChecked: true }; }
    catch { return { issues, meaningChecked: false }; }
  }

  async function PATCH(request: Request) {
    const access = await open(request);
    if (access instanceof Response) return access;
    const input = decideSchema.safeParse(await readBoundedJson(request, 32768));
    if (!input.success) return failure("INVALID_INPUT", "Check the text and try again.", 400);
    const { jobId, decision, headline, summary, letter, highlights, own, back, addPortfolio, addProof, style, confirmed } = input.data;
    try {
      const run = await access.read(jobId);
      if (!run?.state.result) return failure("NOT_FOUND", "There is no prepared application for this job.", 404);
      if (run.status !== "review") return failure("CONFLICT", "You have already decided on this application.", 409);
      const old = run.state.result;
      const text = { headline: headline ?? old.headline, summary: summary ?? old.summary, letter: letter ?? old.letter, highlights: highlights?.filter(Boolean) ?? old.highlights };
      const edited = text.headline !== old.headline || text.summary !== old.summary || text.letter !== old.letter || text.highlights.join("\n") !== old.highlights.join("\n");
      if (decision === "approve" && edited && !confirmed) {
        const warning = await checkEdits(access, run, [old.headline, old.summary, old.letter, ...old.highlights],
          [["summary", text.headline], ["summary", text.summary], ["highlights", text.highlights.join("\n")], ["letter", text.letter]]);
        if (warning.issues.length || !warning.meaningChecked) return json({ warning });
      }
      // The page only says which proof to add; the words and addresses come from the student's own records.
      const fitted = run.state.tailored, chosen = fitted ? [...new Set((back ?? fitted.back).filter(skill => fitted.leftOut.includes(skill) || fitted.proven.includes(skill)))] : [];
      const proof = decision === "approve" && fitted && (addPortfolio || addProof) ? await access.proof?.() : undefined;
      const state: AgentState = decision === "approve" ? { ...run.state, result: { ...old, ...text, edited: old.edited || edited }, tailored: fitted && { ...fitted, back: chosen, style: style ?? fitted.style, website: addPortfolio && proof?.portfolio || "", proof: addProof && proof ? proofLine(proof, [...fitted.cv.skills, ...chosen]) : "", own: [...new Set(own ?? fitted.own)].filter(at => at < fitted.changes.length) } } : run.state;
      const status = decision === "approve" ? "approved" as const : "declined" as const;
      await access.save(jobId, status, state);
      // The tracker is a convenience: approving still counts if the listing has just closed.
      if (decision === "approve") await access.track(jobId).catch(() => {});
      return json({ run: { jobId, status, state, updatedAt: new Date().toISOString() } });
    } catch { return unavailable(); }
  }

  async function DELETE(request: Request) {
    const access = await open(request);
    if (access instanceof Response) return access;
    const input = removeSchema.safeParse(await readBoundedJson(request, 1024));
    if (!input.success) return failure("INVALID_INPUT", "Choose a job.", 400);
    try { if (await access.locked(input.data.jobId)) return alreadySent(); await access.remove(input.data.jobId); return json({ removed: true }); } catch { return unavailable(); }
  }
  return { POST, PATCH, DELETE };
}
