import { z } from "zod";

// What the "What jobs ask for" panel needs in the browser; the counting itself stays on the server (demand.ts).

/** Below this many jobs a single advert moves the numbers too much, so the page shows counts instead of percentages. */
export const ENOUGH = 10;
/** Whole fields: true in the count, but too broad to be the next thing to learn. */
const BROAD = new Set(["Cybersecurity", "Machine Learning", "Data Analysis", "UI/UX", "Quality Control"]);

export const skillDemandSchema = z.object({
  /** Different jobs counted, and the companies behind them. */
  jobs: z.number(), companies: z.number(),
  /** Set when the career has too few jobs of its own and a sister career's jobs were added. */
  added: z.object({ title: z.string(), own: z.number() }).nullable(),
  skills: z.array(z.object({ name: z.string(), jobs: z.number(), percent: z.number().nullable(), have: z.string().nullable(), href: z.string().nullable() }))
});
export type SkillDemand = z.infer<typeof skillDemandSchema>;

/** The most requested skill the person does not show yet: one CareerForge teaches, and asked for in at least three jobs. */
export const learnFirst = (skills: SkillDemand["skills"]) => skills.find(skill => !skill.have && skill.href && skill.jobs >= 3 && !BROAD.has(skill.name)) ?? null;
