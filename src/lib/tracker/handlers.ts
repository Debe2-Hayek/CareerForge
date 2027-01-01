import { failure, isSameOrigin, json } from "@/lib/account/http";
import { readBoundedJson } from "@/lib/account/request-body";
import { privateWriteLimit } from "@/lib/account/attempt-limit";
import { filtersSchema, preferencesSchema, type JobFilters, type JobPage, type JobPreferences } from "@/lib/jobs/search";
import { bearerToken } from "@/lib/supabase/bearer";
import { jobIdSchema, revisionSchema, saveSchema, statusSchema, type CatalogJob, type TrackerEntry } from "./schemas";

export class TrackerError extends Error {
  constructor(public code: string, message: string, public status: number) { super(message); }
}
export type TrackerAccess = {
  userId: string;
  /** One page of current listings, best matches for this person first. */
  jobs: (filters: JobFilters) => Promise<JobPage>;
  savePreferences?: (preferences: JobPreferences) => Promise<void>;
  /** One job by id, as the catalogue shows it (RLS still applies). */
  job?: (id: string) => Promise<CatalogJob | null>;
  list: () => Promise<TrackerEntry[]>;
  save: (id: string) => Promise<{ application: TrackerEntry; created: boolean }>;
  update: (id: string, revision: string, status: TrackerEntry["status"]) => Promise<TrackerEntry>;
  remove: (id: string, revision: string) => Promise<void>;
};
/** `guest` answers a job search without an account; everything else needs one. */
export function trackerHandlers(authorize: () => Promise<TrackerAccess | null>, limit = privateWriteLimit, guest?: (filters: JobFilters, request: Request) => Promise<JobPage | null>) {
  function limited(access: TrackerAccess) {
    const wait = limit("tracker", access.userId);
    if (!wait) return null;
    const response = failure("RATE_LIMITED", "Too many opportunity updates. Please wait and retry.", 429);
    response.headers.set("Retry-After", String(wait));
    return response;
  }
  async function run(request: Request, action: (access: TrackerAccess) => Promise<Response>) {
    if (request.method !== "GET" && !isSameOrigin(request)) return failure("FORBIDDEN", "This request must come from CareerForge.", 403);
    try {
      const access = await authorize();
      if (!access) return failure("UNAUTHORIZED", "Sign in to access your saved opportunities.", 401);
      return await action(access);
    } catch (error) {
      if (error instanceof TrackerError) return failure(error.code, error.message, error.status);
      return failure("TRACKER_UNAVAILABLE", "Your opportunities could not be synchronized. Please retry.", 503);
    }
  }
  async function body(request: Request) {
    return readBoundedJson(request, 2048);
  }
  const invalid = () => failure("INVALID_INPUT", "Check the opportunity, status and revision, then try again.", 400);
  return {
    async jobs(request: Request) {
      const parsed = filtersSchema.safeParse(Object.fromEntries(new URL(request.url).searchParams));
      if (!parsed.success) return invalid();
      try {
        const access = await authorize();
        if (access) return json(await access.jobs(parsed.data));
        // An app whose token ran out must hear it, not silently get a visitor's list without matches.
        if (!guest || bearerToken(request.headers.get("authorization")) !== undefined) return failure("UNAUTHORIZED", "Sign in to access your saved opportunities.", 401);
        const page = await guest(parsed.data, request);
        return page ? json(page) : failure("RATE_LIMITED", "Too many searches. Please wait a minute.", 429);
      } catch { return failure("TRACKER_UNAVAILABLE", "The jobs could not be loaded. Please retry.", 503); }
    },
    preferences: (request: Request) => run(request, async access => {
      const parsed = preferencesSchema.safeParse(await body(request));
      if (!parsed.success || !access.savePreferences) return failure("INVALID_INPUT", "Check your choices and try again.", 400);
      const denied = limited(access);
      if (denied) return denied;
      await access.savePreferences(parsed.data);
      return json({ preferences: parsed.data });
    }),
    job: (request: Request, id: string) => run(request, async access => {
      if (!jobIdSchema.safeParse(id).success || new URL(request.url).search) return invalid();
      const job = await access.job?.(id);
      return job ? json({ job }) : failure("NOT_FOUND", "This opportunity is no longer available.", 404);
    }),
    GET: (request: Request) => run(request, async access => {
      if (new URL(request.url).search) return invalid();
      return json({ applications: await access.list() });
    }),
    POST: (request: Request) => run(request, async access => {
      const parsed = saveSchema.safeParse(await body(request));
      if (!parsed.success) return invalid();
      const denied = limited(access);
      if (denied) return denied;
      const result = await access.save(parsed.data.jobId);
      return json({ application: result.application }, result.created ? 201 : 200);
    }),
    PATCH: (request: Request, id: string) => run(request, async access => {
      const parsed = statusSchema.safeParse(await body(request));
      if (!jobIdSchema.safeParse(id).success || !parsed.success) return invalid();
      const denied = limited(access);
      if (denied) return denied;
      return json({ application: await access.update(id, parsed.data.revision, parsed.data.status) });
    }),
    DELETE: (request: Request, id: string) => run(request, async access => {
      const parsed = revisionSchema.safeParse(await body(request));
      if (!jobIdSchema.safeParse(id).success || !parsed.success) return invalid();
      const denied = limited(access);
      if (denied) return denied;
      await access.remove(id, parsed.data.revision);
      return new Response(null, { status: 204, headers: { "Cache-Control": "no-store", Vary: "Cookie, Authorization" } });
    })
  };
}
