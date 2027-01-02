import Link from "next/link";
import type { ReactNode } from "react";
import type { Job } from "@/lib/demo-workspace";
import type { Fit } from "@/lib/jobs/search";
import type { CatalogJob } from "@/lib/tracker/schemas";
import { sourceLabels } from "@/lib/jobs/display";
import { checkHref, findCheck } from "@/lib/skill-checks";
import { AppIcon, type IconName } from "./app-icons";

export type AnyJob = Job & Partial<CatalogJob>;
/** Sites that list other employers' jobs; the rest are the employer's own job board. */
const jobSites = new Set(["himalayas", "jobicy", "remotive", "arbeitnow", "jooble"]);
export const isLive = (job: AnyJob) => !!job.source && job.source !== "fictional";
const via = (job: AnyJob) => sourceLabels[job.source!] ?? job.source!;
const origin = (job: AnyJob) => job.source === "own" ? "Added by you · only you see it" : job.source === "careerforge" ? "Live listing · added by the CareerForge team" : `Live listing · via ${via(job)}`;
const fitKey = (fit: Fit) => fit.label.split(" ")[0].toLowerCase();

/** One job in the list: what it is, where, and why it is here. The whole row opens the details. */
export function JobRow({ job, tags, posted, fit, note, save, onOpen }: { job: AnyJob; tags: string[]; posted: string; fit: Fit | null; /** Shown when there is no match to explain. */ note: string; save: ReactNode; onOpen: (trigger: HTMLButtonElement) => void }) {
  const live = isLive(job);
  return <article className={`job-card ${live ? "is-live" : ""}`}>
    <span className={`company-mark ${job.color}`} aria-hidden="true">{job.initials}</span>
    <div className="job-main">
      <button type="button" className="job-title" onClick={event => onOpen(event.currentTarget)}>{job.title}</button>
      <p className="job-company">{job.company} <small>{live ? origin(job) : "Fictional company"}</small></p>
      <p className="job-location"><span title={job.location}>{job.location}</span>{posted && <small className="job-posted">{posted}</small>}</p>
      <p className="job-tags">{tags.map(tag => <span className="tag" key={tag}>{tag}</span>)}</p>
      {fit ? <p className="job-fit" data-fit={fitKey(fit)}><strong>{fit.label}</strong>{fit.reasons.length > 0 && <span>{fit.reasons.join(" · ")}</span>}</p> : note && <p className="job-fit-none">{note}</p>}
    </div>
    <div className="job-save">{save}</div>
  </article>;
}

