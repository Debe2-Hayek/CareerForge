import { aiProvider } from "@/lib/ai/server";
import { readJobHandler } from "@/lib/jobs/own-handlers";
import { authorizeOwnJobs } from "@/lib/jobs/own-server";
import { readLink } from "@/lib/jobs/read-link";

// A picture is read on this server; the first one on a new instance also loads the language data.
export const runtime = "nodejs";
export const maxDuration = 60;
export const POST = readJobHandler(authorizeOwnJobs, { provider: aiProvider, link: url => readLink(url), picture: async (bytes, mime) => (await (await import("@/lib/claims/document-reader")).readProof(bytes, mime)).text });
