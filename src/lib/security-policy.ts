import { createHash } from "node:crypto";
import { themeScript } from "./theme";

const themeHash = `'sha256-${createHash("sha256").update(themeScript).digest("base64")}'`;

/**
 * What a page may load and run. Only scripts that carry this visit's secret number (the nonce) run, together with what those
 * scripts load themselves. Text that somebody manages to smuggle into a page therefore never runs as code.
 * Styles stay open, because the pages set many of them in place and a style cannot run code.
 */
export function securityPolicy(nonce: string, { development = false, storage }: { development?: boolean; /** Where the private proof files are. */ storage?: string } = {}) {
  let files = "";
  try { files = storage ? ` ${new URL(storage).origin}` : ""; } catch { /* not configured: no outside pictures */ }
  return [
    "default-src 'self'",
    `script-src 'nonce-${nonce}' 'strict-dynamic' ${themeHash}${development ? " 'unsafe-eval'" : ""}`,
    "script-src-attr 'none'",
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob:${files}`,
    "font-src 'self' data:",
    `connect-src 'self'${development ? " ws: wss:" : ""}`,
    "frame-src 'none'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'"
  ].join("; ");
}
