"use client";

import { statusWords } from "@/lib/tracker/next-step";
import { profileSchema } from "@/lib/account/schemas";
import type { TopicState } from "@/lib/learning/schema";
import type { LearningSnapshot } from "@/lib/learning/api";
import { fieldNames } from "@/lib/assistant/fields";
import type { ProfileField, Proposal, RecordDraft } from "@/lib/assistant/task-types";
import type { AccountProfile } from "@/lib/account/schemas";
import type { ApplicationStatus } from "@/lib/demo-workspace";
import { resetProgress, saveEnrollment, saveProgress } from "./learning/learning-client";
import { announceChange, canChangeProfile } from "./unsaved-profile-guard";

/**
 * Saves a change the student confirmed. It uses the same functions as the buttons on the pages, with the student's own
 * session, so the same checks and rights apply. `undo` is plain data: it is kept with the message and still works on another page.
 */
export type Undo = { do: "remove_skill"; skill: string } | { do: "skill_back"; skill: string; at: number } | { do: "field_back"; field: ProfileField; before: string; now: string }
  | { do: "remove_record"; kind: RecordDraft["kind"]; id: string; revision: string } | { do: "status_back"; jobId: string; before: ApplicationStatus; now: ApplicationStatus } | { do: "unsave_job"; jobId: string } | { do: "leave_roadmap"; courseId: string } | { do: "topic_back"; courseId: string; itemId: string; state: TopicState | null; leave: boolean };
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

async function changeProfile(change: (profile: AccountProfile) => Partial<AccountProfile> | null): Promise<boolean> {
  if (!canChangeProfile()) throw new Refused("You have unsaved changes on this page. Save or discard them first, then press Confirm again.");
  const { result } = await call("profile");
  const changed = change(result.profile);
  if (!changed) return false;
  const next = profileSchema.safeParse({ ...result.profile, ...changed });
  if (!next.success) throw new Refused(result.profile.name || changed.name ? "Your profile could not take this change." : "Add your name on My profile first. A profile needs a name before anything is saved.");
  const saved = await call("profile", "PUT", next.data);
  announceChange({ kind: "profile", profile: saved.result.profile });
  return true;
}
const changeSkills = (change: (skills: string[]) => string[] | null) => changeProfile(profile => { const skills = change(profile.skills); return skills && { skills }; });
const application = async (jobId: string) => ((await call("applications")).result.applications as { jobId: string; status: ApplicationStatus; revision: string }[]).find(item => item.jobId === jobId);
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
      case "remove_skill": {
        let at = -1;
        const gone = await changeSkills(skills => { at = skills.findIndex(skill => same(skill, task.skill)); return at < 0 ? null : skills.filter((_, i) => i !== at); });
        return { ok: true, note: gone ? undefined : "It was not there any more.", undo: gone ? { do: "skill_back", skill: task.skill, at } : null };
      }
      case "set_field": {
        const value = task.value.trim();
        const saved = await changeProfile(profile => {
          // Written somewhere else since the card was made: never overwrite words the student has not seen here.
          if (!same(profile[task.field], task.before) && !same(profile[task.field], value)) throw new Refused(`Your ${fieldNames[task.field]} changed in the meantime. Ask me again, and I will show you the newest one.`);
          return profile[task.field] === value ? null : { [task.field]: value };
        });
        return { ok: true, note: saved ? undefined : "It already said that.", undo: saved ? { do: "field_back", field: task.field, before: task.before, now: value } : null };
      }
      case "add_record": {
        const { kind, title, place, startDate, endDate, isCurrent, requestId } = task, dates = { startDate, endDate: isCurrent ? null : endDate, isCurrent };
        const { result, status } = await call(kind, "POST", { requestId, ...dates, ...(kind === "experience" ? { role: title.trim(), company: place.trim(), description: "" } : { degree: title.trim(), institution: place.trim(), gpa: null, gpaScale: null }) });
        announceChange({ kind: "history" });
        return { ok: true, note: status === 201 ? undefined : "It was already saved.", undo: { do: "remove_record", kind, id: result.record.id, revision: result.record.revision } };
      }
      case "set_status": {
        const entry = await application(task.jobId);
        if (!entry) return { ok: false, message: "This job is not in My jobs any more." };
        if (entry.status === task.status) return { ok: true, note: "It was already marked.", undo: null };
        await call(`applications/${encodeURIComponent(task.jobId)}`, "PATCH", { revision: entry.revision, status: task.status });
        announceChange({ kind: "jobs" });
        return { ok: true, undo: { do: "status_back", jobId: task.jobId, before: entry.status, now: task.status } };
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
      case "skill_back": await changeSkills(skills => skills.some(skill => same(skill, undo.skill)) ? null : skills.toSpliced(undo.at, 0, undo.skill)); break;
      case "field_back": {
        let kept = false;
        await changeProfile(profile => { if (!same(profile[undo.field], undo.now)) { kept = !same(profile[undo.field], undo.before); return null; } return { [undo.field]: undo.before }; });
        if (kept) return { ok: false, message: `You changed your ${fieldNames[undo.field]} since, so I kept your words.` };
        break;
      }
      case "remove_record": {
        const { result } = await call(undo.kind), record = (result.records as { id: string; revision: string }[]).find(item => item.id === undo.id);
        if (record && record.revision !== undo.revision) return { ok: false, message: "You edited it since, so I kept it. You can delete it on Education & experience." };
        if (record) await call(`${undo.kind}/${undo.id}`, "DELETE", { revision: undo.revision });
        announceChange({ kind: "history" });
        break;
      }
      case "status_back": {
        const entry = await application(undo.jobId);
        if (entry && entry.status !== undo.now) return { ok: false, message: `This job is marked ${statusWords[entry.status]} now, so I left it.` };
        if (entry) await call(`applications/${encodeURIComponent(undo.jobId)}`, "PATCH", { revision: entry.revision, status: undo.before });
        announceChange({ kind: "jobs" });
        break;
      }
      case "unsave_job": {
        const { result } = await call("applications");
        const entry = (result.applications as { jobId: string; status: string; revision: string }[]).find(item => item.jobId === undo.jobId);
        if (entry && entry.status !== "Saved") return { ok: false, message: `This job is marked ${statusWords[entry.status as keyof typeof statusWords] ?? entry.status} now, so I left it in My jobs.` };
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
