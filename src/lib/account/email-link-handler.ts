import { emailLinkSchema, type EmailLink } from "./email-link";
import { failure, isSameOrigin, json } from "./http";
import { readBoundedJson } from "./request-body";

type Verify = (link: EmailLink) => Promise<{ error: { status?: number; code?: string } | null }>;

/** Uses up the one-time token from an email. Works in any browser, unlike the older /auth/callback links. */
export function emailLinkHandler(verify: Verify) {
  return async (request: Request) => {
    if (!isSameOrigin(request)) return failure("FORBIDDEN", "This request must come from CareerForge.", 403);
    try {
      const parsed = emailLinkSchema.safeParse(await readBoundedJson(request, 1024));
      if (!parsed.success) return failure("INVALID_LINK", "This link is incomplete. Open the newest email again.", 400);
      const { error } = await verify(parsed.data);
      if (error?.status === 429) return failure("RATE_LIMITED", "Too many attempts. Wait a minute and try again.", 429);
      if (error && (error.status ?? 500) >= 500) return failure("AUTH_UNAVAILABLE", "This is temporarily unavailable. Please try again.", 503);
      if (error) return failure("LINK_USED", "This link has expired or was already used.", 400);
      return json({ next: parsed.data.kind === "recovery" ? "/reset-password" : "/login?confirmation=done" });
    } catch { return failure("AUTH_UNAVAILABLE", "This is temporarily unavailable. Please try again.", 503); }
  };
}
