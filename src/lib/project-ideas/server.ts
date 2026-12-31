import "server-only";
import { readTaxonomy } from "@/lib/taxonomy/server";
import { analyseCareers } from "@/lib/career-analysis/server";
import type { LearningAccount } from "@/lib/learning/page-data";
import { chooseCareer, planProjects, type ProjectPlan, type TargetReason } from "./recommend";

export type ProjectPicksView = {
  careers: { id: string; title: string }[];
  /** Null when nothing is known yet: the page asks for a career instead of guessing one. */
  target: { id: string; title: string; score: number; reason: TargetReason } | null;
  plan: ProjectPlan | null;
};

export async function readProjectPicks(account: Extract<LearningAccount, { status: "ready" }>, requested: string | undefined): Promise<ProjectPicksView> {
  const visible = (await readTaxonomy(account.client)).careers.filter(career => career.roadmap);
  const careers = visible.map(({ id, title }) => ({ id, title })).sort((a, b) => a.title.localeCompare(b.title));
  const chosen = chooseCareer(requested, account.snapshot, new Set(visible.map(career => career.id)));
  const { ranked, detail } = await analyseCareers(account.client, account.userId, account.profile, account.snapshot, chosen?.id ?? null, true);
  if (!chosen && !(ranked[0].score > 0)) return { careers, target: null, plan: null };
  return {
    careers,
    target: { id: detail.id, title: detail.title, score: detail.score, reason: chosen?.reason ?? "closest" },
    plan: planProjects(detail, account.snapshot?.progress ?? null)
  };
}
