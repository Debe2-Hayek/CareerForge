"use client";

import Link from "next/link";
import { useAccountTracker } from "./use-account-tracker";
import type { CatalogJob, TrackerData } from "@/lib/tracker/schemas";
import { checkHref, findCheck } from "@/lib/skill-checks";
import { isCurrentListing, regionLabels, relativeDays, sourceLabels } from "@/lib/jobs/display";
import { fieldLabels } from "@/lib/jobs/fields";
import { fitOf, type JobPage, type Seeker } from "@/lib/jobs/search";
import { emptyProfile } from "@/lib/account/schemas";
import { JobSearch } from "./job-search";
import type { AccountProfile } from "@/lib/account/schemas";
import { AppShell } from "./app-shell";
import { ProfileIdentity } from "./career-visuals";
import { JourneyPath } from "./journey-path";
import { CareerConstellation } from "./career-constellation";
import { sky as skyOf, type Sky } from "@/lib/constellation";
import type { Journey } from "@/lib/journey";
import { useEffect, useState, useSyncExternalStore, useRef, type FormEvent } from "react";
import { initialWorkspace, jobs, matchSkills, readWorkspace, statuses, type Job, type Workspace } from "@/lib/demo-workspace";

type View = "overview" | "profile" | "jobs" | "applications";
const storageKey = "careerforge-demo-v1";
function subscribe(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener("careerforge-update", callback);
  return () => { window.removeEventListener("storage", callback); window.removeEventListener("careerforge-update", callback); };
}
function snapshot(key: string) { try { return localStorage.getItem(key); } catch { return null; } }
function serverSnapshot() { return null; }
type AnyJob = Job & Partial<CatalogJob>;
const isLive = (job: AnyJob) => !!job.source && job.source !== "fictional";
/** Sites that list other employers' jobs; the rest are the employer's own job board. */
const jobSites = new Set(["himalayas", "jobicy", "remotive", "arbeitnow", "jooble"]);
const isCurrentFor = (job: AnyJob) => !isLive(job) || isCurrentListing({ isActive: job.isActive ?? false, isFictional: false, expiresAt: job.expiresAt, fetchedAt: job.fetchedAt });
function postedLabel(job: AnyJob) {
  const posted = relativeDays(job.publishedAt);
  const refreshed = relativeDays(job.fetchedAt);
  return [posted && `Posted ${posted}`, refreshed && `checked ${refreshed}`].filter(Boolean).join(" · ");
}

