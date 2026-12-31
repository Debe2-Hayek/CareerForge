import { z } from "zod";
import type { Priority } from "../career-analysis/score";
import { fieldKeys } from "../jobs/fields";
import { canonicalSkill } from "../skill-match";

// Browser-safe: the lists themselves are laid together in model.ts.

/** What admins change about careers, skills and courses, laid over the built-in lists (report FR-A.2). */
export const prioritySchema = z.enum(["critical", "important", "optional"]);
const careerSkill = z.object({ name: z.string(), priority: prioritySchema });
export const careerSettingSchema = z.object({
  id: z.string(), own: z.boolean(), hidden: z.boolean(), title: z.string().nullable(), tagline: z.string().nullable(), field: z.string().nullable(),
  titles: z.array(z.string()), skills: z.array(careerSkill), priorities: z.record(z.string(), prioritySchema)
});
export type CareerSetting = z.infer<typeof careerSettingSchema>;
export const skillNameSchema = z.object({ name: z.string(), spellings: z.array(z.string()) });
export type SkillName = z.infer<typeof skillNameSchema>;
export const courseSettingSchema = z.object({ url: z.string(), own: z.boolean(), hidden: z.boolean(), title: z.string().nullable(), author: z.string().nullable(), topic: z.string().nullable() });
export type CourseSetting = z.infer<typeof courseSettingSchema>;

// ---------- What an admin sends ----------
const line = (min: number, max: number, name: string) => z.string().trim().min(min, `${name} is missing.`).max(max, `${name} is too long.`).refine(value => !/[\u0000-\u001f\u007f]/.test(value), `${name} must be one line.`);
const once = (values: string[]) => new Set(values.map(value => value.toLowerCase())).size === values.length;
const skills = z.array(z.object({ name: line(1, 60, "A skill"), priority: prioritySchema }).strict()).max(40, "Use up to 40 skills.").refine(list => once(list.map(item => canonicalSkill(item.name))), "A skill is there twice.");
export const careerInputSchema = z.discriminatedUnion("own", [
  z.object({
    own: z.literal(true), hidden: z.boolean(), title: line(2, 80, "The name"), tagline: line(2, 200, "The short text"), field: z.enum(fieldKeys, "Choose the field."),
    titles: z.array(line(2, 60, "A job title")).min(1, "Add at least one job title, so its jobs can be found.").max(20, "Use up to 20 job titles.").refine(once, "A job title is there twice."),
    skills: skills.min(3, "Add at least three skills.").refine(list => list.some(item => item.priority !== "optional"), "At least one skill must be Critical or Important.")
  }).strict(),
  z.object({ own: z.literal(false), hidden: z.boolean(), skills, priorities: z.record(z.string().regex(/^[a-z0-9-]{1,80}$/), prioritySchema) }).strict()
]);
export type CareerInput = z.infer<typeof careerInputSchema>;
export const spellingsSchema = z.object({ name: line(2, 60, "The skill"), spellings: z.array(line(2, 60, "A spelling")).max(15, "Use up to 15 spellings.") }).strict();
export const courseInputSchema = z.discriminatedUnion("own", [
  z.object({ own: z.literal(true), hidden: z.boolean(), title: line(2, 160, "The course name"), author: z.string().trim().max(120, "The teacher's name is too long."), topic: line(2, 60, "The subject"),
    url: z.string().trim().max(1000).refine(value => { try { const url = new URL(value); return url.protocol === "https:" && url.hostname.includes(".") && !url.username; } catch { return false; } }, "Paste the full link. It starts with https://").transform(value => new URL(value).href) }).strict(),
  z.object({ own: z.literal(false), hidden: z.literal(true), url: z.string().max(1000) }).strict()
]);
export type CourseInput = z.infer<typeof courseInputSchema>;

export const suggestionsSchema = z.object({ jobs: z.number(), companies: z.number(), titles: z.array(z.string()), skills: z.array(z.object({ name: z.string(), jobs: z.number() })) });
export type Suggestions = z.infer<typeof suggestionsSchema>;
/** Half of the adverts ask for it: Critical. A quarter: Important. Below ten adverts the numbers say too little, so nothing is called Critical. */
export const priorityFrom = (jobs: number, all: number): Priority => all >= 10 && jobs / all >= 0.5 ? "critical" : jobs / all >= 0.25 ? "important" : "optional";
