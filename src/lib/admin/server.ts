import "server-only";
import { cache } from "react";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { sharedEmbeddings } from "../assistant/embeddings";
import { authorizeReview } from "../claims/server";
import { isCurrentListing } from "../jobs/display";
import { jobMeaning } from "../jobs/ingest";
import { companyStyle } from "../jobs/normalize";
import { AdminError, type AdminAccess } from "./handlers";
import type { TaxonomyAccess } from "./taxonomy-handlers";
import { JOBS_PER_PAGE, searchTerm, type AdminJob, type JobDraft, type JobFields, type JobList } from "./jobs";
import { logEntrySchema } from "./log";
import { taxonomyAccess } from "./taxonomy-server";
import type { JobSource, Tier } from "./sources";
import { statisticsSchema } from "./statistics";

function refused(error: { code?: string; message?: string }): never {
  const says = error.message ?? "";
  if (error.code === "42501") throw new AdminError("FORBIDDEN", "Admins only.", 403);
  if (error.code === "P0002") throw new AdminError("NOT_FOUND", "This no longer exists. Reload the page.", 404);
  if (error.code === "23505") throw new AdminError("TAKEN", "One of these words already belongs to another skill in the list.", 409);
  if (error.code === "23503") throw new AdminError("IN_USE", "A student saved this job or prepared an application for it, so it cannot be deleted. Hide it instead: they keep it, marked as closed.", 409);
  if (error.code === "55000") throw new AdminError("IMPORTED", "This job comes from an import, so the next import would undo the change. You can hide it.", 409);
  if (error.code === "22023" && says.includes("past")) throw new AdminError("INVALID_INPUT", "The last day to apply is in the past.", 400);
  if (["22023", "23514", "22001"].includes(error.code ?? "")) throw new AdminError("INVALID_INPUT", "The database did not accept these values. Check the fields.", 400);
  throw new Error("Admin storage unavailable");
}
/** The last moment of a day in Lebanon, where most of these jobs are. */
const endOfDay = (day: string) => new Date(`${day}T23:59:59+02:00`).toISOString();

/** Null for anyone who is not an admin. The database functions check the role again. */
export const authorizeAdmin = cache(async (): Promise<(AdminAccess & { client: SupabaseClient; taxonomy: TaxonomyAccess }) | null> => {
  const access = await authorizeReview();
  if (!access) return null;
  const { client, userId } = access;
  const call = async (name: string, values: object = {}) => { const { data, error } = await client.rpc(name, values); if (error) refused(error); return data; };
  const statistics = async () => statisticsSchema.parse(await call("admin_statistics"));
  return {
    client, userId, statistics, taxonomy: taxonomyAccess(call),
    async saveJob(id, fields: JobFields) {
      const embed = sharedEmbeddings(), meaning = embed && `[${[...embed(jobMeaning(fields))].map(value => value.toFixed(4)).join(",")}]`;
      return z.string().parse(await call("save_admin_job", { p_id: id, p: { ...fields, ...companyStyle(fields.company), meaning, expiresAt: fields.practice ? null : endOfDay(fields.expiresAt), applyUrl: fields.practice ? null : new URL(fields.applyUrl).href } }));
    },
    async hideJob(id, hidden) { await call("set_admin_job_hidden", { p_id: id, p_hidden: hidden }); },
    async deleteJob(id) { await call("delete_admin_job", { p_id: id }); },
    async sources() {
      const [{ data, error }, counts] = await Promise.all([client.from("job_sources").select("source,enabled,tier,updated_at"), statistics()]);
      if (error) refused(error);
      return (data as { source: string; enabled: boolean; tier: Tier; updated_at: string }[]).map((row): JobSource => ({ source: row.source, enabled: row.enabled, tier: row.tier, updatedAt: row.updated_at, open: counts.sources[row.source] ?? 0 })).sort((a, b) => b.open - a.open || a.source.localeCompare(b.source));
    },
    async saveSource(source, enabled, tier) { await call("save_job_source", { p_source: source, p_enabled: enabled, p_tier: tier }); },
    async log(area, before, limit) { return z.array(logEntrySchema).parse(await call("read_admin_log", { p_area: area, p_before: before, p_limit: limit })); }
  };
});

const COLUMNS = "id,title,company,location,source,is_fictional,is_active,hidden_at,expires_at,fetched_at,updated_at";
/** One page of postings for the admin list. */
export async function readAdminJobs(client: SupabaseClient, list: JobList, search: string, page: number): Promise<{ jobs: AdminJob[]; total: number }> {
  const own = "(fictional,careerforge)", term = searchTerm(search);
  let query = client.from("job_postings").select(COLUMNS, { count: "exact" });
  if (list === "hidden") query = query.not("hidden_at", "is", null);
  else if (list === "own") query = query.filter("source", "in", own).is("hidden_at", null);
  else query = query.not("source", "in", own).is("hidden_at", null).eq("is_active", true).is("duplicate_of", null);
  // Every word must be in the title or the company.
  for (const word of term.split(" ").filter(Boolean).slice(0, 6)) query = query.or(`title.ilike."%${word}%",company.ilike."%${word}%"`);
  const { data, error, count } = await query.order(list === "imported" ? "published_at" : "updated_at", { ascending: false, nullsFirst: false }).order("id").range((page - 1) * JOBS_PER_PAGE, page * JOBS_PER_PAGE - 1);
  if (error && error.code !== "PGRST103") throw new Error("Jobs unavailable");
  return { total: count ?? 0, jobs: (data ?? []).map(row => ({
    id: row.id, title: row.title, company: row.company, location: row.location, source: row.source, practice: row.is_fictional, own: row.source === "fictional" || row.source === "careerforge", hidden: row.hidden_at !== null,
    open: isCurrentListing({ isActive: row.is_active, isFictional: row.is_fictional, expiresAt: row.expires_at, fetchedAt: row.fetched_at, source: row.source }), expiresAt: row.expires_at, updatedAt: row.updated_at
  })) };
}

/** A posting of our own, as the form shows it. Null when it does not exist or comes from an import. */
export async function readAdminJob(client: SupabaseClient, id: string): Promise<{ job: JobDraft; hidden: boolean } | null> {
  const { data, error } = await client.from("job_postings").select("title,company,location,work_mode,employment_type,experience_level,field,region,skills,description,salary_text,apply_url,expires_at,is_fictional,source,hidden_at").eq("id", id).maybeSingle();
  if (error) throw new Error("Job unavailable");
  if (!data || (data.source !== "fictional" && data.source !== "careerforge")) return null;
  return { hidden: data.hidden_at !== null, job: {
    practice: data.is_fictional, title: data.title, company: data.company, location: data.location, mode: data.work_mode, type: data.employment_type, level: data.experience_level ?? "", field: data.field, region: data.region ?? "", skills: data.skills,
    description: data.description, salary: data.salary_text ?? "", applyUrl: data.apply_url ?? "", expiresAt: data.expires_at ? new Date(Date.parse(data.expires_at) + 2 * 3600000).toISOString().slice(0, 10) : ""
  } };
}
