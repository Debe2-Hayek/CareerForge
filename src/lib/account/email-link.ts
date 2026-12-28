import { z } from "zod";

/** The part after "#" in our emails, for example "#signup.<token>". Browsers never send it to a server, so it stays out of logs. */
export const emailLinkSchema = z.object({ kind: z.enum(["signup", "recovery"]), token: z.string().regex(/^[A-Za-z0-9_-]{20,200}$/) }).strict();
export type EmailLink = z.infer<typeof emailLinkSchema>;

export function parseEmailLink(hash: string): EmailLink | null {
  const [kind, token, ...rest] = hash.replace(/^#/, "").split(".");
  const parsed = emailLinkSchema.safeParse({ kind, token });
  return parsed.success && !rest.length ? parsed.data : null;
}
