import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { authorizeAi } from "../ai/server";
import { createClient } from "../supabase/server";
import { readTaxonomy } from "../taxonomy/server";
import { trackerAccess } from "../tracker/server";
import { companyStyle } from "./normalize";
import { applyTarget, formOf, NO_PLACE, type OwnJob } from "./own";
import { OwnJobError, type OwnJobAccess } from "./own-handlers";
import { placeOf } from "./read-job";

const plain = (value: string) => value.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const address = (value: string | null | undefined) => (value ?? "").toLowerCase().replace(/^https?:\/\/(www\.)?/, "").replace(/[?#].*$/, "").replace(/\/$/, "");

async function sameJob(client: SupabaseClient, userId: string, job: OwnJob): ReturnType<OwnJobAccess["same"]> {
  const target = applyTarget(job.apply), url = target && "url" in target ? target.url : null;
  const mine = (await trackerAccess(client, userId).list()).find(({ job: other }) => (job.title && job.company && plain(other.title) === plain(job.title) && plain(other.company) === plain(job.company))
    || (url && address(url).split("/").length > 2 && [other.applyUrl, other.sourceUrl].some(link => address(link) === address(url))));
  if (mine) return { id: mine.jobId, title: mine.job.title, company: mine.job.company, saved: true };
  const look = async (column: string, value: string, and?: [string, string]) => {
    let query = client.from("job_postings").select("id,title,company").neq("source", "own").eq("is_active", true).eq(column, value);
    if (and) query = query.eq(...and);
    return (await query.limit(1)).data?.[0] ?? null;
  };
  const found = (url && (await look("source_url", url) ?? await look("apply_url", url))) || (job.title && job.company ? await look("title", job.title, ["company", job.company]) : null);
  return found && { id: found.id, title: found.title, company: found.company, saved: false };
}

export async function authorizeOwnJobs(): Promise<OwnJobAccess | null> {
  const [ai, client] = await Promise.all([authorizeAi(), createClient()]);
  return ai && {
    ...ai, prepare: () => readTaxonomy(client), same: job => sameJob(client, ai.userId, job),
    async save(id, job) {
      await readTaxonomy(client).catch(() => null);
      const target = applyTarget(job.apply), { lastDay, apply: _, ...rest } = job;
      const { data, error } = await client.rpc("save_own_job", { p_id: id, p: {
        ...rest, ...companyStyle(job.company), ...placeOf(job), location: job.location || NO_PLACE,
        applyUrl: target && "url" in target ? target.url : "", applyEmail: target && "email" in target ? target.email : "",
        // Open until the end of that day in Lebanon.
        expiresAt: lastDay ? `${lastDay}T21:59:59Z` : null
      } });
      if (error || typeof data !== "string") throw error?.code === "54000" ? new OwnJobError("FULL") : error?.code === "P0002" ? new OwnJobError("GONE") : new Error("Own job unavailable");
      return data;
    }
  };
}

/** An own job as the form shows it. Null when it is not one. */
export async function readOwnJob(client: SupabaseClient, userId: string, id: string): Promise<OwnJob | null> {
  const job = await trackerAccess(client, userId).job!(id);
  return job?.source === "own" ? formOf(job) : null;
}
