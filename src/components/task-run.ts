"use client";

import { profileSchema } from "@/lib/account/schemas";
import type { TopicState } from "@/lib/learning/schema";
import type { LearningSnapshot } from "@/lib/learning/api";
import type { Proposal } from "@/lib/assistant/task-types";
import { resetProgress, saveEnrollment, saveProgress } from "./learning/learning-client";
import { announceChange, canChangeProfile } from "./unsaved-profile-guard";

/**
 * Saves a change the student confirmed. It uses the same functions as the buttons on the pages, with the student's own
 * session, so the same checks and rights apply. `undo` is plain data: it is kept with the message and still works on another page.
 */
export type Undo = { do: "remove_skill"; skill: string } | { do: "unsave_job"; jobId: string } | { do: "leave_roadmap"; courseId: string } | { do: "topic_back"; courseId: string; itemId: string; state: TopicState | null; leave: boolean };
export type Outcome = { ok: true; note?: string; undo: Undo | null } | { ok: false; message: string };

const offline = "The change could not be saved. Check your connection and try again.";
class Refused extends Error {}
async function call(path: string, method = "GET", body?: object) {
  const response = await fetch(`/api/v1/${path}`, { method, cache: "no-store", signal: AbortSignal.timeout(15000), ...(body ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {}) });
  const result = response.status === 204 ? null : await response.json().catch(() => null);
  if (!response.ok) throw new Refused(result?.error?.message ?? offline);
  return { result, status: response.status };
}
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

async function changeSkills(change: (skills: string[]) => string[] | null): Promise<boolean> {
  if (!canChangeProfile()) throw new Refused("You have unsaved changes on this page. Save or discard them first, then press Confirm again.");
  const { result } = await call("profile");
  const skills = change(result.profile.skills);
  if (!skills) return false;
  const next = profileSchema.safeParse({ ...result.profile, skills });
  if (!next.success) throw new Refused(result.profile.name ? "Your profile could not take this skill." : "Add your name on My profile first. A profile needs a name before anything is saved.");
  const saved = await call("profile", "PUT", next.data);
  announceChange({ kind: "profile", profile: saved.result.profile });
  return true;
}
const learning = async () => (await call("learning")).result as LearningSnapshot;
const sure = (saved: { ok: true } | { ok: false; message: string }) => { if (!saved.ok) throw new Refused(saved.message); };
const nothing = (progress: LearningSnapshot["progress"][string] | undefined, except = "") => !progress || (!Object.keys(progress.topics).some(id => id !== except) && !Object.keys(progress.projects).length);

export async function runProposal(task: Proposal): Promise<Outcome> {
  try {
    switch (task.do) {
      case "add_skill": {
        const added = await changeSkills(skills => skills.some(skill => same(skill, task.skill)) ? null : [...skills, task.skill]);
        return { ok: true, note: added ? undefined : "It was already there.", undo: added ? { do: "remove_skill", skill: task.skill } : null };
      }
      case "save_job": {
        const { status } = await call("applications", "POST", { jobId: task.jobId });
        announceChange({ kind: "jobs" });
        return { ok: true, note: status === 201 ? undefined : "It was already saved.", undo: status === 201 ? { do: "unsave_job", jobId: task.jobId } : null };
      }
      case "start_roadmap": {
        if ((await learning()).enrollments.some(item => item.courseId === task.courseId)) return { ok: true, note: "You had already started it.", undo: null };
        sure(await saveEnrollment({ courseId: task.courseId, goalId: task.goalId, level: "new", weeklyHours: 6, format: "mixed" }));
        announceChange({ kind: "learning", courseId: task.courseId });
        return { ok: true, undo: { do: "leave_roadmap", courseId: task.courseId } };
      }
      case "mark_topic": {
        const before = await learning(), state = before.progress[task.courseId]?.topics[task.itemId] ?? null;
        if (state === task.state) return { ok: true, note: "It was already marked.", undo: null };
        sure(await saveProgress({ courseId: task.courseId, kind: "topic", itemId: task.itemId, state: task.state }));
        announceChange({ kind: "learning", courseId: task.courseId, itemId: task.itemId, state: task.state });
        return { ok: true, undo: { do: "topic_back", courseId: task.courseId, itemId: task.itemId, state, leave: !before.enrollments.some(item => item.courseId === task.courseId) } };
      }
    }
  } catch (error) { return { ok: false, message: error instanceof Refused ? error.message : offline }; }
}

export async function runUndo(undo: Undo): Promise<{ ok: boolean; message: string }> {
  try {
    switch (undo.do) {
      case "remove_skill": await changeSkills(skills => skills.some(skill => same(skill, undo.skill)) ? skills.filter(skill => !same(skill, undo.skill)) : null); break;
      case "unsave_job": {
        const { result } = await call("applications");
        const entry = (result.applications as { jobId: string; status: string; revision: string }[]).find(item => item.jobId === undo.jobId);
        if (entry && entry.status !== "Saved") return { ok: false, message: `This job is marked ${entry.status} now, so I left it in your tracker.` };
        if (entry) await call(`applications/${encodeURIComponent(undo.jobId)}`, "DELETE", { revision: entry.revision });
        announceChange({ kind: "jobs" });
        break;
      }
      case "leave_roadmap": {
        // Undo must never delete learning progress made since.
        if (!nothing((await learning()).progress[undo.courseId])) return { ok: false, message: "You already made progress on this roadmap, so I kept it." };
        sure(await resetProgress(undo.courseId));
        announceChange({ kind: "learning", courseId: undo.courseId });
        break;
      }
      case "topic_back": {
        if (undo.leave && nothing((await learning()).progress[undo.courseId], undo.itemId)) sure(await resetProgress(undo.courseId));
        else sure(await saveProgress({ courseId: undo.courseId, kind: "topic", itemId: undo.itemId, state: undo.state }));
        announceChange({ kind: "learning", courseId: undo.courseId, itemId: undo.itemId, state: undo.state });
      }
    }
    return { ok: true, message: "Undone." };
  } catch (error) { return { ok: false, message: error instanceof Refused ? error.message : offline }; }
}
