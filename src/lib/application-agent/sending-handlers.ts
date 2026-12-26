import { privateWriteLimit } from "@/lib/account/attempt-limit";
import { failure, isSameOrigin, json } from "@/lib/account/http";
import { readBoundedJson } from "@/lib/account/request-body";
import { blockedReasons, readAnswers, rulesSchema, sendSchema, withdrawSchema, type AgentRules, type Answer, type BlockedReason, type FormField, type Submission } from "./sending";

export type SendAccess = {
  userId: string;
  form(jobId: string): Promise<FormField[] | null>;
  /** Checks every rule now and reserves one submission, or says why not. */
  begin(jobId: string, answers: Answer[]): Promise<{ status: "ready"; id: string } | { status: "sent" } | { status: "blocked"; reason: BlockedReason }>;
  /** Hands it to the employer. May fail or time out; asking twice is safe. */
  deliver(id: string): Promise<void>;
  /** Records what the employer's inbox says, which may differ from what we believe. */
  finish(id: string, error: string | null): Promise<void>;
  submission(jobId: string): Promise<Submission | null>;
  withdraw(jobId: string): Promise<boolean>;
  saveRules(rules: AgentRules): Promise<void>;
};

/** /api/v1/application-agent/send (POST, DELETE) and /rules (PUT). Never retries by itself. */
export function sendingHandlers(authorize: (request: Request) => Promise<SendAccess | null>) {
  async function open(request: Request) {
    if (!isSameOrigin(request)) return failure("FORBIDDEN", "This request must come from CareerForge.", 403);
    let access: SendAccess | null;
    try { access = await authorize(request); } catch { return failure("AUTH_UNAVAILABLE", "Your session could not be verified. Please try again.", 503); }
    if (!access) return failure("UNAUTHORIZED", "Sign in to use the Application agent.", 401);
    return privateWriteLimit("tracker", access.userId) ? failure("RATE_LIMITED", "Too many requests. Wait a minute and try again.", 429) : access;
  }

  async function POST(request: Request) {
    const access = await open(request);
    if (access instanceof Response) return access;
    const input = sendSchema.safeParse(await readBoundedJson(request, 32768));
    if (!input.success) return failure("INVALID_INPUT", "Check your answers and try again.", 400);
    const { jobId } = input.data;
    try {
      const fields = await access.form(jobId);
      if (!fields) return failure("NOT_FOUND", "This job is no longer available.", 404);
      const read = readAnswers(fields, input.data.answers);
      if ("problem" in read) return failure("INVALID_INPUT", read.problem, 400);
      const begun = await access.begin(jobId, read.answers);
      if (begun.status === "blocked") return failure(begun.reason.toUpperCase(), blockedReasons[begun.reason], 409);
      if (begun.status === "ready") {
        const error = await access.deliver(begun.id).then(() => null, () => "The employer system did not answer.");
        await access.finish(begun.id, error);
      }
      return json({ submission: await access.submission(jobId) });
    } catch { return failure("SEND_UNKNOWN", "We could not confirm the result. Try again in half a minute: the same application can never arrive twice.", 503); }
  }

  async function DELETE(request: Request) {
    const access = await open(request);
    if (access instanceof Response) return access;
    const input = withdrawSchema.safeParse(await readBoundedJson(request, 1024));
    if (!input.success) return failure("INVALID_INPUT", "Choose a job.", 400);
    try {
      if (!await access.withdraw(input.data.jobId)) return failure("NOT_FOUND", "There is no sent application to withdraw.", 404);
      return json({ submission: await access.submission(input.data.jobId) });
    } catch { return failure("AGENT_UNAVAILABLE", "This could not be withdrawn. Please try again.", 503); }
  }

  async function PUT(request: Request) {
    const access = await open(request);
    if (access instanceof Response) return access;
    const input = rulesSchema.safeParse(await readBoundedJson(request, 16384));
    if (!input.success) return failure("INVALID_INPUT", "Check your rules: 1 to 20 a day, a match from 0 to 100, and up to 50 companies.", 400);
    try { await access.saveRules(input.data); return json({ rules: input.data }); }
    catch { return failure("AGENT_UNAVAILABLE", "Your rules could not be saved. Please try again.", 503); }
  }
  return { POST, DELETE, PUT };
}
