import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getRoadmap } from "../roadmaps/catalog";
import { readTaxonomy } from "../taxonomy/server";
import { marksFor } from "../roadmaps/progress";
import { readClaimsOverview } from "../claims/server";
import type { LearningSnapshot } from "../learning/api";
import type { AccountProfile } from "../account/schemas";
import { analyseCareer, rankCareers, type CareerDetail, type CareerSummary, type SkillWithStatus } from "./score";

/** Every career scored for this user, best first, plus the full detail of one. `roadmapsOnly` leaves out careers that have no roadmap, for pages about roadmaps. */
export async function analyseCareers(client: SupabaseClient, userId: string, profile: AccountProfile, snapshot: LearningSnapshot | null, selectedId: string | null, roadmapsOnly = false): Promise<{ ranked: CareerSummary[]; detail: CareerDetail }> {
  const [items, taxonomy] = await Promise.all([readClaimsOverview(client, userId, profile.skills).catch(() => []), readTaxonomy(client)]);
  const statusOf = new Map(items.filter(item => item.kind === "skill").map(item => [item.title.toLowerCase(), item.status]));
  const skills: SkillWithStatus[] = profile.skills.map(name => ({ name, status: statusOf.get(name.toLowerCase()) ?? "self_declared" }));
  const details = taxonomy.careers.filter(career => career.roadmap || !roadmapsOnly).map(career => { const roadmap = getRoadmap(career.id); return analyseCareer(career, skills, roadmap ? marksFor(roadmap, snapshot) : {}); });
  const ranked = rankCareers(details);
  if (!ranked.length) throw new Error("No careers");
  const chosen = selectedId && details.some(detail => detail.id === selectedId) ? selectedId : ranked[0].id;
  return { ranked, detail: details.find(detail => detail.id === chosen)! };
}
