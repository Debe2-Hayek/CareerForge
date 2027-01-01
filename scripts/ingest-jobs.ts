// Imports live listings from the configured permitted sources into the
// database named by DATABASE_URL (server-side administration credentials).
// Usage: npm run jobs:ingest              (fetch + write)
//        npm run jobs:ingest -- --dry-run (fetch + validate only, no writes)
// The scheduled refresh (.github/workflows/jobs-refresh.yml) runs the same command with a login that can only import jobs.
import { loadEnvConfig } from "@next/env";
import { readFileSync } from "node:fs";
import pg from "pg";
import { loadEmbeddings } from "../src/lib/assistant/embeddings";
import { fieldOf } from "../src/lib/jobs/fields";
import { collectLiveJobs, readAddedSkills, readJoobleKeys, readTooRecently, writeLiveJobs } from "../src/lib/jobs/ingest";

/** Supabase signs its database servers with its own certificate, so the usual list of authorities does not know it. */
function connection(connectionString: string) {
  const url = new URL(connectionString);
  if (!/\.supabase\.(co|com)$/.test(url.hostname)) return { connectionString };
  // A setting in the address would replace the one below.
  for (const name of [...url.searchParams.keys()].filter(name => name.startsWith("ssl"))) url.searchParams.delete(name);
  return { connectionString: url.toString(), ssl: { ca: readFileSync(new URL("./supabase-root-2021.crt", import.meta.url), "utf8"), rejectUnauthorized: true } };
}

async function main() {
  loadEnvConfig(process.cwd());
  const dryRun = process.argv.includes("--dry-run");
  const key = process.env.HIMALAYAS_API_KEY?.trim() || undefined;
  if (!key) console.warn("HIMALAYAS_API_KEY is not set; using Himalayas' lower anonymous limits.");

  const connectionString = process.env.DATABASE_URL ?? process.env.DIRECT_URL;
  if (!connectionString && !dryRun) { console.error("DATABASE_URL is required to write listings."); process.exitCode = 1; return; }
  const connect = () => new pg.Client({ ...connection(connectionString!), connectionTimeoutMillis: 15_000, statement_timeout: 60_000 });
  // A first, short connection: it also shows a wrong database login before two minutes of reading.
  let skip: Awaited<ReturnType<typeof readTooRecently>> = new Set();
  if (connectionString) {
    const first = connect();
    try { await first.connect(); skip = await readTooRecently(first); console.log(`Skills added by admins: ${await readAddedSkills(first)}`); }
    catch (error) { console.error("The database could not be read:", error instanceof Error && "code" in error ? (error as { code: unknown }).code : "check the connection"); process.exitCode = 1; return; }
    finally { await first.end().catch(() => {}); }
  }
  if (skip.size) console.log(`Left out, because they were read a short time ago: ${[...skip].join(", ")}`);
  const results = await collectLiveJobs({ himalayasKey: key, joobleKeys: readJoobleKeys(process.env.JOOBLE_KEYS), skip });
  const client = connectionString ? connect() : null;
  try {
    if (client) {
      await client.connect();
    }
    for (const result of results) {
      const regions = result.jobs.reduce<Record<string, number>>((counts, job) => ({ ...counts, [job.region]: (counts[job.region] ?? 0) + 1 }), {});
      const levels = result.jobs.reduce<Record<string, number>>((counts, job) => ({ ...counts, [job.experienceLevel ?? "unknown"]: (counts[job.experienceLevel ?? "unknown"] ?? 0) + 1 }), {});
      console.log(`${result.ok ? "fetched" : "FAILED "} ${result.label}: ${result.jobs.length} jobs, ${result.skipped} skipped, ${result.exclusions.length} left out (not open to Lebanon, or not computer science) ${JSON.stringify(regions)} ${JSON.stringify(levels)}${result.error ? ` — ${result.error}` : ""}`);
      if (process.argv.includes("--verbose")) for (const item of result.exclusions) console.log(`        excluded: ${item.reason}`);
    }
    // Shown on the run's page in GitHub; one source being down does not stop the others.
    if (process.env.GITHUB_ACTIONS) for (const result of results.filter(item => !item.ok)) console.log(`::warning::${result.label} could not be read: ${result.error}`);
    const fields = results.flatMap(result => result.jobs).reduce<Record<string, number>>((counts, job) => { const field = fieldOf(job.title, job.categories, job.skills) ?? "none"; return { ...counts, [field]: (counts[field] ?? 0) + 1 }; }, {});
    console.log("Fields:", JSON.stringify(fields));
    if (results.every(result => !result.ok)) process.exitCode = 1;
    if (dryRun || !client) { console.log("Dry run: nothing written."); return; }
    const summaries = await writeLiveJobs(client, results, new Date(), loadEmbeddings());
    for (const summary of summaries) console.log(`stored  ${summary.label}: ${summary.upserted} upserted, ${summary.closed} closed${summary.error ? ` — ${summary.error}` : ""}`);
    const counts = await client.query("select source, region, count(*)::int as n from public.job_postings where source <> 'fictional' and is_active and duplicate_of is null group by 1,2 order by 1,2");
    console.log("Shown live listings:", counts.rows.map(row => `${row.source}/${row.region}=${row.n}`).join(", ") || "none");
  } catch (error) {
    console.error("Ingestion write failed:", error instanceof Error && "code" in error ? (error as { code: unknown }).code : "check connection");
    process.exitCode = 1;
  } finally { await client?.end().catch(() => {}); }
}

void main();
