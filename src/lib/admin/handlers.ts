import { failure, isSameOrigin, json } from "../account/http";
import { privateWriteLimit } from "../account/attempt-limit";
import { readBoundedJson } from "../account/request-body";
import { jobFieldsSchema, type JobFields } from "./jobs";
import { sourceSchema, type JobSource, type Tier } from "./sources";
import type { LogEntry } from "./log";
import type { Statistics } from "./statistics";

export class AdminError extends Error { constructor(public code: string, message: string, public status: number) { super(message); } }
export type AdminAccess = {
  userId: string;
  saveJob(id: string | null, fields: JobFields): Promise<string>;
  hideJob(id: string, hidden: boolean): Promise<void>;
  deleteJob(id: string): Promise<void>;
  sources(): Promise<JobSource[]>;
  saveSource(source: string, enabled: boolean, tier: Tier): Promise<void>;
  statistics(): Promise<Statistics>;
  log(area: string | null, before: number | null, limit: number): Promise<LogEntry[]>;
};
const jobId = /^[a-zA-Z0-9_-]{1,100}$/;

/** What every admin endpoint checks first: this site, an admin, and not too many changes. */
export function adminGuard<Access extends { userId: string }>(authorize: () => Promise<Access | null>, limit: typeof privateWriteLimit) {
  return async function guarded(request: Request, writes: boolean, work: (access: Access) => Promise<Response>) {
    if (writes && !isSameOrigin(request)) return failure("FORBIDDEN", "This request must come from CareerForge.", 403);
    let access: Access | null;
    try { access = await authorize(); } catch { return failure("AUTH_UNAVAILABLE", "Your session could not be verified. Please try again.", 503); }
    // The same answer for visitors and students: an admin address says nothing about itself.
    if (!access) return failure("FORBIDDEN", "Admins only.", 403);
    if (writes && limit("admin", access.userId)) return failure("RATE_LIMITED", "Too many changes at once. Please wait a moment.", 429);
    try { return await work(access); }
    catch (error) { return error instanceof AdminError ? failure(error.code, error.message, error.status) : failure("ADMIN_UNAVAILABLE", "This could not be done. Please try again.", 503); }
  }
}

/** Every admin endpoint: the role is checked here, and again by the database function that does the work. */
export function adminHandlers(authorize: () => Promise<AdminAccess | null>, limit: typeof privateWriteLimit = privateWriteLimit) {
  const guarded = adminGuard(authorize, limit);
  const save = (request: Request, id: string | null) => guarded(request, true, async access => {
    const input = jobFieldsSchema.safeParse(await readBoundedJson(request, 24000));
    if (!input.success) return failure("INVALID_INPUT", input.error.issues[0]?.message ?? "Check the fields.", 400);
    return json({ id: await access.saveJob(id, input.data) }, id ? 200 : 201);
  });
  const missing = () => failure("NOT_FOUND", "This job no longer exists.", 404);
  return {
    createJob: (request: Request) => save(request, null),
    updateJob: (request: Request, id: string) => jobId.test(id) ? save(request, id) : Promise.resolve(missing()),
    /** { hidden: true | false } */
    hideJob: (request: Request, id: string) => guarded(request, true, async access => {
      const body = await readBoundedJson(request, 200) as { hidden?: unknown } | null;
      if (!jobId.test(id)) return missing();
      if (typeof body?.hidden !== "boolean") return failure("INVALID_INPUT", "Say whether to hide or show it.", 400);
      await access.hideJob(id, body.hidden);
      return json({ ok: true });
    }),
    deleteJob: (request: Request, id: string) => guarded(request, true, async access => { if (!jobId.test(id)) return missing(); await access.deleteJob(id); return json({ ok: true }); }),
    readSources: (request: Request) => guarded(request, false, async access => json({ sources: await access.sources() })),
    saveSource: (request: Request) => guarded(request, true, async access => {
      const input = sourceSchema.safeParse(await readBoundedJson(request, 400));
      if (!input.success) return failure("INVALID_INPUT", input.error.issues[0]?.message ?? "Check the source.", 400);
      await access.saveSource(input.data.source, input.data.enabled, input.data.tier);
      return json({ ok: true });
    }),
    readStatistics: (request: Request) => guarded(request, false, async access => json(await access.statistics())),
    readLog: (request: Request) => guarded(request, false, async access => {
      const query = new URL(request.url).searchParams, area = query.get("area"), before = Number(query.get("before"));
      return json({ entries: await access.log(area && /^[a-z]{1,20}$/.test(area) ? area : null, Number.isSafeInteger(before) && before > 0 ? before : null, 40) });
    })
  };
}
