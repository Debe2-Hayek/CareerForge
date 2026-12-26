import { z } from "zod";

/** The Application agent's state, as saved and shown. Browser-safe: no graph or AI code here. */
export const NODES = ["eligibility", "evidence", "write", "check", "review", "verify", "finish"] as const;
export type AgentNode = (typeof NODES)[number];
export const nodeInfo: Record<AgentNode, { label: string; does: string; by: "Code" | "AI agent" }> = {
  eligibility: { label: "Check the job", does: "Is it open, new to you and a fair match?", by: "Code" },
  evidence: { label: "Find your evidence", does: "Picks the facts in your profile that fit this job", by: "Code" },
  write: { label: "Writer", does: "Drafts the CV text and letter from those facts", by: "AI agent" },
  check: { label: "Fact check", does: "Finds skills, numbers and names you do not have", by: "Code" },
  review: { label: "Reviewer", does: "Reads it as an employer would and asks for changes", by: "AI agent" },
  verify: { label: "Meaning check", does: "Asks if your facts prove each sentence", by: "AI agent" },
  finish: { label: "Ready for you", does: "Unproven text is out. You decide", by: "Code" }
};
export const MAX_REVISIONS = 2;

const line = (max: number) => z.string().trim().max(max);
/** One fact about the applicant, copied from their own records. The AI may only cite these. */
export const factSchema = z.object({ id: z.string().regex(/^f\d{1,2}$/), kind: z.enum(["skill", "experience", "education", "project", "language", "about"]), text: line(900) }).strict();
export const claimSchema = z.object({ text: line(900), facts: z.array(z.string().max(4)).max(8) }).strict();
export const draftSchema = z.object({ headline: line(120), summary: z.array(claimSchema).max(4), highlights: z.array(claimSchema).max(6), letter: z.array(claimSchema).max(6) }).strict();
export const issueSchema = z.object({ by: z.enum(["check", "review"]), text: line(300), problem: line(300) }).strict();
export const packageSchema = z.object({ headline: line(200), summary: line(3000), highlights: z.array(line(1000)).max(8), skills: z.array(line(80)).max(40), letter: line(6000), edited: z.boolean() }).strict();

export const agentStateSchema = z.object({
  job: z.object({ id: z.string().max(100), title: line(200), company: line(200), demo: z.boolean(), applyUrl: z.string().max(2000).nullable() }).strict(),
  next: z.enum([...NODES, "end"]),
  match: z.object({ score: z.number(), label: z.string(), matched: z.array(z.string()), missing: z.array(z.string()) }).strict().nullable(),
  /** Why the agent stopped before writing, or null. */
  stopped: z.object({ code: z.enum(["closed", "applied", "empty_profile", "low_match", "excluded"]), text: line(400) }).strict().nullable(),
  facts: z.array(factSchema).max(40),
  draft: draftSchema.nullable(),
  issues: z.array(issueSchema).max(20),
  revisions: z.number().int().min(0).max(MAX_REVISIONS),
  reviews: z.number().int().min(0).max(MAX_REVISIONS),
  log: z.array(z.object({ node: z.enum(NODES), note: line(300) }).strict()).max(30),
  removed: z.number().int().min(0),
  result: packageSchema.nullable(),
  test: z.boolean()
}).strict();
export type AgentState = z.infer<typeof agentStateSchema>;
export type AgentFact = z.infer<typeof factSchema>;
export type Draft = z.infer<typeof draftSchema>;
export type Issue = z.infer<typeof issueSchema>;
export type ApplicationPackage = z.infer<typeof packageSchema>;

/** running: a step was cut off and can continue. stopped: the agent decided not to write. */
export const runStatusSchema = z.enum(["running", "stopped", "review", "approved", "declined"]);
export type RunStatus = z.infer<typeof runStatusSchema>;
export const agentRunSchema = z.object({ jobId: z.string().max(100), status: runStatusSchema, state: agentStateSchema, updatedAt: z.string() });
export type AgentRun = z.infer<typeof agentRunSchema>;

export const agentEventSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("step"), node: z.enum(NODES), note: z.string(), next: z.enum([...NODES, "end"]) }),
  z.object({ type: z.literal("done"), run: agentRunSchema }),
  z.object({ type: z.literal("error"), code: z.string(), message: z.string(), run: agentRunSchema.nullable() })
]);
export type AgentEvent = z.infer<typeof agentEventSchema>;

const jobId = z.string().regex(/^[a-zA-Z0-9_-]{1,100}$/);
export const startSchema = z.object({ jobId, anyway: z.boolean().default(false), resume: z.boolean().default(false) }).strict();
export const decideSchema = z.object({ jobId, decision: z.enum(["approve", "decline"]), headline: line(200).optional(), summary: line(3000).optional(), letter: line(6000).optional(), highlights: z.array(line(1000)).max(8).optional(), confirmed: z.boolean().default(false) }).strict();
/** What the checks say about sentences the student wrote. A warning, never a block: it is their application. */
export const editWarningSchema = z.object({ issues: z.array(z.object({ text: z.string(), problem: z.string() })), meaningChecked: z.boolean() });
export type EditWarning = z.infer<typeof editWarningSchema>;
export const removeSchema = z.object({ jobId }).strict();
