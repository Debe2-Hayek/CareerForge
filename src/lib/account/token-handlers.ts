import { z } from "zod";
import { createAttemptLimit, credentialLimit } from "./attempt-limit";
import { failure, isSameOrigin, json } from "./http";
import { readBoundedJson } from "./request-body";
import { loginCredentialsSchema } from "./schemas";

const inputSchema = z.discriminatedUnion("grant", [
  loginCredentialsSchema.extend({ grant: z.literal("password") }).strict(),
  z.object({ grant: z.literal("refresh"), refreshToken: z.string().regex(/^[\w.-]{8,1024}$/) }).strict()
]);

/** What the phone keeps in its secure storage. `expiresAt` is in seconds, as in the token itself. */
export type TokenSession = { accessToken: string; refreshToken: string; expiresAt: number; email: string };
type TokenResult = { session: TokenSession | null; error: { status?: number; code?: string } | null };
export type TokenProvider = {
  password: (email: string, password: string) => Promise<TokenResult>;
  refresh: (refreshToken: string) => Promise<TokenResult>;
};

const attempts = createAttemptLimit();
const refreshLimit = (address: string) => attempts("token-refresh", address, 60, 60_000);
/** Browsers always send one of these two with such a request; an app's own network code sends neither. */
const fromBrowser = (request: Request) => request.headers.has("origin") || request.headers.has("sec-fetch-site");

/**
 * Sign-in for the phone app. The website keeps its session in a cookie that page code cannot read,
 * so this route refuses browsers: a page must never be able to hold a token.
 */
export function tokenHandler(provider: () => TokenProvider, limits = { password: (email: string) => credentialLimit("login", email), refresh: refreshLimit }) {
  return async function POST(request: Request) {
    if (fromBrowser(request) || !isSameOrigin(request)) return failure("FORBIDDEN", "Token sign-in is only for the CareerForge app.", 403);
    try {
      const parsed = inputSchema.safeParse(await readBoundedJson(request, 2048));
      if (!parsed.success) return failure("INVALID_INPUT", "Enter a valid email and password.", 400);
      const input = parsed.data;
      const wait = input.grant === "password" ? limits.password(input.email) : limits.refresh(request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "unknown");
      if (wait) {
        const response = failure("RATE_LIMITED", "Too many attempts. Please wait before trying again.", 429);
        response.headers.set("Retry-After", String(wait));
        return response;
      }
      const { session, error } = input.grant === "password" ? await provider().password(input.email, input.password) : await provider().refresh(input.refreshToken);
      if (session && !error) return json({ session });
      if (error?.status === 429) return failure("RATE_LIMITED", "Too many attempts. Please wait before trying again.", 429);
      // Only a clear refusal may sign somebody out of the app. Anything else is "try again".
      if (!error?.status || error.status === 408 || error.status >= 500) return failure("AUTH_UNAVAILABLE", "Authentication is temporarily unavailable. Please try again.", 503);
      if (input.grant === "refresh") return failure("SESSION_ENDED", "Please sign in again.", 401);
      if (error.code === "email_not_confirmed") return failure("EMAIL_NOT_CONFIRMED", "Confirm your email using the newest link, then sign in.", 403);
      return failure("INVALID_CREDENTIALS", "The email or password is incorrect.", 401);
    } catch { return failure("AUTH_UNAVAILABLE", "Authentication is temporarily unavailable. Please try again.", 503); }
  };
}
