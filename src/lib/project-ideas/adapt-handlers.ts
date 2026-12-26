import { failure, isSameOrigin, json } from "@/lib/account/http";
import { readBoundedJson } from "@/lib/account/request-body";
import { AiError, type AiProvider } from "@/lib/ai/provider";
import { AiLimitError, runAi, type AiRunStore } from "@/lib/ai/runner";
import type { CareerDetail } from "@/lib/career-analysis/score";
import { getRoadmap } from "@/lib/roadmaps/catalog";
import type { Roadmap } from "@/lib/roadmaps/schema";
import { ADAPT_PROMPT, adaptFacts, adaptPrompt, aiAdaptSchema, guardAdaptation } from "./adapt";
import { adaptRequestSchema, type AdaptedProject } from "./adapted";

export type AdaptAccess = {
  /** The learner's evidence for every topic of a roadmap, read from their own records. */
  detail(roadmap: Roadmap): Promise<CareerDetail>;
  save(roadmapId: string, projectId: string, plan: AdaptedProject | null): Promise<void>;
  runs: AiRunStore;
};

/** POST and DELETE /api/v1/learning/adapt-project: make, or remove, the learner's version of a brief. */
export function adaptHandlers(authorize: () => Promise<AdaptAccess | null>, provider: () => AiProvider | null) {
  async function open(request: Request) {
    if (!isSameOrigin(request)) return failure("FORBIDDEN", "This request must come from CareerForge.", 403);
    let access: AdaptAccess | null;
    try { access = await authorize(); }
    catch { return failure("AUTH_UNAVAILABLE", "Your session could not be verified. Please try again.", 503); }
    if (!access) return failure("UNAUTHORIZED", "Sign in to adapt a project.", 401);
    const input = adaptRequestSchema.safeParse(await readBoundedJson(request, 1024));
    if (!input.success) return failure("INVALID_INPUT", "A theme has up to 60 letters, numbers and simple punctuation.", 400);
    const roadmap = getRoadmap(input.data.roadmapId);
    const project = roadmap?.projects.find(item => item.id === input.data.projectId);
    if (!roadmap || !project) return failure("NOT_FOUND", "This project is not available.", 404);
    return { access, roadmap, project, theme: input.data.theme };
  }

  async function POST(request: Request) {
    const ready = await open(request);
    if (ready instanceof Response) return ready;
    const { access, roadmap, project, theme } = ready;
    const ai = provider();
    if (!ai) return failure("AI_NOT_CONFIGURED", "Adapting is not available right now. The brief is complete without it.", 501);
    try {
      const { facts, gaps } = adaptFacts(roadmap, project, await access.detail(roadmap), theme);
      if (!gaps.length && !theme) return failure("NOTHING_TO_ADAPT", "You already cover this roadmap's main topics. Add a theme to make the project your own.", 422);
      const run = await runAi(access.runs, ai, { feature: "project_adapt", promptVersion: ADAPT_PROMPT, schema: aiAdaptSchema, ...adaptPrompt(facts), cacheKey: [roadmap.id, project.id, JSON.stringify(facts)] });
      const plan = guardAdaptation(run.value, facts, gaps, /^Test AI:/.test(run.value.intro)); // Also right for a reused answer, which has no model name.
      if (!plan) throw new AiError("AI_INVALID_OUTPUT", "No step passed the checks.");
      let saved = true;
      try { await access.save(roadmap.id, project.id, plan); } catch { saved = false; }
      return json({ plan, saved, cached: run.cached, remaining: run.remaining });
    } catch (error) {
      if (error instanceof AiLimitError) {
        const response = failure(error.code, error.message, 429);
        if (error.retryAfter) response.headers.set("Retry-After", String(error.retryAfter));
        return response;
      }
      if (error instanceof AiError) return error.code === "AI_TIMEOUT" ? failure("AI_TIMEOUT", "The AI took too long. Please try again.", 504) : failure("AI_UNAVAILABLE", "The AI could not adapt this project right now. The brief is complete without it.", 503);
      return failure("ADAPT_UNAVAILABLE", "The project could not be adapted right now. Please try again.", 503);
    }
  }
  async function DELETE(request: Request) {
    const ready = await open(request);
    if (ready instanceof Response) return ready;
    try { await ready.access.save(ready.roadmap.id, ready.project.id, null); return json({ removed: true }); }
    catch { return failure("ADAPT_UNAVAILABLE", "Your version could not be removed. Please try again.", 503); }
  }
  return { POST, DELETE };
}
