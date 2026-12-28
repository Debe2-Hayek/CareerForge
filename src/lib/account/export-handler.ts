import { z } from "zod";
import { createAttemptLimit } from "./attempt-limit";
import { exportDocument } from "./export-document";
import { failure, isSameOrigin } from "./http";
import { safeFileName, zip, type ZipEntry } from "./zip";

const exportSchema = z.object({ data: z.record(z.string(), z.unknown()), files: z.array(z.object({ path: z.string(), name: z.string() })) });
export type ExportAccess = {
  userId: string;
  /** Throws when the data cannot be read. */ read: () => Promise<unknown>;
  /** Null when this file cannot be read. */ file: (path: string) => Promise<Uint8Array | null>;
};

const attempts = createAttemptLimit();
export const exportLimit = (userId: string) => attempts("export-data", userId, 5, 600_000);
const text = (value: string) => new TextEncoder().encode(value);

async function* contents(access: ExportAccess, data: Record<string, unknown>, files: { path: string; name: string }[], now: Date): AsyncGenerator<ZipEntry> {
  const names = files.map((file, index) => `${String(index + 1).padStart(2, "0")}-${safeFileName(file.name)}`);
  yield { name: "your-data.html", body: text(exportDocument(data, names, now)) };
  yield { name: "your-data.json", body: text(`${JSON.stringify({ made: now.toISOString(), ...data }, null, 2)}\n`) };
  const missing: string[] = [];
  for (const [index, { path }] of files.entries()) {
    const body = await access.file(path) ?? await access.file(path);
    if (body) yield { name: `proof/${names[index]}`, body };
    else missing.push(names[index]);
  }
  // The download never leaves a file out silently.
  if (missing.length) yield { name: "proof/NOT-INCLUDED.txt", body: text(`These files could not be read. Please download your data again later:\r\n${missing.join("\r\n")}\r\n`) };
}

export function exportHandler(authorize: () => Promise<ExportAccess | null>, limit: (userId: string) => number = exportLimit) {
  return async function GET(request: Request) {
    if (!isSameOrigin(request)) return failure("FORBIDDEN", "This request must come from CareerForge.", 403);
    try {
      const access = await authorize();
      if (!access) return failure("UNAUTHORIZED", "Please sign in again.", 401);
      const wait = limit(access.userId);
      if (wait) {
        const response = failure("RATE_LIMITED", "You just downloaded it a few times. Please wait a few minutes.", 429);
        response.headers.set("Retry-After", String(wait));
        return response;
      }
      const { data, files } = exportSchema.parse(await access.read());
      const now = new Date();
      const chunks = zip(contents(access, data, files, now), now);
      const body = new ReadableStream<Uint8Array>({
        async pull(controller) {
          const { done, value } = await chunks.next();
          if (done) controller.close(); else controller.enqueue(value);
        },
        async cancel() { await chunks.return(undefined); }
      });
      return new Response(body, { headers: {
        "Content-Type": "application/zip", "Content-Disposition": `attachment; filename="careerforge-data-${now.toISOString().slice(0, 10)}.zip"`,
        "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff", Vary: "Cookie, Authorization"
      } });
    } catch { return failure("EXPORT_UNAVAILABLE", "Your data could not be prepared right now. Please try again.", 503); }
  };
}
