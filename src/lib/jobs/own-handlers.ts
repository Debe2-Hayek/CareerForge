import { failure, isSameOrigin, json } from "../account/http";
import { privateWriteLimit } from "../account/attempt-limit";
import { readBoundedJson } from "../account/request-body";
import { AiLimitError, runAi, type AiRunStore } from "../ai/runner";
import type { AiProvider } from "../ai/provider";
import { tidyText } from "../ai/document-text";
import { EVIDENCE_MAX_BYTES, evidenceType } from "../claims/model";
import { onlyLink, OWN_TEXT_MAX, OWN_TEXT_MIN, ownJobId, ownJobSchema, type OwnJob, type ReadJob } from "./own";
import { aiJobSchema, JOB_READ_PROMPT, jobReadPrompt, readJob, type KnownFields } from "./read-job";
import type { LinkedJob } from "./read-link";

export class OwnJobError extends Error { constructor(public code: "FULL" | "GONE") { super(code); } }
export type OwnJobAccess = {
  userId: string; runs: AiRunStore;
  /** Lets the matching functions know the skills admins added. */ prepare(): Promise<unknown>;
  /** The same job in My jobs, or in the catalogue. */ same(job: OwnJob): Promise<ReadJob["same"]>;
  save(id: string | null, job: OwnJob): Promise<string>;
};
type Authorize = () => Promise<OwnJobAccess | null>;
type Tools = { provider: () => AiProvider | null; link(url: string): Promise<LinkedJob | null>; picture(bytes: Uint8Array, mime: string): Promise<string>; limit?: typeof privateWriteLimit; today?: () => string };
const MULTIPART_MAX = EVIDENCE_MAX_BYTES + 64 * 1024;

async function enter(request: Request, authorize: Authorize, limit: typeof privateWriteLimit): Promise<OwnJobAccess | Response> {
  if (!isSameOrigin(request)) return failure("FORBIDDEN", "This request must come from CareerForge.", 403);
  let access: OwnJobAccess | null;
  try { access = await authorize(); } catch { return failure("AUTH_UNAVAILABLE", "Your session could not be verified. Please try again.", 503); }
  if (!access) return failure("UNAUTHORIZED", "Sign in to add a job.", 401);
  const wait = limit("tracker", access.userId);
  if (!wait) return access;
  const response = failure("RATE_LIMITED", "Too many changes. Please wait a minute.", 429);
  response.headers.set("Retry-After", String(wait));
  return response;
}