export function CareerWorkspace({ view, account, guest }: { view: View; /** The public job list, for people without an account. */ guest?: JobPage; account?: { id: string; profile: AccountProfile; tracker: TrackerData; journey?: Journey | null; sky?: Sky | null; checks?: string[]; search?: JobPage; seeker?: Seeker } }) {
  const [seeker, setSeeker] = useState(account?.seeker ?? null);
  const remote = useAccountTracker(account?.tracker);
  const catalog = remote.data?.jobs ?? jobs;
  const allJobs = [...new Map([...catalog, ...(remote.data?.applications.map(entry => entry.job) ?? [])].map(job => [job.id, job])).values()];
  const raw = useSyncExternalStore(subscribe, () => account ? null : snapshot(storageKey), serverSnapshot);
  const [notice, setNotice] = useState("");
  const [temporary, setTemporary] = useState<Workspace | null>(null);
  const workspace = account
    ? { profile: account.profile, applications: Object.fromEntries((remote.data?.applications ?? []).map(entry => [entry.jobId, entry.status])) }
    : guest ? { profile: emptyProfile, applications: {} as Workspace["applications"] } : temporary ?? readWorkspace(raw);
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
  const profile = workspace.profile;
  const entries = Object.entries(workspace.applications);
  const completion = Math.round([profile.name, profile.headline, profile.location, profile.bio, profile.education, profile.project, profile.skills.length].filter(Boolean).length / 7 * 100);
  const initials = profile.name.split(" ").filter(Boolean).map(n => n[0]).slice(0, 2).join("") || "You";

  function save(next: Workspace, message: string) {
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
      setTemporary(null);
      window.dispatchEvent(new Event("careerforge-update"));
      setNotice(message);
    } catch {
      setTemporary(next);
      setNotice("Browser storage is unavailable. Changes will last until you leave this page.");
    }
  }
  function toggleSaved(job: AnyJob) {
    if (account) { void remote.mutate(job.id); return; }
    const applications = { ...workspace.applications };
    if (applications[job.id]) delete applications[job.id];
    else applications[job.id] = "Saved";
    save({ ...workspace, applications }, applications[job.id] ? "Opportunity saved to your tracker." : "Opportunity removed from your tracker.");
  }
  function submitProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const text = (name: string) => String(fields.get(name) ?? "").trim();
    save({ ...workspace, profile: { name: text("name"), headline: text("headline"), location: text("location"), bio: text("bio"), education: text("education"), project: text("project"), skills: [...new Set(text("skills").split(",").map(s => s.trim()).filter(Boolean))] } }, "Profile saved in this browser. Your skill matches are up to date.");
  }
  function changeStatus(job: Job, status: (typeof statuses)[number]) {
    if (account) { void remote.mutate(job.id, status); return; }
    save({ ...workspace, applications: { ...workspace.applications, [job.id]: status } }, "Application status updated in this browser.");
  }
  function busy(id: string) { return !!account && (!!remote.error || remote.pending.includes(id)); }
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
    return [...new Set([job.field && job.field !== "other" ? fieldLabels[job.field] : null, job.mode, job.type, live ? job.seniority : "Entry level", job.region ? regionLabels[job.region] : null]
      .filter((tag): tag is string => !!tag && tag !== "Not specified"))];
  }
  /** The skills of a job this person has; the search also counts skills that a listed one shows (Next.js shows React). */
  const owned = (job: AnyJob) => job.matched ?? job.skills.filter(skill => matchSkills(profile.skills, [skill]).score);
  function jobCard(job: AnyJob) {
    const have = owned(job).length, score = job.skills.length ? Math.round(have / job.skills.length * 100) : 0;
    const fit = "isActive" in job ? fitOf(job as CatalogJob, seeker) : null;
    const status = workspace.applications[job.id];
    const live = isLive(job);
    const posted = live ? postedLabel(job) : "";
    return <article className={`job-card ${live ? "is-live" : ""}`} key={job.id}>
      <div className="job-top"><span className={`company-mark ${job.color}`}>{job.initials}</span><span className="job-company">{job.company}<small>{live ? `Live listing · via ${sourceLabels[job.source!] ?? job.source}` : "Fictional company"}</small></span>{guest ? <Link className="icon-button" href="/login" aria-label={`Sign in to save ${job.title}`}><Bookmark /></Link> : <button className={`icon-button ${status ? "is-saved" : ""}`} aria-label={`${status ? "Remove" : "Save"} ${job.title}`} aria-pressed={!!status} disabled={busy(job.id)} aria-busy={remote.pending.includes(job.id)} onClick={() => toggleSaved(job)}><Bookmark /></button>}</div>
      <button className="job-title" onClick={e => openRole(job, e.currentTarget)}>{job.title}</button>
      <p className="job-description">{job.description}</p>
      <p className="job-location">⌖ {job.location}{posted && <small className="job-posted"> · {posted}</small>}</p>
      <div className="tag-row">{jobTags(job).map(tag => <span className="tag" key={tag}>{tag}</span>)}</div>
      {job.skills.length ? <>
        <div className="job-skill-list">{job.skills.slice(0, 3).map(skill => <span key={skill}>{skill}</span>)}{job.skills.length > 3 && <span>+{job.skills.length - 3}</span>}</div>
        {!guest && !fit && <div className="skill-match-track" aria-hidden="true"><span style={{ width: `${score}%` }} /></div>}
      </> : <p className="job-no-skills">No listed skills were detected in this posting.</p>}
      {fit && <p className="job-fit" data-fit={fit.label.split(" ")[0].toLowerCase()}><strong>{fit.label}</strong>{fit.reasons.length > 0 && <span>{fit.reasons.join(" · ")}</span>}</p>}
      <div className="job-bottom">{!guest && !fit && <span className={`match ${score >= 70 ? "strong" : ""}`}><span className="match-dot" />{job.skills.length ? `${score}% skill match · ${have}/${job.skills.length}` : "No skills to compare"}</span>}<button className="text-button" onClick={e => openRole(job, e.currentTarget)}>View role <span aria-hidden="true">↗</span></button></div>
    </article>;
  }

  return <AppShell pageTitle={{ overview: "Overview", profile: "My profile", jobs: "Find opportunities", applications: "Applications" }[view]} displayName={profile.name} applicationCount={entries.length} privateAccount={!!account}>
        {/* On the guided Overview these notes move to the bottom, so the page opens on "Your path". */}
        {!account && !guest && <><div className={`demo-info ${account ? "account-workspace-info" : ""}`}>{account ? "Matches use your saved account profile. Live listings come from Himalayas and public employer job boards; demo roles are fictional and labeled. Your tracker syncs to your account; CareerForge never submits applications for you." : "Fictional jobs. Sample profile. Edits stay in this browser; no applications are submitted."}</div>
        {account && <div className="tracker-sync-info"><p>Your online tracker syncs across devices. Earlier browser-only saves remain on this device and were not imported.</p><button className="text-button" onClick={() => void remote.refresh()}>Refresh opportunities</button></div>}</>}
        {remote.error && <div className="account-error" role="alert">{remote.error} <Link href="/login">Sign in</Link></div>}
        {remote.message && <div className="notice" role="status">{remote.message}</div>}
        {notice && <div className="notice" role="status">✓ {notice}<button aria-label="Dismiss notification" onClick={() => setNotice("")}>×</button></div>}
        {view === "overview" && <>
          {account?.journey ? <JourneyPath journey={account.journey} firstName={profile.name.trim().split(/\s+/)[0] ?? ""} />
            : <div className="page-heading"><div><p className="eyebrow">Your next chapter</p><h1>Make your next <em>move.</em></h1><p>Build the skills. Find your direction. Ship your next chapter.</p></div><Link className="button primary" href="/jobs">Explore opportunities <span>↗</span></Link></div>}
          {account?.sky && account.journey ? <CareerConstellation sky={account.sky} action={account.journey.action} />
            : <CareerConstellation sky={skyOf([...(profile.education ? [{ kind: "degree" as const, title: profile.education, status: "self_declared" as const }] : []), ...profile.skills.map(skill => ({ kind: "skill" as const, title: skill, status: "self_declared" as const }))], completion)}
              action={{ eyebrow: "", title: "", text: "", href: account ? "/account" : "/profile", label: completion ? "Continue your profile" : "Build your profile" }} />}
          <section className="stats-grid" aria-label="Workspace summary">{[{ label: "Profile completeness", value: `${completion}%`, hint: "Give your story a strong foundation", icon: "◎" }, { label: "Your skill toolkit", value: profile.skills.length, hint: "Self-reported skills to build on", icon: "✧" }, { label: "Tracked opportunities", value: entries.length, hint: "Possibilities worth coming back to", icon: "▣" }, { label: "Applications in motion", value: entries.filter(([, s]) => s !== "Saved" && s !== "Rejected").length, hint: "Every step forward counts", icon: "↗" }].map(stat => <article className="stat-card" key={stat.label}><div className="stat-label">{stat.label}<span aria-hidden="true">{stat.icon}</span></div><strong>{stat.value}</strong><p>{stat.hint}</p></article>)}</section>
          <div className="dashboard-columns"><section><div className="section-heading"><div><h2>Possibilities to explore</h2><p>Roles connected to your skills.</p></div><Link className="text-button" href="/jobs">View all ↗</Link></div><div className="job-grid compact">{(catalog as AnyJob[]).slice(0, 2).map(jobCard)}</div><div className="matching-note"><span>✧</span><p>Clarity, not guesswork. Matches compare your self-reported skills with each role’s listed skills.</p></div></section><section className="next-step"><span className="eyebrow">Your next small step</span><h2>Let your work<br />tell your story.</h2><p>A project is more than a line on your profile. It shows how you think, build, and solve problems.</p><div className="step-check"><span>01</span><div><strong>Add a project you’re proud of</strong><small>What did you build? What did you learn?</small></div></div><Link className="text-button" href={account ? "/account" : "/profile"}>Update your profile ↗</Link></section></div>
        </>}
        {view === "jobs" && (guest ?? account?.search) && <JobSearch initial={(guest ?? account?.search)!} seeker={account ? seeker : null} onSeeker={setSeeker} savedJobs={remote.data?.applications.map(entry => entry.job) ?? []} card={jobCard} />}
        {view === "profile" && <>
          <div className="page-heading"><div><p className="eyebrow">Your story, taking shape</p><h1>Start with you<span>.</span></h1><p>Bring your experience, curiosity, and skills into one place.</p></div><span className="outline-label">{completion}% complete</span></div>
          <ProfileIdentity name={profile.name} headline={profile.headline} location={profile.location} skillCount={profile.skills.length} /><div className="profile-layout"><form className="panel profile-form" onSubmit={submitProfile} key={JSON.stringify(profile)}><div className="section-heading"><div><h2>The essentials</h2><p>Edit this sample profile to make the demo your own.</p></div><span className="avatar profile-avatar">{initials}</span></div><div className="form-grid"><label>Full name<input name="name" required maxLength={100} defaultValue={profile.name} autoComplete="name" /></label><label>Location<input name="location" maxLength={120} defaultValue={profile.location} autoComplete="address-level2" /></label><label className="full-field">Your headline<input name="headline" maxLength={160} defaultValue={profile.headline} placeholder="What are you working toward?" /></label><label className="full-field">A little about you<textarea name="bio" rows={3} maxLength={1000} defaultValue={profile.bio} /></label><label className="full-field">Education<input name="education" maxLength={240} defaultValue={profile.education} placeholder="Degree, university, expected graduation" /></label><label className="full-field">Featured project<textarea name="project" rows={3} maxLength={1000} defaultValue={profile.project} placeholder="What did you build, and what tools did you use?" /></label><label className="full-field">Your skills<input name="skills" aria-label="Your skills" aria-describedby="skills-help" maxLength={500} defaultValue={profile.skills.join(", ")} /><small id="skills-help">Separate skills with commas. Skills are self-reported.</small></label></div><div className="form-footer"><span>Saved on this browser only</span><button className="button primary" type="submit">Save profile ✓</button></div></form><aside className="profile-aside"><section className="panel"><span className="eyebrow">Your skill toolkit</span><h2>Every skill is a starting point.</h2><div className="tag-row skill-tags">{profile.skills.length ? profile.skills.map(skill => <span className="tag" key={skill}>{skill}</span>) : <p>Add your first skill to see relevant matches.</p>}</div><p className="muted-note">Self-reported · No assessments or verification performed.</p><Link href="/jobs" className="text-button">See your matches ↗</Link></section><section className="profile-tip"><span>✧</span><h3>Keep it real. Keep it you.</h3><p>Include tools you’ve actually used and projects you can talk about. You don’t need to know everything to take your first step.</p></section></aside></div>
        </>}
        {view === "applications" && <>
          <div className="page-heading"><div><p className="eyebrow">One step at a time</p><h1>Keep things moving<span>.</span></h1><p>A little organization for your next big opportunity.</p></div><div className="heading-actions">{account && <Link href="/application-insights" className="button soft">See what works</Link>}<Link href="/jobs" className="button primary">Find a role ↗</Link></div></div>
          <div className="pipeline">{statuses.map(status => <div key={status}><span className={`status-dot status-${status.toLowerCase()}`} /><span>{status}</span><strong>{entries.filter(([, s]) => s === status).length}</strong></div>)}</div>
          {entries.length ? <section className="panel tracker"><div className="section-heading"><div><h2>Your opportunities</h2><p>Update statuses manually as your search progresses.</p></div></div>{allJobs.filter(j => workspace.applications[j.id]).map(job => <article className="tracker-row" key={job.id}><span className={`company-mark ${job.color}`}>{job.initials}</span><div className="tracker-role"><button className="job-title" onClick={e => openRole(job, e.currentTarget)}>{job.title}</button><p>{job.company} · {job.location}{("isActive" in job && !job.isActive) || !isCurrentFor(job) ? " · No longer active" : ""}</p></div><label className="status-select"><span className="sr-only">Status for {job.title}</span><select value={workspace.applications[job.id]} disabled={busy(job.id)} onChange={e => changeStatus(job, e.target.value as (typeof statuses)[number])}>{statuses.map(status => <option key={status}>{status}</option>)}</select></label><button className="remove-button" disabled={busy(job.id)} onClick={() => toggleSaved(job)} aria-label={`Remove ${job.title} from tracker`}>×</button></article>)}</section> : <div className="empty-state"><span className="empty-icon">↗</span><h2>Your next chapter is still unwritten.</h2><p>Save an opportunity that catches your eye.<br />Keep track of every next step right here.</p><Link href="/jobs" className="button primary">Explore opportunities ↗</Link></div>}
          <p className="muted-note">Only you see this tracker. Changing a status here never contacts an employer.</p>
        </>}
        {account && view !== "jobs" && (view !== "overview" || account.journey) && <details className="workspace-data-note"><summary>About your data</summary><p>Matches use your saved account profile. Live listings come from public job sites and employers’ own job boards; demo roles are fictional and labeled. Your tracker syncs across devices; CareerForge never submits applications to real employers.</p><button className="text-button" onClick={() => void remote.refresh()}>Refresh opportunities</button></details>}
        <footer className="page-footer"><span>CareerForge <span className="footer-dot">✳</span> A little closer to what’s next.</span>{!account && !guest && <button onClick={() => { if (window.confirm("Reset your demo profile and tracker? This only clears CareerForge demo data in this browser.")) save(initialWorkspace, "Demo workspace reset."); }}>Reset demo</button>}</footer>
    <dialog ref={dialogRef} className="role-dialog" aria-labelledby="role-title" onClose={restoreRoleFocus} onClick={e => { if (e.target === e.currentTarget) { const rect = e.currentTarget.getBoundingClientRect(); if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom) closeRole(); } }}>{selected && <><button className="modal-close" onClick={closeRole} aria-label="Close role details">×</button><span className={`company-mark ${selected.color}`}>{selected.initials}</span><p className="eyebrow">{isLive(selected) ? `Live listing · via ${(sourceLabels[selected.source!] ?? selected.source!)}` : "Fictional demo opportunity"}</p><h2 id="role-title">{selected.title}</h2><p>{selected.company} · {selected.location}</p><div className="tag-row">{jobTags(selected).map(tag => <span className="tag" key={tag}>{tag}</span>)}</div>
      {isLive(selected) && <p className="muted-note role-provenance">{[postedLabel(selected), selected.salaryText && `Salary listed: ${selected.salaryText}`, selected.expiresAt && `Listed until ${new Date(selected.expiresAt).toLocaleDateString()}`].filter(Boolean).join(" · ")}{!isCurrentFor(selected) && " · This listing is no longer active."}</p>}
      <h3>About the role</h3><p className="role-description">{selected.description}</p>{isLive(selected) && <p className="muted-note">Excerpt from the listing. Read the full description on the original posting.</p>}
      <h3>Your skill connection</h3>{selected.skills.length ? <><p>{guest ? "Skills this role asks for. Sign in to compare them with your profile." : `${Math.round(owned(selected).length / selected.skills.length * 100)}% of ${isLive(selected) ? "skills detected in this posting" : "listed skills"} match your self-reported profile.`}</p><div className="tag-row">{selected.skills.map(skill => <span key={skill} className={`tag ${guest ? "" : owned(selected).includes(skill) ? "skill-have" : "skill-missing"}`}>{guest ? "" : owned(selected).includes(skill) ? "✓ " : "+ "}{skill}</span>)}</div>{(() => { const provable = selected.skills.map(skill => findCheck(account?.checks ?? [], skill)).filter((skill): skill is string => Boolean(skill)); return provable.length ? <p className="role-prove">Prove {provable.length === 1 ? "it" : "them"} with a skill check: {provable.map((skill, i) => <span key={skill}>{i ? " · " : ""}<Link href={checkHref(skill)} onClick={closeRole}>{skill} ✓</Link></span>)}</p> : null; })()}<p className="muted-note">{!guest && "Green skills are in your profile. Other skills are gaps to explore."}{isLive(selected) ? " Skills are detected by keyword and may be incomplete." : " No live vacancy or application submission is available."}</p></> : <p className="muted-note">No skills were detected in this posting’s text, so no match score is shown. Check the original posting for its requirements.</p>}
      {isLive(selected) && isCurrentFor(selected) && selected.applyUrl && selected.sourceUrl && <div className="role-source"><a className="button primary" href={selected.applyUrl} target="_blank" rel="noopener noreferrer">Apply on {jobSites.has(selected.source!) ? sourceLabels[selected.source!] : `${selected.company}'s page`} <span className="sr-only">(opens in a new tab)</span><span aria-hidden="true">↗</span></a><p className="muted-note">Listing from <a href={selected.sourceUrl} target="_blank" rel="noopener noreferrer">{sourceLabels[selected.source!] ?? selected.source}<span className="sr-only"> (opens in a new tab)</span></a>. Applying opens the original site; CareerForge does not submit applications or share your profile.{selected.source === "himalayas" && " Himalayas lists this remote role as open to applicants in Lebanon, and its text names no other country restriction CareerForge could detect. Check the location and work-permit requirements on the posting before applying."}{selected.region === "abroad" && " This job is in another country: you need the right to work there, so ask the employer whether they help with a visa before you apply."}</p></div>}
      {account && selected.isActive !== false && isCurrentFor(selected) && selected.skills.length > 0 && <Link className="text-button role-learning-link" href={`/learning-roadmap/careers?target=${encodeURIComponent(selected.id)}`} onClick={closeRole}>Build a learning plan for this role ↗</Link>}{account && selected.isActive !== false && isCurrentFor(selected) && <Link className="text-button role-learning-link" href={`/cv-analysis?job=${encodeURIComponent(selected.id)}`} onClick={closeRole}>Analyse my CV for this job ↗</Link>}{account && selected.isActive !== false && isCurrentFor(selected) && <Link className="text-button role-learning-link" href={`/application-agent?job=${encodeURIComponent(selected.id)}`} onClick={closeRole}>Prepare my application ↗</Link>}{guest ? <Link className="button primary" href="/login">Sign in to save</Link> : <button className="button primary" disabled={busy(selected.id)} onClick={() => toggleSaved(selected)}>{workspace.applications[selected.id] ? "Remove from tracker" : "Save opportunity"}</button>}</>}</dialog>
  </AppShell>;
}

function Bookmark() {
  return <svg width="18" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" aria-hidden="true"><path d="M6 3h12v18l-6-4-6 4z" /></svg>;
}
