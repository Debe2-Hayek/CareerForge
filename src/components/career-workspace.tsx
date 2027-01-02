"use client";

import { AppIcon } from "./app-icons";
import Link from "next/link";
import { Applications, type ApplicationExtras, type StepDates, type Week } from "./applications";
import { useAccountTracker } from "./use-account-tracker";
import type { CatalogJob, TrackerData } from "@/lib/tracker/schemas";
import { isCurrentListing, regionLabels, relativeDays } from "@/lib/jobs/display";
import { fieldLabels } from "@/lib/jobs/fields";
import { fitOf, type JobPage, type Seeker } from "@/lib/jobs/search";
import { emptyProfile } from "@/lib/account/schemas";
import { JobSearch } from "./job-search";
import { isLive, JobDetails, JobRow, type AnyJob } from "./job-view";
import type { AccountProfile } from "@/lib/account/schemas";
import { AppShell } from "./app-shell";
import { JobsForYou, NextStep, RecentApplications } from "./overview";
import overview from "./overview.module.css";
import { CareerConstellation } from "./career-constellation";
import { sky as skyOf, type Sky } from "@/lib/constellation";
import type { Journey } from "@/lib/journey";
import { useRouter } from "next/navigation";
import { useEffect, useState, useRef } from "react";
import { matchSkills } from "@/lib/demo-workspace";

type View = "overview" | "jobs" | "applications";
const isCurrentFor = (job: AnyJob) => !isLive(job) || isCurrentListing({ isActive: job.isActive ?? false, isFictional: false, expiresAt: job.expiresAt, fetchedAt: job.fetchedAt, source: job.source });
function postedLabel(job: AnyJob) {
  const posted = relativeDays(job.publishedAt);
  const refreshed = job.source === "careerforge" ? null : relativeDays(job.fetchedAt);
  return [posted && `Posted ${posted}`, refreshed && `checked ${refreshed}`].filter(Boolean).join(" · ");
}

