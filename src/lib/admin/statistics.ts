import { z } from "zod";
import { fieldLabels } from "@/lib/jobs/fields";

const count = z.number().int().min(0);
/** Counts only; the database never returns who. */
export const statisticsSchema = z.object({
  students: count, newStudents: count, activeStudents: count, weeks: z.array(z.object({ start: z.string(), count })),
  openings: count, practice: count, openingsLebanon: count, fields: z.array(z.object({ field: z.string(), count })), sources: z.record(z.string(), count),
  saved: count, applied: count, interviews: count, offers: count, rejections: count, studentsApplied: count,
  roadmaps: count, checksPassed: count, cvs: count, published: count, plans: count, proven: count
});
export type Statistics = z.infer<typeof statisticsSchema>;

/** Whole percent of a part; 0 when there is nothing to divide by. */
export const share = (part: number, whole: number) => whole ? Math.round(part / whole * 100) : 0;

/** From saved to offer. A rejected application was still an application, so rejections stand beside the steps and not in them. */
export const funnel = (data: Statistics) => [["Saved", data.saved], ["Applied", data.applied], ["Interview", data.interviews], ["Offer", data.offers]] as const;
/** How many students use each part, most used first. */
export const usage = (data: Statistics) => ([["Made a CV", data.cvs], ["Started a roadmap", data.roadmaps], ["Applied to a job", data.studentsApplied], ["Passed a skill check", data.checksPassed], ["Has a reviewed proof", data.proven], ["Planned a degree", data.plans], ["Published a portfolio", data.published]] as [string, number][]).sort((a, b) => b[1] - a[1]);
/** The biggest fields by name; the rest together, so the list stays short. */
export function topFields(data: Statistics, show = 8): [string, number][] {
  const named = data.fields.filter(item => item.field !== "other"), rest = [...named.slice(show), ...data.fields.filter(item => item.field === "other")].reduce((sum, item) => sum + item.count, 0);
  return [...named.slice(0, show).map(item => [fieldLabels[item.field as keyof typeof fieldLabels] ?? item.field, item.count] as [string, number]), ...(rest ? [["Everything else", rest] as [string, number]] : [])];
}
