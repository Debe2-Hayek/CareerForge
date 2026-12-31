import { z } from "zod";
import { levelLabels, regionLabels } from "@/lib/jobs/display";
import { fieldKeys } from "@/lib/jobs/fields";

/** A posting an admin adds: a real opening on an employer's page, or a practice job that receives applications from CareerForge. Browser-safe. */
export const jobModesToChoose = ["On-site", "Hybrid", "Remote"] as const;
export const jobTypesToChoose = ["Full-time", "Part-time", "Internship", "Contract", "Temporary"] as const;
const line = (max: number, name: string) => z.string().trim().min(1, `${name} is missing.`).max(max, `${name} is too long.`).refine(value => !/[\u0000-\u001f\u007f]/.test(value), `${name} must be one line.`);
const web = z.string().trim().max(2000).refine(value => { try { const url = new URL(value); return url.protocol === "https:" && url.hostname.includes(".") && !url.username; } catch { return false; } }, "Paste the full link to the employer's page. It starts with https://");

/** A real opening also needs the employer's page and a last day. */
function openingErrors(job: { practice: boolean; applyUrl: string; expiresAt: string }): { applyUrl?: string; expiresAt?: string } {
  if (job.practice) return {};
  const link = web.safeParse(job.applyUrl), day = /^\d{4}-\d{2}-\d{2}$/.test(job.expiresAt) && !Number.isNaN(Date.parse(job.expiresAt));
  return { ...(link.success ? {} : { applyUrl: link.error.issues[0].message }), ...(day ? {} : { expiresAt: "Choose the last day to apply." }) };
}
export const jobFieldsSchema = z.object({
  practice: z.boolean(),
  title: line(160, "Job title"), company: line(160, "Company"), location: line(160, "Place"),
  mode: z.enum(jobModesToChoose), type: z.enum(jobTypesToChoose),
  level: z.enum(Object.keys(levelLabels) as [keyof typeof levelLabels, ...(keyof typeof levelLabels)[]], "Choose the level."),
  field: z.enum(fieldKeys, "Choose the field."), region: z.enum(Object.keys(regionLabels) as [keyof typeof regionLabels, ...(keyof typeof regionLabels)[]], "Choose the region."),
  skills: z.array(line(60, "A skill")).min(1, "Add at least one skill, so the job can be matched.").max(40, "Use up to 40 skills."),
  description: z.string().trim().min(40, "Describe the job in at least a sentence or two.").max(4000, "Keep the description under 4,000 characters."),
  salary: z.string().trim().max(120, "Salary is too long.").refine(value => !/[\u0000-\u001f\u007f]/.test(value), "Salary must be one line."),
  applyUrl: z.string(), expiresAt: z.string()
}).strict().superRefine((job, context) => {
  for (const [name, message] of Object.entries(openingErrors(job))) context.addIssue({ code: "custom", path: [name], message });
});
export type JobFields = z.infer<typeof jobFieldsSchema>;
export type JobDraft = Omit<JobFields, "level" | "field" | "region"> & { level: string; field: string; region: string };

export const blankJob: JobDraft = { practice: false, title: "", company: "", location: "", mode: "On-site", type: "Full-time", level: "", field: "", region: "lebanon", skills: [], description: "", salary: "", applyUrl: "", expiresAt: "" };

/** The first message for each field, all of them at once (the schema stops before the link and the last day when a choice is missing). */
export function jobErrors(value: JobDraft): Partial<Record<keyof JobFields, string>> {
  const checked = jobFieldsSchema.safeParse(value), found: Partial<Record<keyof JobFields, string>> = {};
  for (const issue of checked.error?.issues ?? []) found[issue.path[0] as keyof JobFields] ??= issue.message;
  return { ...found, ...openingErrors(value) };
}

export type AdminJob = { id: string; title: string; company: string; location: string; source: string; practice: boolean; own: boolean; hidden: boolean; open: boolean; expiresAt: string | null; updatedAt: string };
export const jobLists = { own: "Added by us", imported: "Imported", hidden: "Hidden" } as const;
export type JobList = keyof typeof jobLists;
export const JOBS_PER_PAGE = 25;
/** What goes into the database search: letters, digits and a few signs, so a comma or bracket cannot change the query. */
export const searchTerm = (text: string) => text.normalize("NFC").replace(/[^\p{L}\p{N}+#.& -]/gu, " ").replace(/\s+/g, " ").trim().slice(0, 60);
