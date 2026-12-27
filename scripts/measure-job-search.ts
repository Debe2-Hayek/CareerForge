// Read-only: what the job search finds for everyday words, with and without words that mean the same.
// Usage: npx tsx scripts/measure-job-search.ts [words…]
import { loadEnvConfig } from "@next/env";
import pg from "pg";
import { searchTerms } from "../src/lib/jobs/search-words";

async function main() {
  loadEnvConfig(process.cwd());
  const client = new pg.Client({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 15_000 });
  await client.connect();
  const words = process.argv.slice(2).length ? process.argv.slice(2) : ["nurse", "nurses", "doctor", "teacher", "chef", "waiter", "accountant", "graphic designer", "truck driver", "lawyer", "translator", "front end", "secretary", "recruiter", "human resources", "customer service", "electrician", "writer", "internship", "data analyst", "beirut", "careem", "qwertyzx"];
  const search = async (terms: string[]) => (await client.query("select public.search_jobs(p_terms => $1, p_listing => 'live', p_limit => 48) r", [terms])).rows[0].r as { total: number; jobs: { id: string; title: string }[] };
  try {
    for (const word of words) {
      const before = await search(word.split(" ")), started = Date.now(), after = await search(searchTerms(word)), ms = Date.now() - started;
      const known = new Set(before.jobs.map(job => job.id)), added = after.jobs.filter(job => !known.has(job.id));
      console.log(`${word}: ${before.total} -> ${after.total} (${ms} ms)${before.total < 48 && added.length ? ` new: ${added.slice(0, 9).map(job => job.title.slice(0, 38)).join(" | ")}` : ""}`);
    }
  } finally { await client.end(); }
}
void main();
