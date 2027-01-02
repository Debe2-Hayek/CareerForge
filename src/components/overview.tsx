import Link from "next/link";
import type { ReactNode } from "react";
import type { Journey } from "@/lib/journey";
import type { CatalogJob, TrackerEntry } from "@/lib/tracker/schemas";
import { statuses } from "@/lib/demo-workspace";
import { statusWords } from "@/lib/tracker/next-step";
import { AppIcon } from "./app-icons";
import styles from "./overview.module.css";

const places = { profile: "/account", prove: "/account/verification", direction: "/career-analysis", apply: "/jobs" } as const;
const said = { done: "Done", now: "You are here", next: "Later" } as const;

/** The top of the Overview: a greeting, the one thing to do now, and where it sits in the four steps. */
export function NextStep({ journey, firstName }: { journey: Journey; firstName: string }) {
  const { steps, done, current, action } = journey;
  const finished = done === steps.length;
  return <>
    <div className="page-heading"><div><h1>{firstName ? `Welcome back, ${firstName}` : "Welcome back"}</h1><p>{finished ? "You finished all four steps. Keep your proof fresh and keep applying." : `You are on step ${current + 1} of ${steps.length}.`}</p></div></div>
    <section className={styles.next} aria-labelledby="next-title">
      <div>
        <p>{action.eyebrow}</p>
        <h2 id="next-title">{action.title}</h2>
        <p>{action.text}</p>
        <Link href={action.href} className="button primary">{action.label} <AppIcon name="arrow" /></Link>
      </div>
      <ol aria-label={`Your path: ${done} of ${steps.length} steps done`}>{steps.map((step, index) => <li key={step.id} data-state={step.state} aria-current={step.state === "now" ? "step" : undefined}>
        <Link href={places[step.id]}>
          <span aria-hidden="true">{step.state === "done" ? <AppIcon name="check" /> : index + 1}</span>
          <span><strong>{step.title}</strong><small>{step.text}</small></span>
          <span className="sr-only">. {said[step.state]}</span>
        </Link>
      </li>)}</ol>
    </section>
  </>;
}

/** A few matching jobs, short enough to compare at a glance. */
export function JobsForYou({ late, jobs, match, onOpen, save }: { /** The newest jobs, because the matches were not ready in time. */ late?: boolean; jobs: CatalogJob[]; match: (job: CatalogJob) => string | null; onOpen: (job: CatalogJob, trigger: HTMLButtonElement) => void; save: (job: CatalogJob) => ReactNode }) {
  return <section className={styles.card} aria-labelledby="jobs-title">
    <header><h2 id="jobs-title">{late ? "Newest jobs" : "Jobs for you"}</h2><Link href="/jobs">See all</Link></header>
    {jobs.length ? <ul className={styles.jobs}>{jobs.map(job => { const label = match(job); return <li key={job.id}>
      <span className={`company-mark ${job.color}`} aria-hidden="true">{job.initials}</span>
      <div><button type="button" onClick={event => onOpen(job, event.currentTarget)}>{job.title}</button><p>{job.company} · {job.location}</p></div>
      {label && <span className={styles.fit} data-fit={label.split(" ")[0].toLowerCase()}>{label}</span>}
      {save(job)}
    </li>; })}</ul> : <p className={styles.none}>No matching jobs right now. Add more skills to your profile, or search all jobs.</p>}
  </section>;
}

/** The person's own applications: how many are where, and the ones that changed last. */
export function RecentApplications({ entries }: { entries: TrackerEntry[] }) {
  const latest = [...entries].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 3);
  return <section className={styles.card} aria-labelledby="applications-title">
    <header><h2 id="applications-title">Your applications</h2>{entries.length > 0 && <Link href="/applications">Open</Link>}</header>
    {entries.length ? <>
      <dl className={styles.counts}>{statuses.filter(status => status !== "Rejected").map(status => <div key={status}><dt>{status}</dt><dd>{entries.filter(entry => entry.status === status).length}</dd></div>)}</dl>
      <ul className={styles.recent}>{latest.map(entry => <li key={entry.jobId}><div><strong><Link href={`/applications/${encodeURIComponent(entry.jobId)}`}>{entry.job.title}</Link></strong><small>{entry.job.company}</small></div><span>{statusWords[entry.status]}</span></li>)}</ul>
    </> : <div className={styles.none}><p>Press the bookmark on a job and it appears here, so you always know what you sent and what comes next.</p><Link href="/jobs" className="button soft">Find a job</Link></div>}
  </section>;
}
