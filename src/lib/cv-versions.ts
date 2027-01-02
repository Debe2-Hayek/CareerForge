import { z } from "zod";
import { builderStateSchema, type BuilderState } from "./portfolio-site";

// Earlier versions of the main CV: what a stored version looks like, and what changed between two of them, in plain words.

/** A CV without its photo, which is stored apart; `photoHash` tells two photos from each other. */
export type CvContent = { state: Omit<BuilderState, "photo">; photoHash: string | null };
const contentSchema = z.object({ state: builderStateSchema.omit({ photo: true }), photoHash: z.string().nullable() });
const applicationSchema = z.object({ jobId: z.string(), title: z.string(), company: z.string(), on: z.string() });
export const storedVersionsSchema = z.object({
  current: contentSchema.extend({ editedAt: z.string(), revision: z.uuid() }).nullable(),
  versions: z.array(contentSchema.extend({ id: z.uuid(), name: z.string().nullable(), applications: z.array(applicationSchema), editedAt: z.string() }))
});
export type StoredVersions = z.infer<typeof storedVersionsSchema>;

export type CvVersion = {
  id: string; name: string | null; editedAt: string; applications: { title: string; company: string; on: string }[];
  /** What this version changed compared with the one before it. Empty for the oldest one kept. */
  changes: string[];
  /** What the student changed after it, up to the CV as it is now. Empty means it is the same as now. */
  since: string[];
};
export type CvVersionList = { current: { editedAt: string; revision: string; changes: string[] } | null; versions: CvVersion[] };

export const versionWriteSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("keep"), name: z.string().trim().min(1).max(80) }).strict(),
  z.object({ action: z.literal("rename"), id: z.uuid(), name: z.string().trim().max(80) }).strict(),
  z.object({ action: z.literal("restore"), id: z.uuid(), revision: z.uuid() }).strict(),
  z.object({ action: z.literal("delete"), id: z.uuid() }).strict()
]);
export type VersionWrite = z.infer<typeof versionWriteSchema>;

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const names = (list: string[]) => list.length > 4 ? `${list.slice(0, 3).join(", ")} and ${list.length - 3} more` : list.join(", ");
const filled = (parts: (string | undefined)[], join: string) => parts.map(part => part?.trim()).filter(Boolean).join(join);

/** Compares two lists of jobs, degrees or projects. An entry whose title changed is still the same entry if another key field matches. */
function entries<T>(word: string, before: readonly T[], after: readonly T[], keys: (item: T) => (string | undefined)[], label: (item: T) => string): string[] {
  const left = [...before], added: T[] = [], edited: T[] = [];
  const take = (item: T, matches: (other: T) => boolean) => { const at = left.findIndex(matches); return at < 0 ? null : left.splice(at, 1)[0]; };
  // Unchanged entries first, so that they cannot be taken for the old form of an edited one.
  const open = after.filter(item => !take(item, other => same(item, other)));
  for (const item of open) {
    const mine = keys(item);
    if (take(item, other => keys(other).some((key, i) => !!key?.trim() && key === mine[i]))) edited.push(item); else added.push(item);
  }
  const say = (verb: string, list: T[]) => list.length ? [`${verb} ${word}: ${names(list.map(item => label(item) || "untitled"))}`] : [];
  return [...say("Added", added), ...say("Edited", edited), ...say("Removed", left)];
}
function words(word: string, before: readonly string[], after: readonly string[]): string[] {
  const clean = (list: readonly string[]) => list.map(item => item.trim()).filter(Boolean);
  const a = clean(before), b = clean(after), added = b.filter(item => !a.includes(item)), removed = a.filter(item => !b.includes(item));
  return [...(added.length ? [`Added ${word}: ${names(added)}`] : []), ...(removed.length ? [`Removed ${word}: ${names(removed)}`] : []),
    ...(!added.length && !removed.length && !same(a, b) ? [`Reordered ${word}`] : [])];
}

const STYLE = { bullet: "Professional bullet", modern: "Modern", ats: "International" } as const;

/** What changed from one CV to a later one, most important first. */
export function cvChanges(before: CvContent, after: CvContent): string[] {
  const [a, b] = [before.state.data, after.state.data];
  const contact = (["email", "phone", "linkedin", "github", "website", "location"] as const).filter(key => !same(a[key], b[key]));
  const job = (item: { title: string; company: string }) => filled([item.title, item.company], " at ");
  const changes = [
    ...(a.name !== b.name ? ["Changed the name"] : []),
    ...(a.role !== b.role ? [b.role.trim() ? `Changed the title to “${b.role.trim()}”` : "Removed the title"] : []),
    ...(a.summary !== b.summary ? ["Edited the summary"] : []),
    ...entries("work", a.experience, b.experience, item => [item.company, item.title], job),
    ...entries("activity", a.activities, b.activities, item => [item.company, item.title], job),
    ...entries("education", a.education, b.education, item => [item.school, item.degree], item => filled([item.degree, item.school], ", ")),
    ...entries("project", a.projects, b.projects, item => [item.name, item.description], item => item.name.trim()),
    ...words("skills", a.skills, b.skills), ...words("languages", a.languages, b.languages),
    ...((a.interests ?? "") !== (b.interests ?? "") ? ["Edited the interests"] : []),
    ...(contact.length ? ["Changed the contact details"] : []),
    ...(before.photoHash !== after.photoHash ? [after.photoHash ? before.photoHash ? "Changed the photo" : "Added a photo" : "Removed the photo"] : []),
    ...(before.state.cvStyle !== after.state.cvStyle ? [`Changed the CV style to ${STYLE[after.state.cvStyle]}`] : []),
    ...(before.state.cvPhoto !== after.state.cvPhoto ? [after.state.cvPhoto ? "Showed the photo on the CV" : "Hid the photo on the CV"] : []),
    ...((["theme", "custom", "mode"] as const).some(key => before.state[key] !== after.state[key]) ? ["Changed the portfolio colours"] : [])
  ];
  if (!changes.length && !same(a, b)) changes.push("Changed the order or layout");
  if (before.state.notes !== after.state.notes) changes.push("Edited your private notes");
  return changes;
}

export function describeVersions(stored: StoredVersions): CvVersionList {
  const { current, versions } = stored;
  return {
    current: current && { editedAt: current.editedAt, revision: current.revision, changes: versions[0] ? cvChanges(versions[0], current) : [] },
    versions: versions.map((version, i) => ({
      id: version.id, name: version.name, editedAt: version.editedAt, applications: version.applications.map(({ title, company, on }) => ({ title, company, on })),
      changes: versions[i + 1] ? cvChanges(versions[i + 1], version) : [], since: current ? cvChanges(version, current) : []
    }))
  };
}
