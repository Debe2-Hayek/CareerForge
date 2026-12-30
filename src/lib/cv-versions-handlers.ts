import { failure, isSameOrigin, json } from "./account/http";
import { readBoundedJson } from "./account/request-body";
import { privateWriteLimit } from "./account/attempt-limit";
import type { BuilderState } from "./portfolio-site";
import { versionWriteSchema, type CvVersionList } from "./cv-versions";

export type CvVersionAccess = {
  userId: string;
  list: () => Promise<CvVersionList>;
  open: (id: string) => Promise<BuilderState | null>;
  /** Without an id, the CV as it is now is kept under this name. */
  name: (id: string | null, name: string) => Promise<boolean>;
  restore: (id: string, revision: string) => Promise<"restored" | "conflict" | "missing">;
  remove: (id: string) => Promise<boolean>;
};

export function cvVersionHandlers(authorize: () => Promise<CvVersionAccess | null>, limit = privateWriteLimit) {
  const unavailable = () => failure("VERSIONS_UNAVAILABLE", "Your CV versions could not be reached. Nothing was changed. Please try again.", 503);
  const signedOut = () => failure("UNAUTHORIZED", "Sign in to see your CV versions.", 401);
  const missing = () => failure("NOT_FOUND", "This version is no longer there. Reload the page to see the current list.", 404);
  return {
    async GET() {
      try {
        const access = await authorize();
        return access ? json(await access.list()) : signedOut();
      } catch { return unavailable(); }
    },
    async POST(request: Request) {
      if (!isSameOrigin(request)) return failure("FORBIDDEN", "This request must come from CareerForge.", 403);
      try {
        const access = await authorize();
        if (!access) return signedOut();
        const input = versionWriteSchema.safeParse(await readBoundedJson(request, 2000));
        if (!input.success) return failure("INVALID_INPUT", "Use a name of 1 to 80 characters.", 400);
        const wait = limit("site", access.userId);
        if (wait) {
          const response = failure("RATE_LIMITED", "Too many changes in a short time. Wait a moment and try again.", 429);
          response.headers.set("Retry-After", String(wait));
          return response;
        }
        const write = input.data;
        if (write.action === "restore") {
          const result = await access.restore(write.id, write.revision);
          if (result === "conflict") return failure("CONFLICT", "Your CV changed in another tab or device. Reload the page, then restore again.", 409);
          if (result === "missing") return missing();
        } else if (!(write.action === "keep" ? await access.name(null, write.name) : write.action === "rename" ? await access.name(write.id, write.name) : await access.remove(write.id))) {
          return write.action === "keep" ? failure("NO_CV", "Create your CV first, then keep a version of it.", 404) : missing();
        }
        return json(await access.list());
      } catch { return unavailable(); }
    }
  };
}
