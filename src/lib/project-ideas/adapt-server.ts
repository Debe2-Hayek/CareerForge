import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { profileFromRow } from "@/lib/account/schemas";
import { analyseCareer, type SkillWithStatus } from "@/lib/career-analysis/score";
import { readClaimsOverview } from "@/lib/claims/server";
import { readLearningSnapshot } from "@/lib/learning/server";
import { marksFor } from "@/lib/roadmaps/progress";
import type { AdaptAccess } from "./adapt-handlers";
import { adaptedProjectSchema, type AdaptedProject } from "./adapted";

export function adaptAccess(client: SupabaseClient, userId: string): Omit<AdaptAccess, "runs"> {
  return {
    async detail(roadmap) {
      const [row, snapshot] = await Promise.all([
        client.from("profiles").select("full_name,headline,location,bio,education_summary,project_summary,self_reported_skills").eq("id", userId).single(),
        readLearningSnapshot(client, userId).catch(() => null)
      ]);
      if (row.error || !row.data) throw new Error("Profile unavailable");
      const { skills: names } = profileFromRow(row.data);
      const claims = await readClaimsOverview(client, userId, names).catch(() => []);
      const statusOf = new Map(claims.filter(item => item.kind === "skill").map(item => [item.title.toLowerCase(), item.status]));
      const skills = names.map((name): SkillWithStatus => ({ name, status: statusOf.get(name.toLowerCase()) ?? "self_declared" }));
      return analyseCareer(roadmap, skills, marksFor(roadmap, snapshot));
    },
    async save(roadmapId, projectId, plan) {
      const { error } = await client.rpc("save_project_adaptation", { p_roadmap_id: roadmapId, p_project_id: projectId, p_plan: plan });
      if (error) throw new Error("Adaptation not saved");
    }
  };
}

/** The owner's saved versions of a roadmap's projects; null when they cannot be read. */
export async function readAdaptations(client: SupabaseClient, roadmapId: string): Promise<Record<string, AdaptedProject> | null> {
  const { data, error } = await client.from("project_adaptations").select("project_id,plan").eq("roadmap_id", roadmapId);
  if (error) return null;
  return Object.fromEntries((data ?? []).flatMap(row => { const plan = adaptedProjectSchema.safeParse(row.plan); return plan.success ? [[row.project_id, plan.data]] : []; }));
}
