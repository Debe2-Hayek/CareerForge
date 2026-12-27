"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { dayOf, followUpMessage } from "@/lib/application-insights/model";
import { statuses, type ApplicationStatus } from "@/lib/demo-workspace";
import { isCurrentListing } from "@/lib/jobs/display";
import { nextStep } from "@/lib/tracker/next-step";
import type { TrackerEntry } from "@/lib/tracker/schemas";
import { AppIcon } from "./app-icons";
import { EmptyStart } from "./empty-start";
import { MotionHeading, MotionList, MotionRow } from "./ui/motion";
import { Choice } from "./ui/select";
import styles from "./applications.module.css";

/** The day each application last moved, as kept in its history and corrected in Insights. Valid for that revision only. */
export type StepDates = Record<string, { revision: string; on: string | null }>;

type Props = {
  entries: TrackerEntry[]; dates: StepDates; name: string; /** Nothing can be changed right now. */ busy: boolean; /** Jobs whose change is being saved. */ pending: string[];
  onOpen: (job: TrackerEntry["job"], trigger: HTMLButtonElement) => void; onStatus: (id: string, status: ApplicationStatus) => void; onRemove: (id: string) => void;
};

async function copyFollowUp(entry: TrackerEntry, on: string | null, name: string) {
  try {
    await navigator.clipboard.writeText(followUpMessage({ job: { ...entry.job, practice: entry.job.isFictional, open: true }, appliedOn: on }, name));
    toast("Follow-up message copied. Read it once, then send it yourself.");
  } catch { toast.error("The message could not be copied. You can also find it in Insights."); }
}

/** Every tracked job, with the ones that need the person first. */
export function Applications({ entries, dates, name, busy, pending, onOpen, onStatus, onRemove }: Props) {
  const [stage, setStage] = useState<ApplicationStatus | "All">("All");
  const list = useRef<HTMLElement>(null);
  const heading = <div className="page-heading"><div><h1>Your applications</h1><p>Every role you saved or applied for, and what to do next.</p></div>
    {entries.length > 0 && <div className="heading-actions"><Link href="/application-insights" className="button soft">See what works</Link><Link href="/jobs" className="button primary">Find a job</Link></div>}</div>;
  if (!entries.length) return <>{heading}<EmptyStart icon="jobs" title="Track every job in one place" text="Save a role you like and it appears here. You always know what you sent, and what comes next." href="/jobs" action="Find a job" steps={[["Save", "Press the bookmark on any job."], ["Apply", "Send it on the employer’s own site, then mark it Applied."], ["Follow up", "Move it to Interview or Offer. Insights shows what works for you."]]} /></>;

  const all = entries.map(entry => {
    const known = dates[entry.jobId];
    const since = entry.status === "Saved" ? entry.createdAt : known?.revision === entry.revision ? known.on : entry.updatedAt;
    const open = isCurrentListing(entry.job);
    return { entry, since, open, next: nextStep({ status: entry.status, since, expiresAt: entry.job.expiresAt, open }) };
  }).sort((a, b) => b.entry.updatedAt.localeCompare(a.entry.updatedAt));
  const shown = all.filter(item => stage === "All" || item.entry.status === stage);
  const now = shown.filter(item => item.next.now), rest = shown.filter(item => !item.next.now);

  const row = ({ entry, since, open, next }: (typeof all)[number]) => {
    const { job, jobId, status } = entry;
    return <MotionRow className={`tracker-row ${styles.row}`} key={jobId} aria-busy={pending.includes(jobId) || undefined}>
      <span className={`company-mark ${job.color}`} aria-hidden="true">{job.initials}</span>
      <div className={styles.role}>
        <h3><button type="button" className="job-title" onClick={event => onOpen(job, event.currentTarget)}>{job.title}</button></h3>
        <p className={styles.place}><span title={`${job.company} · ${job.location}`}>{job.company} · {job.location}</span>{!open && <span> · No longer active</span>}</p>
        <p className={styles.next} data-now={next.now || undefined}>{next.text}</p>
      </div>
      <div className={styles.controls}>
        {next.action === "prepare" && <Link className="button soft" href={`/application-agent?job=${encodeURIComponent(jobId)}`}>Prepare<span className="sr-only"> my application for {job.title}</span></Link>}
        {next.action === "follow-up" && <button type="button" className="button soft" onClick={() => void copyFollowUp(entry, since && dayOf(since), name)}>Copy follow-up<span className="sr-only"> for {job.title}</span></button>}
        <Choice className={styles.status} aria-label={`Status for ${job.title}`} value={status} disabled={busy} onValueChange={value => onStatus(jobId, value as ApplicationStatus)} options={statuses.map(item => [item, item] as const)} />
      </div>
      <button type="button" className={`icon-button ${styles.remove}`} disabled={busy} onClick={() => { if (job.isActive || window.confirm("This job is closed, so it cannot be added again later. Remove it?")) onRemove(jobId); }} aria-label={`Remove ${job.title} from tracker`}><AppIcon name="close" /></button>
    </MotionRow>;
  };

  return <>
    {heading}
    <div className={styles.stages} role="group" aria-label="Show">{(["All", ...statuses] as const).map(item => {
      const total = item === "All" ? all.length : all.filter(({ entry }) => entry.status === item).length;
      return <button type="button" key={item} aria-pressed={stage === item} data-empty={!total || undefined} onClick={() => setStage(item)}><span>{item}</span> <strong>{total}</strong></button>;
    })}</div>
    <section ref={list} tabIndex={-1} className={styles.list} aria-label="Your opportunities">
      {/* A removed row takes the focus with it; keep the place in the list. */}
      <MotionList onExitComplete={() => { if (document.activeElement === document.body) list.current?.focus({ preventScroll: true }); }}>
        {now.length > 0 && <MotionHeading key="now">Needs you now</MotionHeading>}
        {now.map(row)}
        {now.length > 0 && rest.length > 0 && <MotionHeading key="rest">Everything else</MotionHeading>}
        {rest.map(row)}
      </MotionList>
      {!shown.length && <div className={styles.none}><p>Nothing is marked {stage} right now.</p><button type="button" className="button soft" onClick={() => setStage("All")}>Show all</button></div>}
    </section>
  </>;
}
