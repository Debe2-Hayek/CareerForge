import { z } from "zod";
import type { IconName } from "@/components/app-icons";
import { sourceLabels } from "@/lib/jobs/display";
import { sourceNames, tiers, type Tier } from "./sources";

/** The words for each line of the action log. Every action the database writes has a line here (checked by a test). Browser-safe. */
export const actions: Record<string, string> = {
  "job.added": "added a job", "job.edited": "edited a job", "job.hidden": "hid a job", "job.shown": "showed a job again", "job.deleted": "deleted a job",
  "source.changed": "changed a job source",
  "career.added": "added a career", "career.edited": "edited a career", "career.hidden": "hid a career", "career.shown": "showed a career again", "career.deleted": "deleted a career", "career.reset": "put a career back to its standard",
  "skill.added": "added a skill", "skill.edited": "changed the spellings of a skill", "skill.deleted": "deleted a skill",
  "course.added": "added a course", "course.edited": "edited a course", "course.hidden": "hid a course", "course.shown": "showed a course again", "course.deleted": "deleted a course",
  "proof.approved": "accepted a proof", "proof.rejected": "refused a proof",
  "interview.approved": "accepted a project interview", "interview.rejected": "refused a project interview",
  "check.drafted": "drafted a skill check", "check.edited": "edited a skill check draft", "check.published": "published a skill check", "check.discarded": "discarded a skill check draft",
  "workshop.created": "created a workshop", "workshop.updated": "edited a workshop", "workshop.trainer_assigned": "changed a workshop's trainer", "workshop.completion_marked": "recorded attendance", "workshop.issued": "issued a certificate", "workshop.revoked": "withdrew a certificate"
};
export const areas = { job: "Jobs", source: "Sources", career: "Careers", skill: "Skills", course: "Courses", proof: "Proof", interview: "Interviews", check: "Skill checks", workshop: "Workshops" } as const;
export type LogArea = keyof typeof areas;
export const areaIcons: Record<LogArea, IconName> = { job: "jobs", source: "share", career: "compass", skill: "spark", course: "roadmap", proof: "shield", interview: "projects", check: "checks", workshop: "workshops" };
export const LOG_PAGE = 40;

export const logEntrySchema = z.object({ id: z.number(), at: z.string(), actor: z.string().nullable(), action: z.string(), target: z.string(), targetId: z.string().nullable(), detail: z.record(z.string(), z.unknown()) });
export type LogEntry = z.infer<typeof logEntrySchema>;

const fields: Record<string, string> = { tagline: "Short text", titles: "Job titles", priorities: "Importance of topics", spellings: "Spellings", author: "Teacher", topic: "Subject", url: "Link", title: "Title", company: "Company", location: "Place", work_mode: "Work mode", employment_type: "Type", experience_level: "Level", field: "Field", region: "Region", skills: "Skills", description: "Description", salary_text: "Salary", apply_url: "Link", expires_at: "Last day", tier: "Applications", enabled: "Import" };
function shown(name: string, value: unknown): string {
  if (value === null || value === undefined || value === "") return "nothing";
  if (name === "tier") return tiers[Number(value) as Tier]?.name ?? String(value);
  if (name === "enabled") return value === true || value === "true" ? "on" : "off";
  if (name === "expires_at") return new Date(String(value)).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Beirut" });
  if (name === "priorities") { try { const list = Object.values(JSON.parse(String(value)) as object).length; return list ? `${list} changed` : "standard"; } catch { return "changed"; } }
  if (name === "skills" && String(value).includes('"priority"')) { try { return (JSON.parse(String(value)) as { name: string }[]).map(item => item.name).join(", "); } catch { return `${[...String(value).matchAll(/"name": ?"([^"]+)"/g)].map(match => match[1]).join(", ")}…`; } }
  if (name === "skills" || name === "titles") { try { return (JSON.parse(String(value)) as string[]).join(", "); } catch { return `${String(value).replace(/[[\]"]/g, "")}…`; } }
  const text = String(value).replace(/\s+/g, " ");
  return text.length > 90 ? `${text.slice(0, 90)}…` : text;
}
const change = z.record(z.string(), z.object({ from: z.unknown(), to: z.unknown() }));

/** One line of the log in words, with what changed. */
export function logText(entry: LogEntry): { did: string; target: string; details: string[] } {
  const changes = change.safeParse(entry.detail.changes), area = entry.action.split(".")[0];
  const details = Object.entries(changes.success ? changes.data : {}).map(([name, { from, to }]) => name === "description" ? "Description changed" : `${fields[name] ?? name}: ${shown(name, from)} → ${shown(name, to)}`);
  if (typeof entry.detail.jobs === "number") details.push(`Marked on ${entry.detail.jobs} open ${entry.detail.jobs === 1 ? "job" : "jobs"}`);
  if (typeof entry.detail.note === "string") details.push(`Reason: ${entry.detail.note}`);
  if (entry.detail.practice === true) details.push("Practice job");
  if (typeof entry.detail.version === "number") details.push(`Version ${entry.detail.version}`);
  return { did: actions[entry.action] ?? entry.action, target: area === "source" ? sourceNames[entry.target] ?? sourceLabels[entry.target] ?? entry.target : entry.target, details };
}