type About = { job: AnyJob; posted: string; fit: Fit | null; /** Skills of this job the person has. */ owned: string[]; /** Still open. */ current: boolean; guest: boolean; account: boolean; checks: string[]; /** On the page of this very job, the link to it is left out. */ here?: boolean; onLeave?: () => void };
/** What the posting says, how it fits, and the tools for it. */
export function JobAbout({ job, posted, fit, owned, current, guest, account, checks, here = false, onLeave: onClose }: About) {
  const own = job.source === "own", live = isLive(job), added = job.source === "careerforge", open = current && job.isActive !== false;
  const provable = guest ? [] : job.skills.map(skill => findCheck(checks, skill)).filter((skill): skill is string => Boolean(skill));
  const facts = [["Where", job.location], ["Posted", posted.replace(/^Posted /, "").replace(/^\w/, first => first.toUpperCase())], ["Salary", job.salaryText], ["Open until", job.expiresAt && new Date(job.expiresAt).toLocaleDateString("en", { day: "numeric", month: "long", year: "numeric" })]].filter(([, value]) => value) as [string, string][];
  const tools: [string, string, IconName][] = account && open ? [
    [`/cv-analysis?job=${encodeURIComponent(job.id)}`, "Analyse my CV for this job", "analysis"],
    ...(here ? [] : [[`/applications/${encodeURIComponent(job.id)}`, "Write my application", "agent"] as [string, string, IconName]]),
    ...(job.skills.length ? [[`/learning-roadmap/careers?target=${encodeURIComponent(job.id)}`, "Build a learning plan for this role", "roadmap"] as [string, string, IconName]] : [])
  ] : [];
  return <>
    <dl className="role-facts">{facts.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>
    {fit && <section className="role-fit" data-fit={fitKey(fit)}><h3>{fit.label}</h3>{fit.reasons.length > 0 && <ul>{fit.reasons.map(reason => <li key={reason}><AppIcon name={/^none of/i.test(reason) ? "close" : "check"} />{reason[0].toUpperCase() + reason.slice(1)}</li>)}</ul>}</section>}
    <section><h3>About the role</h3><p className="role-description" data-own={own || undefined}>{job.description}</p>{live && !added && !own && <p className="role-small">This is the start of the posting. The full text is on the original page.</p>}</section>
    <section><h3>Skills it asks for</h3>{job.skills.length ? <>
      {!guest && <p>{owned.length} of {job.skills.length} are in your profile.</p>}
      <ul className="role-skills">{[...job.skills].sort((a, b) => Number(owned.includes(b)) - Number(owned.includes(a))).map(skill => { const have = !guest && owned.includes(skill); return <li key={skill} data-have={have || undefined}>{have && <AppIcon name="check" />}{skill}{!guest && <span className="sr-only">{have ? ", in your profile" : ", not in your profile"}</span>}</li>; })}</ul>
      {provable.length > 0 && <p className="role-prove">Prove {provable.length === 1 ? "it" : "them"} with a skill check: {provable.map((skill, index) => <span key={skill}>{index ? ", " : ""}<Link href={checkHref(skill)} onClick={onClose}>{skill}</Link></span>)}</p>}
      <p className="role-small">{own ? "These are the skills you checked when you added the job." : added ? "These skills were chosen by the CareerForge team." : live ? "Skills are found by keyword, so some may be missing." : "No live vacancy or application submission is available."}</p>
    </> : <p>{own ? "No skills yet. Press “Edit the job” to add what it asks for." : "No skills were found in this posting’s text. Check the original page for its requirements."}</p>}</section>
    {tools.length > 0 && <section><h3>Get ready for it</h3><ul className="role-tools">{tools.map(([href, label, icon]) => <li key={href}><Link href={href} onClick={onClose}><AppIcon name={icon} />{label}<AppIcon name="arrow" /></Link></li>)}</ul></section>}
    {live && open && job.sourceUrl && <p className="role-small role-source">{added ? "This job is from " : "Listing from "}<a href={job.sourceUrl} target="_blank" rel="noopener noreferrer">{added ? "the employer's own page" : via(job)}<span className="sr-only"> (opens in a new tab)</span></a>. Applying opens the original site; CareerForge does not submit applications or share your profile.{job.source === "himalayas" && " Himalayas lists this remote role as open to applicants in Lebanon, and its text names no other country restriction CareerForge could detect. Check the location and work-permit requirements on the posting before applying."}{job.region === "abroad" && " This job is in another country: you need the right to work there, so ask the employer whether they help with a visa before you apply."}</p>}
  </>;
}

/** Everything about one job, in the panel beside the list. Buttons stay in reach at the bottom. */
export function JobDetails({ job, tags, posted, fit, owned, current, guest, account, saved, busy, checks, onToggle, onClose }: {
  job: AnyJob; tags: string[]; posted: string; fit: Fit | null; /** Skills of this job the person has. */ owned: string[]; /** Still open. */ current: boolean;
  guest: boolean; account: boolean; saved: boolean; busy: boolean; checks: string[]; onToggle: () => void; onClose: () => void;
}) {
  const live = isLive(job), added = job.source === "careerforge", open = current && job.isActive !== false, site = live && jobSites.has(job.source!) ? via(job) : `${job.company}${/s$/i.test(job.company) ? "'" : "'s"} page`;
  return <>
    <button type="button" className="modal-close" onClick={onClose} aria-label="Close role details"><AppIcon name="close" /></button>
    <div className="role-body">
      <span className={`company-mark ${job.color}`} aria-hidden="true">{job.initials}</span>
      <h2 id="role-title">{job.title}</h2>
      <p className="role-company">{job.company}</p>
      <p className="eyebrow">{live ? origin(job) : "Fictional demo opportunity"}</p>
      {live && !current && <p className="role-closed">This listing is no longer active.</p>}
      <div className="tag-row">{tags.map(tag => <span className="tag" key={tag}>{tag}</span>)}</div>
      <JobAbout {...{ job, posted, fit, owned, current, guest, account, checks }} onLeave={onClose} />
    </div>
    <div className="role-actions">
      {live && open && job.applyUrl && job.sourceUrl && <a className="button primary" href={job.applyUrl} target="_blank" rel="noopener noreferrer">Apply on {site} <span className="sr-only">(opens in a new tab)</span><AppIcon name="external" /></a>}
      {guest ? <Link className={`button ${live && open ? "soft" : "primary"}`} href="/login">Sign in to save</Link> : <button type="button" className={`button ${saved || (live && open) ? "soft" : "primary"}`} disabled={busy} onClick={onToggle}>{saved ? "Remove from My jobs" : "Save opportunity"}</button>}
    </div>
  </>;
}
