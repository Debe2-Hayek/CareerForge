import { projectTopics } from "@/data/roadmaps/project-topics";
import type { CareerDetail, CareerTopic } from "@/lib/career-analysis/score";
import type { LearningSnapshot } from "@/lib/learning/api";
import { roleRoadmaps } from "@/lib/roadmaps/catalog";
import type { Roadmap, RoadmapProject } from "@/lib/roadmaps/schema";

/**
 * Project recommendations (report FR-5.3): projects that practise several of the user's gaps at
 * once, with the reason. Plain code: the same profile always gets the same picks, and every topic
 * named in a reason is a real gap from the career analysis.
 */
export type ProjectPick = {
  roadmap: Pick<Roadmap, "id" | "title" | "area">;
  project: Pick<RoadmapProject, "id" | "title" | "summary" | "level">;
  building: boolean;
  /** Every current gap the project practises, Critical first. */
  gaps: CareerTopic[];
};
export type ProjectPlan = { picks: ProjectPick[]; /** Different gaps practised by all picks together. */ covered: number; gaps: number; finished: number };

type Candidate = { roadmap: Roadmap; project: RoadmapProject; topics: ReadonlySet<string>; shared: ReadonlySet<string> };

export function parseProjectTopics(source: string, careers: readonly Roadmap[]): Candidate[] {
  const byKey = new Map<string, Candidate>();
  for (const line of source.split("\n").map(value => value.trim()).filter(Boolean)) {
    const match = /^([a-z0-9-]+)\/([a-z0-9-]+) = ([a-z0-9- ]+)$/.exec(line);
    if (!match) throw new Error(`Malformed project topics: ${line}`);
    const [, careerId, projectId, list] = match;
    const key = `${careerId}/${projectId}`;
    const roadmap = careers.find(item => item.id === careerId);
    const project = roadmap?.projects.find(item => item.id === projectId);
    if (!roadmap || !project) throw new Error(`Topics for unknown project ${key}`);
    if (byKey.has(key)) throw new Error(`Duplicate project topics ${key}`);
    const core = new Map(roadmap.sections.flatMap(section => section.topics).filter(topic => topic.kind === "core").map(topic => [topic.id, topic]));
    const ids = list.trim().split(/\s+/);
    for (const id of ids) if (!core.has(id)) throw new Error(`${key}: ${id} is not a core topic of ${careerId}`);
    byKey.set(key, { roadmap, project, topics: new Set(ids), shared: new Set(ids.filter(id => core.get(id)!.shared)) });
  }
  return [...byKey.values()];
}
export const projectCandidates = parseProjectTopics(projectTopics, roleRoadmaps);

const LEVELS = ["beginner", "intermediate", "advanced"] as const;
const WEIGHT = { critical: 3, important: 2, optional: 0 } as const;
/** A topic already being learned is a smaller gap than one not started. */
const OPEN = { none: 1, learning: 0.7, learned: 0, profile: 0, proven: 0 } as const;
/** One level too hard is discouraging; one level too easy still helps a little. */
const FIT: Record<string, number> = { "0": 1, "1": 0.6, "2": 0.3, "-1": 0.7, "-2": 0.5 };
/** Briefs written for the target career come before equal ones borrowed from another. */
const BORROWED = 0.6;
/** New gaps a pick must practise. A borrowed brief needs more, so it is never offered for two side topics. */
const MIN_GAPS = 2;
const MIN_GAPS_BORROWED = 3;

export type TargetReason = "chosen" | "started" | "closest";

/** The career to plan for: the one asked for, else the career roadmap used most recently. */
export function chooseCareer(requested: string | undefined, snapshot: Pick<LearningSnapshot, "enrollments"> | null, careers: ReadonlySet<string>): { id: string; reason: TargetReason } | null {
  if (requested && careers.has(requested)) return { id: requested, reason: "chosen" };
  const recent = (snapshot?.enrollments ?? []).filter(item => careers.has(item.courseId)).sort((a, b) => Date.parse(b.lastActiveAt) - Date.parse(a.lastActiveAt))[0];
  return recent ? { id: recent.courseId, reason: "started" } : null;
}

/** The project level that fits a career match, in the bands used by the career analysis. */
export const levelFor = (score: number) => LEVELS[score >= 50 ? 2 : score >= 25 ? 1 : 0];

export function planProjects(career: CareerDetail, progress: LearningSnapshot["progress"] | null, limit = 3, candidates: readonly Candidate[] = projectCandidates): ProjectPlan {
  const stateOf = (item: Candidate) => progress?.[item.roadmap.id]?.projects[item.project.id]?.state;
  /** A brief from another career counts only through topics that are the same in both roadmaps. */
  const topicsOf = (item: Candidate) => item.roadmap.id === career.id ? item.topics : item.shared;
  const finished = candidates.filter(item => stateOf(item) === "completed");
  const practised = new Set(finished.flatMap(item => [...topicsOf(item)]));
  const topicIds = new Set(career.topics.map(topic => topic.id));
  const gaps = career.topics.filter(topic => topic.priority !== "optional" && OPEN[topic.evidence] > 0 && !practised.has(topic.id));
  const target = LEVELS.indexOf(levelFor(career.score));

  let open = candidates.filter(item => stateOf(item) !== "completed")
    .map(item => ({ item, gaps: gaps.filter(gap => topicsOf(item).has(gap.id)), building: stateOf(item) === "building" }))
    .filter(entry => entry.gaps.length >= MIN_GAPS);
  const enough = (entry: (typeof open)[number]) => entry.gaps.filter(gap => !taken.has(gap.id)).length >= (entry.item.roadmap.id === career.id ? MIN_GAPS : MIN_GAPS_BORROWED);
  const taken = new Set<string>();
  const picks: ProjectPick[] = [];
  while (picks.length < limit) {
    // Each pick is judged by the gaps the earlier picks do not practise, so three picks work as a plan.
    open = open.filter(enough);
    if (!open.length) break;
    const value = (entry: (typeof open)[number]) => entry.gaps.reduce((sum, gap) => sum + (taken.has(gap.id) ? 0 : WEIGHT[gap.priority] * OPEN[gap.evidence]), 0)
      * FIT[String(LEVELS.indexOf(entry.item.project.level) - target)] * (entry.item.roadmap.id === career.id ? 1 : BORROWED);
    const best = open.reduce((a, b) => {
      if (a.building !== b.building) return a.building ? a : b; // Finish what was started first.
      return value(b) > value(a) ? b : a;
    });
    open = open.filter(entry => entry !== best);
    for (const gap of best.gaps) taken.add(gap.id);
    const { roadmap, project } = best.item;
    picks.push({
      roadmap: { id: roadmap.id, title: roadmap.title, area: roadmap.area },
      project: { id: project.id, title: project.title, summary: project.summary, level: project.level },
      building: best.building, gaps: best.gaps
    });
  }
  picks.sort((a, b) => Number(b.building) - Number(a.building) || LEVELS.indexOf(a.project.level) - LEVELS.indexOf(b.project.level));
  return { picks, covered: taken.size, gaps: gaps.length, finished: finished.filter(item => [...topicsOf(item)].some(id => topicIds.has(id))).length };
}

/** "Practises 5 of your gaps at once: 3 Critical, 2 Important." */
export function pickReason(gaps: readonly CareerTopic[]): string {
  const critical = gaps.filter(gap => gap.priority === "critical").length, important = gaps.length - critical;
  const parts = [critical && `${critical} Critical`, important && `${important} Important`].filter(Boolean);
  return `Practises ${gaps.length} of your gaps at once: ${parts.join(", ")}.`;
}
