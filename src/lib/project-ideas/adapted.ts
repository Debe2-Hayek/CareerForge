import { z } from "zod";

/** An adapted project as saved and shown. Browser-safe: no roadmap content is loaded here. */
const slug = z.string().regex(/^[a-z0-9-]{1,80}$/);
export const adaptedProjectSchema = z.object({
  theme: z.string().max(60),
  intro: z.string().max(400),
  steps: z.array(z.object({
    title: z.string().min(1).max(100),
    detail: z.string().max(500),
    /** Open topics of the learner this step practises. */
    gaps: z.array(z.object({ id: slug, title: z.string().min(1).max(80) }).strict()).max(6),
    /** True when the AI left this requirement out and it was put back from the brief. */
    restored: z.boolean()
  }).strict()).min(1).max(16),
  test: z.boolean()
}).strict();
export type AdaptedProject = z.infer<typeof adaptedProjectSchema>;

export const THEME = /^[\p{L}\p{M}\p{N} ,.'’&+-]*$/u;
export const adaptRequestSchema = z.object({ roadmapId: slug, projectId: slug, theme: z.string().trim().max(60).regex(THEME).default("") }).strict();
export const adaptResponseSchema = z.object({ plan: adaptedProjectSchema, saved: z.boolean(), cached: z.boolean(), remaining: z.number().nullable() });