/** POST /api/v1/jobs/read: text, a link or a picture of a job in; the fields of the form out. Nothing is saved. */
export function readJobHandler(authorize: Authorize, { provider, link, picture, limit = privateWriteLimit, today = () => new Date().toISOString().slice(0, 10) }: Tools) {
  return async function POST(request: Request) {
    const upload = /^multipart\/form-data;/i.test(request.headers.get("content-type") ?? ""), length = request.headers.get("content-length");
    if (upload && (!length || !/^\d+$/.test(length) || Number(length) > MULTIPART_MAX)) { void request.body?.cancel().catch(() => {}); return failure("TOO_LARGE", "Choose a picture or PDF smaller than 4 MB.", 400); }
    const access = await enter(request, authorize, limit);
    if (access instanceof Response) return access;

    let text = "", known: KnownFields | undefined, pasted: string | undefined, shortened = false;
    if (upload) {
      let file: unknown;
      try { file = (await request.formData()).get("file"); } catch { return failure("INVALID_INPUT", "The picture could not be read. Please try again.", 400); }
      if (!(file instanceof File) || !file.size || file.size > EVIDENCE_MAX_BYTES) return failure("INVALID_INPUT", "Choose a picture or PDF smaller than 4 MB.", 400);
      const bytes = new Uint8Array(await file.arrayBuffer()), type = evidenceType(bytes);
      if (!type) return failure("UNSUPPORTED_FILE", "Choose a picture (PNG or JPG) or a PDF.", 400);
      try { text = await picture(bytes, type.mime); } catch { return failure("PICTURE_UNREADABLE", "We could not read this picture. Try a sharper one, or type the text.", 422); }
      if (text.replace(/\s/g, "").length < OWN_TEXT_MIN) return failure("PICTURE_UNREADABLE", "We found almost no text in it. Try a sharper picture, or type the text.", 422);
      text = text.slice(0, OWN_TEXT_MAX);
    } else {
      const body = await readBoundedJson(request, 200_000) as { text?: unknown } | null;
      if (typeof body?.text !== "string" || Object.keys(body).length !== 1) return failure("INVALID_INPUT", "Paste the text of the job first.", 400);
      const url = onlyLink(body.text);
      if (url) {
        let found: LinkedJob | null = null;
        try { found = await link(url); } catch { /* The board did not answer, or the job is gone: the text works for every site. */ }
        if (!found) return failure("LINK_UNREADABLE", "We can't open this page for you. Open it, copy the whole text of the job, and paste it under the link.", 422);
        text = found.text; known = found.known;
      } else {
        shortened = body.text.length > OWN_TEXT_MAX;
        text = tidyText(body.text);
        // A link alone on the first line is where the job was found. It goes into its own field, not into the text.
        pasted = onlyLink(text.split("\n", 1)[0]) ?? undefined;
        if (pasted) text = text.slice(text.indexOf("\n") + 1);
        if (text.length < OWN_TEXT_MIN) return failure("TOO_SHORT", "That is very short. Paste the whole text of the job.", 400);
      }
    }

    await access.prepare().catch(() => null);
    const day = today(), ai = provider();
    let answer = null;
    if (ai) try {
      const run = await runAi(access.runs, ai, { feature: "job_read", promptVersion: JOB_READ_PROMPT, schema: aiJobSchema, ...jobReadPrompt(text, day), cacheKey: [day, text] });
      answer = run.value;
    } catch (error) {
      // The fixed rules still read it; the page says that the person should look closer.
      if (!(error instanceof AiLimitError)) console.error("job_read", error instanceof Error ? error.name : "failed");
    }
    const read = readJob(answer, { text, known, link: pasted, today: day, picture: upload, shortened });
    return json({ ...read, same: await access.same(read.job).catch(() => null) } satisfies ReadJob);
  };
}

/** POST /api/v1/jobs/own and PUT /api/v1/jobs/own/{id}: adds a job of one's own, puts a removed one back, or edits it. */
export function ownJobHandlers(authorize: Authorize, limit = privateWriteLimit) {
  async function write(request: Request, id: string | null, edit: boolean) {
    const access = await enter(request, authorize, limit);
    if (access instanceof Response) return access;
    const body = await readBoundedJson(request, 100_000) as { id?: unknown; job?: unknown } | null;
    const back = body?.id === undefined ? null : ownJobId.safeParse(body.id), job = ownJobSchema.safeParse(body?.job);
    if (id !== null && !ownJobId.safeParse(id).success || back && (edit || !back.success)) return failure("INVALID_INPUT", "This job could not be found.", 400);
    if (!job.success) return json({ error: { code: "INVALID_INPUT", message: "Check the marked fields.", fields: Object.fromEntries(job.error.issues.map(issue => [String(issue.path[0] ?? ""), issue.message])) } }, 400);
    try { return json({ id: await access.save(id ?? back?.data ?? null, job.data) }, edit ? 200 : 201); }
    catch (error) {
      if (error instanceof OwnJobError) return error.code === "FULL" ? failure("FULL", "You have 200 jobs of your own. Remove one you don't need first.", 409) : failure("NOT_FOUND", "This job is not here any more.", 404);
      return failure("UNAVAILABLE", "The job could not be saved. Please try again.", 503);
    }
  }
  return { POST: (request: Request) => write(request, null, false), PUT: (request: Request, id: string) => write(request, id, true) };
}
