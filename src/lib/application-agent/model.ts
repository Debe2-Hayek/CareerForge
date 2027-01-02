import { z } from "zod";
import { builderDataSchema } from "@/lib/portfolio-site";

/** The Application agent's state, as saved and shown. Browser-safe: no graph or AI code here. */
export const NODES = ["eligibility", "evidence", "analyse", "write", "check", "review", "verify", "tailor", "finish"] as const;
export type AgentNode = (typeof NODES)[number];
export const nodeInfo: Record<AgentNode, { label: string; does: string; by: "Code" | "AI agent" }> = {
  eligibility: { label: "Check the job", does: "Is it open, new to you and a fair match?", by: "Code" },
  evidence: { label: "Find your evidence", does: "Picks the facts in your profile that fit this job", by: "Code" },
  analyse: { label: "Job analyst", does: "Lists what the job really asks for and what you can show", by: "AI agent" },
  write: { label: "Writer", does: "Drafts your summary and letter from those facts", by: "AI agent" },
  check: { label: "Fact check", does: "Finds skills, numbers and names you do not have", by: "Code" },
  review: { label: "Reviewer", does: "Reads it as an employer would and asks for changes", by: "AI agent" },
  verify: { label: "Meaning check", does: "Asks if your facts prove each sentence", by: "AI agent" },
  tailor: { label: "CV tailor", does: "Rewords your whole CV for this job, line by line", by: "AI agent" },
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

/** One thing the job asks for. `quote` is found word for word in the posting; `facts` are the applicant's own facts that show it. */
export const requirementSchema = z.object({ text: line(140), quote: line(240), need: z.enum(["must", "nice"]), facts: z.array(z.string().max(4)).max(3), /** Where CareerForge teaches it, for something the applicant cannot show yet. */ learn: z.string().max(300).nullable() }).strict();
export type Requirement = z.infer<typeof requirementSchema>;

export type CvData = z.infer<typeof builderDataSchema>;
const changeSchema = z.object({ part: z.enum(["experience", "activities", "projects"]), index: z.number().int().min(0).max(30), line: z.number().int().min(0).max(12), title: line(410), before: z.string().max(4000), after: line(900) }).strict();
export type CvChange = z.infer<typeof changeSchema>;
/** The applicant's whole CV, fitted to the job. `changes` point into `cv`; `own` lists the ones where the applicant kept their own line. */
export const tailoredSchema = z.object({ cv: builderDataSchema, changes: z.array(changeSchema).max(40), moved: z.array(line(120)).max(5), own: z.array(z.number().int().min(0).max(39)).max(40), refused: z.number().int().min(0),
  /** Skills this job does not ask for. They are on the main CV only, unless the applicant put them back. */
  leftOut: z.array(line(200)).max(60).default([]), back: z.array(line(200)).max(60).default([]),
  /** Skills the job asks for that CareerForge confirmed, but the CV does not name. The applicant may add them. */
  proven: z.array(line(200)).max(25).default([]),
  style: z.enum(["ats", "modern", "bullet"]).default("ats"),
  /** Chosen by the applicant at the decision, written by the server from its own records. */
  website: line(200).default(""), proof: line(600).default("") }).strict();
export type TailoredCv = z.infer<typeof tailoredSchema>;

export const agentStateSchema = z.object({
  job: z.object({ id: z.string().max(100), title: line(200), company: line(200), demo: z.boolean(), applyUrl: z.string().max(2000).nullable() }).strict(),
  next: z.enum([...NODES, "end"]),
  match: z.object({ score: z.number(), label: z.string(), matched: z.array(z.string()), missing: z.array(z.string()) }).strict().nullable(),
  /** Why the agent stopped before writing, or null. */
  stopped: z.object({ code: z.enum(["closed", "applied", "empty_profile", "no_match", "low_match", "excluded"]), text: line(400) }).strict().nullable(),
  facts: z.array(factSchema).max(40),
  requirements: z.array(requirementSchema).max(10).default([]),
  draft: draftSchema.nullable(),
  tailored: tailoredSchema.nullable().default(null),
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
export const decideSchema = z.object({ jobId, decision: z.enum(["approve", "decline"]), headline: line(200).optional(), summary: line(3000).optional(), letter: line(6000).optional(), highlights: z.array(line(1000)).max(8).optional(), own: z.array(z.number().int().min(0).max(39)).max(40).optional(), back: z.array(line(200)).max(60).optional(), addPortfolio: z.boolean().default(false), addProof: z.boolean().default(false), style: z.enum(["ats", "modern", "bullet"]).optional(), confirmed: z.boolean().default(false) }).strict();
/** What the checks say about sentences the student wrote. A warning, never a block: it is their application. */
export const editWarningSchema = z.object({ issues: z.array(z.object({ text: z.string(), problem: z.string() })), meaningChecked: z.boolean() });
export type EditWarning = z.infer<typeof editWarningSchema>;
export const removeSchema = z.object({ jobId }).strict();

/** The CV as the student decided: their headline and summary, and their own line wherever they kept it, the skills they put back, and their proof. */
export function finalCv(tailored: TailoredCv, text: { headline: string; summary: string }, own: readonly number[] = tailored.own, extra: Pick<TailoredCv, "back" | "website" | "proof"> = tailored): CvData & { proof?: string } {
  const cv = structuredClone(tailored.cv);
  for (const at of own) {
    const change = tailored.changes[at];
    if (!change) continue;
    if (change.part === "projects") { if (cv.projects[change.index]) cv.projects[change.index].description = change.before; }
    else if (cv[change.part][change.index]) cv[change.part][change.index].bullets[change.line] = change.before;
  }
  const skills = [...cv.skills, ...extra.back.filter(skill => tailored.leftOut.includes(skill) || tailored.proven.includes(skill))];
  return { ...cv, skills, website: cv.website || extra.website, ...(extra.proof && { proof: extra.proof }), role: text.headline.trim() || cv.role, summary: text.summary.trim() || cv.summary };
}

/** What the applicant can add as proof: their live portfolio, and skills CareerForge confirmed. */
export type CvProof = { portfolio: string | null; skills: string[]; /** The page where an employer can check them, when it is on. */ page: string | null };
/** Only skills that stand on this CV, with the address where an employer can check them. */
export function proofLine(proof: CvProof, skills: readonly string[]): string {
  const shown = proof.skills.filter(skill => skills.some(own => own.trim().toLowerCase() === skill.trim().toLowerCase())).slice(0, 12);
  return shown.length && proof.page ? `Confirmed by CareerForge: ${shown.join(", ")}. Check it at ${proof.page}`.slice(0, 600) : "";
}
