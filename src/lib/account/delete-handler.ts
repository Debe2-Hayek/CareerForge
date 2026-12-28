import { z } from "zod";
import { createAttemptLimit } from "./attempt-limit";
import { DELETE_WORD } from "./delete-word";
import { failure, isSameOrigin, json } from "./http";
import { readBoundedJson } from "./request-body";
import { PASSWORD_MAX_LENGTH } from "./password-policy";


const inputSchema = z.object({ password: z.string().min(1).max(PASSWORD_MAX_LENGTH), confirm: z.literal(DELETE_WORD) }).strict();
const beginSchema = z.discriminatedUnion("status", [
  z.object({ status: z.literal("ready"), files: z.array(z.string()) }),
  z.object({ status: z.literal("admin") }), z.object({ status: z.literal("password") })
]);
const finishSchema = z.object({ status: z.enum(["deleted", "files", "admin", "password"]) });

/** The steps that act with the freshly checked password. Every method throws when the service does not answer. */
export type DeletionSession = {
  begin: () => Promise<unknown>;
  removeFiles: (paths: string[]) => Promise<void>;
  finish: () => Promise<unknown>;
  /** Ends the short session this request opened. */ close: () => Promise<void>;
};
export type DeletionAccess = {
  userId: string;
  /** Null when the password is wrong. */ confirmPassword: (password: string) => Promise<DeletionSession | null>;
  /** Clears the sign-in cookies of this browser. */ forget: () => Promise<void>;
};

const attempts = createAttemptLimit();
export const deletionLimit = (userId: string) => attempts("delete-account", userId, 5, 600_000);
/** Files come in batches of 500; the rounds also catch one uploaded in another tab meanwhile. */
const ROUNDS = 5;

export function deleteAccountHandler(authorize: () => Promise<DeletionAccess | null>, limit: (userId: string) => number = deletionLimit) {
  return async function POST(request: Request) {
    if (!isSameOrigin(request)) return failure("FORBIDDEN", "This request must come from CareerForge.", 403);
    let started = false;
    try {
      const access = await authorize();
      if (!access) return failure("UNAUTHORIZED", "Please sign in again.", 401);
      const parsed = inputSchema.safeParse(await readBoundedJson(request, 2048));
      if (!parsed.success) return failure("INVALID_INPUT", `Enter your password and type ${DELETE_WORD}.`, 400);
      const wait = limit(access.userId);
      if (wait) {
        const response = failure("RATE_LIMITED", "Too many attempts. Please wait a few minutes and try again.", 429);
        response.headers.set("Retry-After", String(wait));
        return response;
      }
      const session = await access.confirmPassword(parsed.data.password);
      if (!session) return failure("WRONG_PASSWORD", "That password is not right. Nothing was deleted.", 403);
      try {
        for (let round = 0; round < ROUNDS; round++) {
          const begun = beginSchema.parse(await session.begin());
          if (begun.status === "admin") return failure("ADMIN_ACCOUNT", "Administrator accounts cannot be deleted here.", 409);
          if (begun.status === "password") throw new Error("Password check was not accepted");
          started = true;
          if (begun.files.length) await session.removeFiles(begun.files);
          const { status } = finishSchema.parse(await session.finish());
          if (status === "files") continue;
          if (status !== "deleted") throw new Error("Deletion was refused");
          // The account is gone; a problem clearing cookies must not be reported as a failed deletion.
          await access.forget().catch(() => undefined);
          return json({ deleted: true });
        }
        throw new Error("Files remain");
      } finally { await session.close().catch(() => undefined); }
    } catch {
      return started
        ? failure("DELETE_INCOMPLETE", "We could not finish. Your proof files may already be gone, but your account is still here. Please try again.", 503)
        : failure("DELETE_UNAVAILABLE", "Deleting is temporarily unavailable. Nothing was deleted. Please try again.", 503);
    }
  };
}
