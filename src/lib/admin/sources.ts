import { z } from "zod";

/** How an application to a job of one source works (report 16.2). Browser-safe. */
export const tiers = {
  1: { name: "CareerForge sends it", text: "After the student approves it and presses Send." },
  2: { name: "CareerForge prepares it", text: "The student sends it on the employer's page." },
  3: { name: "Employer's page only", text: "CareerForge does not write applications for these jobs." }
} as const;
export type Tier = keyof typeof tiers;
/** Only the practice employer has a way to receive an application from CareerForge. */
export const tiersFor = (source: string): Tier[] => source === "fictional" ? [1, 2] : [2, 3];
export const canSwitchOff = (source: string) => source !== "fictional" && source !== "careerforge";
export type JobSource = { source: string; enabled: boolean; tier: Tier; updatedAt: string; open: number };
export const sourceSchema = z.object({ source: z.string().regex(/^[a-z]{1,40}$/), enabled: z.boolean(), tier: z.union([z.literal(1), z.literal(2), z.literal(3)]) }).strict()
  .refine(value => tiersFor(value.source).includes(value.tier) && (value.enabled || canSwitchOff(value.source)), { message: "This source does not support that." });
export const sourceNames: Record<string, string> = { fictional: "Practice jobs", careerforge: "Added by the CareerForge team" };
export const sourceKinds: Record<string, string> = { fictional: "Invented companies, for trying an application safely", careerforge: "Real openings an admin adds", himalayas: "Remote jobs", greenhouse: "Employers' own job boards", workable: "Employers' own job boards", lever: "Employers' own job boards",
  ashby: "Employers' own job boards", jobicy: "Remote jobs", remotive: "Remote jobs", arbeitnow: "Jobs in Europe", jooble: "Jobs in Lebanon and the region. Needs a key." };