export function CareerWorkspace({ view, account, guest }: { view: View; /** The public job list, for people without an account. */ guest?: JobPage; account?: { id: string; profile: AccountProfile; tracker: TrackerData; journey?: Journey | null; sky?: Sky | null; checks?: string[]; dates?: StepDates; extras?: ApplicationExtras; week?: Week; search?: JobPage; /** The matches were not ready in time, so these are the newest jobs. */ late?: boolean; seeker?: Seeker } }) {
  const [seeker, setSeeker] = useState(account?.seeker ?? null);
  const router = useRouter();
  const remote = useAccountTracker(account?.tracker);
  const catalog = remote.data?.jobs ?? [];
  const tracked = remote.data?.applications ?? [];
  const profile = account?.profile ?? emptyProfile;
  const applications = Object.fromEntries(tracked.map(entry => [entry.jobId, entry.status]));
  const [selected, setSelected] = useState<AnyJob | null>(null);
  const [roleOpen, setRoleOpen] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  useEffect(() => {
    // Open after React has inserted the role's title and controls, so the
    // dialog has its accessible name and initial focus target from the start.
    const dialog = dialogRef.current;
    if (!roleOpen || !selected || !dialog) return;
    if (!dialog.open) dialog.showModal();
    dialog.querySelector<HTMLButtonElement>(".modal-close")?.focus();
  }, [roleOpen, selected]);
  const completion = Math.round([profile.name, profile.headline, profile.location, profile.bio, profile.education, profile.project, profile.skills.length].filter(Boolean).length / 7 * 100);
  // Not while a change is being saved: a disabled control drops the keyboard focus, and a second change is ignored anyway.
  const busy = !!remote.error;
  function openRole(job: AnyJob, trigger: HTMLButtonElement) {
    triggerRef.current = trigger;
    setSelected(job);
    setRoleOpen(true);
  }
  function closeRole() { dialogRef.current?.close(); }
  function restoreRoleFocus() {
    setRoleOpen(false);
    if (triggerRef.current?.isConnected) triggerRef.current.focus();
    else document.getElementById("main-content")?.focus();
  }
  function jobTags(job: AnyJob) {
    const live = isLive(job);
    // A set: an internship's type and level are both "Internship".
    return [...new Set([job.field ? fieldLabels[job.field] : null, job.mode, job.type, live ? job.seniority : "Entry level", job.region ? regionLabels[job.region] : null]
      .filter((tag): tag is string => !!tag && tag !== "Not specified"))];
  }
  /** The skills of a job this person has; the search also counts skills that a listed one shows (Next.js shows React). */
  const owned = (job: AnyJob) => job.matched ?? job.skills.filter(skill => matchSkills(profile.skills, [skill]).score);
  function saveButton(job: AnyJob) {
    const status = applications[job.id];
    return <button className={`icon-button ${status ? "is-saved" : ""}`} aria-label={`${status ? "Remove" : "Save"} ${job.title}`} aria-pressed={!!status} disabled={busy} aria-busy={remote.pending.includes(job.id)} onClick={() => void remote.mutate(job.id)}><Bookmark /></button>;
  }
  const details = (job: AnyJob) => ({ job, tags: jobTags(job), posted: isLive(job) ? postedLabel(job) : "", fit: "isActive" in job ? fitOf(job as CatalogJob, seeker) : null });
  function jobCard(job: AnyJob) {
    const have = owned(job).length;
    const note = !job.skills.length ? "No listed skills were detected in this posting." : guest ? `Asks for ${job.skills.slice(0, 4).join(", ")}${job.skills.length > 4 ? ` and ${job.skills.length - 4} more` : ""}` : `You have ${have} of the ${job.skills.length} skills it asks for`;
    return <JobRow key={job.id} {...details(job)} note={note} onOpen={trigger => openRole(job, trigger)}
      save={guest ? <Link className="icon-button" href="/login" aria-label={`Sign in to save ${job.title}`}><Bookmark /></Link> : saveButton(job)} />;
  }

  return <AppShell pageTitle={{ overview: "Overview", jobs: "Find opportunities", applications: "Applications" }[view]} displayName={profile.name} applicationCount={tracked.length} privateAccount={!!account}>
        {/* On the guided Overview these notes move to the bottom, so the page opens on "Your path". */}
        {remote.error && <div className="account-error" role="alert">{remote.error} <Link href="/login">Sign in</Link></div>}
        {view === "overview" && <>
          {account?.journey ? <NextStep journey={account.journey} firstName={profile.name.trim().split(/\s+/)[0] ?? ""} />
            : <div className="page-heading"><div><h1>Welcome back</h1><p>Your jobs, applications and proof in one place.</p></div></div>}
          <div className={overview.pair}>
            <JobsForYou late={account?.late} jobs={catalog.slice(0, 4)} match={job => fitOf(job, seeker)?.label ?? null} onOpen={openRole} save={saveButton} />
            <RecentApplications entries={tracked} />
          </div>
          <CareerConstellation sky={account?.sky ?? skyOf([...(profile.education ? [{ kind: "degree" as const, title: profile.education, status: "self_declared" as const }] : []), ...profile.skills.map(skill => ({ kind: "skill" as const, title: skill, status: "self_declared" as const }))], completion)} />
        </>}
        {view === "jobs" && (guest ?? account?.search) && <JobSearch initial={(guest ?? account?.search)!} late={account?.late} seeker={account ? seeker : null} onSeeker={setSeeker} savedJobs={tracked.map(entry => entry.job)} card={jobCard} />}
        {view === "applications" && <>
          <Applications entries={tracked} dates={account?.dates ?? {}} extras={account?.extras ?? null} week={account?.week ?? null} name={profile.name} busy={busy} pending={remote.pending} onStatus={(id, status) => void remote.mutate(id, status).then(done => { if (done) router.refresh(); })} onRemove={id => void remote.mutate(id)} />
          <p className="muted-note">Only you see this page. Changing a status here never contacts an employer.</p>
        </>}
        {account && view !== "jobs" && (view !== "overview" || account.journey) && <details className="workspace-data-note"><summary>About your data</summary><p>Matches use your saved account profile. Live listings come from public job sites and employers’ own job boards; demo roles are fictional and labeled. Your jobs are the same on every device; CareerForge never submits applications to real employers.</p><button className="text-button" onClick={() => void remote.refresh()}>Refresh opportunities</button></details>}
        <footer className="page-footer"><span>CareerForge · A little closer to what’s next.</span></footer>
    <dialog ref={dialogRef} className="role-dialog" aria-labelledby="role-title" onClose={restoreRoleFocus} onClick={e => { if (e.target === e.currentTarget) { const rect = e.currentTarget.getBoundingClientRect(); if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom) closeRole(); } }}>{selected && <JobDetails {...details(selected)} owned={owned(selected)} current={isCurrentFor(selected)} guest={!!guest} account={!!account} saved={!!applications[selected.id]} busy={busy} checks={account?.checks ?? []} onToggle={() => void remote.mutate(selected.id)} onClose={closeRole} />}</dialog>
  </AppShell>;
}

const Bookmark = () => <AppIcon name="bookmark" />;
