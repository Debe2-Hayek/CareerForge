import { z } from "zod";
import type { CatalogJob } from "../tracker/schemas";
import { levelLabels, regionLabels, type LevelKey, type RegionKey } from "./display";
import { fieldKeys, fieldLabels, type FieldKey } from "./fields";

// Job search shared by the page and the server: filters, preferences and the reasons shown for a match.

export const PAGE = 24;
const regionKeys = Object.keys(regionLabels) as [RegionKey, ...RegionKey[]], levelKeys = Object.keys(levelLabels) as [LevelKey, ...LevelKey[]];
export const jobModes = ["Remote", "Hybrid", "On-site"] as const;
export const jobTypes = ["Full-time", "Part-time", "Internship", "Contract", "Temporary"] as const;

export const filtersSchema = z.object({
  search: z.string().max(160).optional(),
  mode: z.enum([...jobModes, "Not specified"]).optional(),
  type: z.enum(jobTypes).optional(),
  region: z.enum(regionKeys).optional(),
  source: z.enum(["live", "demo"]).optional(),
  level: z.enum(["unstated", ...levelKeys]).optional(),
  field: z.enum(fieldKeys).optional(),
  sort: z.enum(["match", "newest"]).optional(),
  offset: z.coerce.number().int().min(0).max(5000).optional()
}).strict();
export type JobFilters = z.infer<typeof filtersSchema>;

export const preferencesSchema = z.object({
  fields: z.array(z.enum(fieldKeys)).max(fieldKeys.length), regions: z.array(z.enum(regionKeys)).max(regionKeys.length),
  modes: z.array(z.enum(jobModes)).max(jobModes.length), types: z.array(z.enum(jobTypes)).max(jobTypes.length)
}).strict().transform(value => ({ fields: [...new Set(value.fields)], regions: [...new Set(value.regions)], modes: [...new Set(value.modes)], types: [...new Set(value.types)] }));
export type JobPreferences = z.infer<typeof preferencesSchema>;
export const noPreferences: JobPreferences = { fields: [], regions: [], modes: [], types: [] };

/** What the ranking knows about the person, so the page can say why a job fits. */
export type Seeker = { goal: number | null; field: FieldKey | null; preferences: JobPreferences; /** False until the profile says anything to match on. */ known: boolean };
export type JobPage = { jobs: CatalogJob[]; total: number; live: number; demo: number };

export type Fit = { label: "Strong match" | "Good match" | "Possible match" | "Weak match"; reasons: string[] };
/** Extra points `search_jobs` gives a field the person chose, over one read from their profile. */
const chosenExtra = 21;
/**
 * The label comes from the database's points (0 to about 100); each reason is a fact the student can check.
 * Wanting a field moves its jobs up the list but does not make someone fit them, so the extra points for a choice are
 * taken off, and "good" needs something in the profile itself: a shared skill or a similar meaning.
 */
export function fitOf(job: CatalogJob, seeker: Seeker | null): Fit | null {
  if (!seeker?.known || job.fit === undefined) return null;
  const { goal, field, preferences } = seeker, levels = levelKeys as LevelKey[], rank = job.level ? levels.indexOf(job.level) : null;
  const wanted = preferences.fields.length ? preferences.fields : field ? [field] : [];
  const matched = job.matched ?? [], closeness = job.closeness ?? 0;
  const points = job.fit - (preferences.fields.some(chosen => chosen === job.field) ? chosenExtra : 0);
  const shown = matched.length || closeness >= 0.45;
  const reasons = [
    matched.length ? `${matched.length} of ${job.skills.length} skills: ${matched.slice(0, 3).join(", ")}${matched.length > 3 ? "…" : ""}` : job.skills.length ? job.skills.length === 1 ? `asks for ${job.skills[0]}` : `none of its ${job.skills.length} listed skills yet` : "no skills listed",
    job.field && job.field !== "other" && wanted.includes(job.field) ? `${preferences.fields.length ? "a field you chose" : "your field"}: ${fieldLabels[job.field]}` : "",
    closeness >= 0.55 ? "close to your profile" : "",
    rank !== null && goal !== null ? rank === goal ? "your level" : rank > goal ? rank - goal > 1 ? "above your level" : "one level up" : "" : "",
    job.region && preferences.regions.includes(job.region) ? "a place you want" : "",
    preferences.modes.some(mode => mode === job.mode) || preferences.types.some(type => type === job.type) ? "the way you want to work" : ""
  ].filter(Boolean);
  return { label: points >= 70 && shown ? "Strong match" : points >= 55 && shown ? "Good match" : points >= 40 ? "Possible match" : "Weak match", reasons };
}
