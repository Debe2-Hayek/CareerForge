"use client";

import { useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { dayOf, followUpMessage, type Tip } from "@/lib/application-insights/model";
import type { AgentHistoryEvent, AgentRules } from "@/lib/application-agent/sending";
import type { Written } from "@/lib/application-agent/server";
import { statuses, type ApplicationStatus } from "@/lib/demo-workspace";
import { isCurrentListing } from "@/lib/jobs/display";
import { nextStep, statusWords, summary, type StepGroup } from "@/lib/tracker/next-step";
import type { TrackerEntry } from "@/lib/tracker/schemas";
import { AppIcon } from "./app-icons";
import { HistoryPanel, RulesPanel } from "./application-send";
import { ApplicationsHeading } from "./applications-heading";
import { EmptyStart } from "./empty-start";
import { ThisWeek } from "./this-week";
import { MotionHeading, MotionList, MotionRow } from "./ui/motion";
import { Choice } from "./ui/select";
import styles from "./applications.module.css";

/** The day each application last moved, as kept in its history and corrected in My results. Valid for that revision only. */
export type StepDates = Record<string, { revision: string; on: string | null }>;
/** What belongs to this page besides the jobs themselves. Null when it could not be read. */
export type ApplicationExtras = { written: Written[]; rules: AgentRules; history: AgentHistoryEvent[] } | null;

/** This week in one sentence, and one thing the results teach. Null before the first application. */
export type Week = { text: string; lesson: Tip | null } | null;

type Props = {
  entries: TrackerEntry[]; dates: StepDates; extras: ApplicationExtras; week: Week; name: string; /** Nothing can be changed right now. */ busy: boolean; /** Jobs whose change is being saved. */ pending: string[];
  onStatus: (id: string, status: ApplicationStatus) => void; onRemove: (id: string) => void;
};
/** Fewer jobs than this are read at a glance; a filter would only be in the way. */
const FILTER_FROM = 8;
const jobHref = (id: string) => `/applications/${encodeURIComponent(id)}`;
const groups: readonly (readonly [Exclude<StepGroup, "finished">, string])[] = [["now", "Do this next"], ["apply", "To apply"], ["waiting", "Waiting for an answer"]];

async function copyFollowUp(entry: TrackerEntry, on: string | null, name: string) {
  try {
    await navigator.clipboard.writeText(followUpMessage({ job: { ...entry.job, practice: entry.job.isFictional, open: true }, appliedOn: on }, name));
    toast("Follow-up message copied. Read it once, then send it yourself.");
  } catch { toast.error("The message could not be copied. Open the job to read it."); }
}

/** My jobs: every job once, under what it needs, with one button. */
export function Applications({ entries, dates, extras, week, name, busy, pending, onStatus, onRemove }: Props) {
  const [stage, setStage] = useState<ApplicationStatus | "All">("All");
  const [finished, setFinished] = useState(false);
  const list = useRef<HTMLElement>(null);
  const runs = new Map(extras?.written.map(item => [item.jobId, item.status]));
  const tracked = new Set(entries.map(entry => entry.jobId));
  const older = extras?.written.filter(item => !tracked.has(item.jobId)) ?? [];
  const settings = extras && <details className={styles.settings}><summary>Your rules and history</summary><div><RulesPanel rules={extras.rules} /><HistoryPanel events={extras.history} /></div></details>;

  const all = entries.map(entry => {
    const known = dates[entry.jobId];
    const since = entry.status === "Saved" ? entry.createdAt : known?.revision === entry.revision ? known.on : entry.updatedAt;
    return { entry, since, next: nextStep({ status: entry.status, since, expiresAt: entry.job.expiresAt, open: isCurrentListing(entry.job), run: runs.get(entry.jobId) }) };
  }).sort((a, b) => a.next.order - b.next.order || b.entry.updatedAt.localeCompare(a.entry.updatedAt));

  if (!entries.length && !older.length) return <><ApplicationsHeading view="jobs" text="Every job you like, from the first draft to the answer." />
    <EmptyStart icon="jobs" title="Start with one job you like" text="Save it and it appears here. This page then tells you what to do, one step at a time." href="/jobs" action="Find a job" steps={[["Save", "Press the bookmark on any job. Found one somewhere else? Press “Add a job”."], ["Write and send", "CareerForge fits your CV and writes the letter. You approve it and send it."], ["Follow up", "You see when to write again, and who replies."]]} />{settings}</>;

  // One bright button: the first thing to do. Everything else can wait for it.
  const first = all.find(item => item.next.now && item.next.action)?.entry.jobId;
  const row = ({ entry, since, next }: (typeof all)[number]) => {
    const { job, jobId, status } = entry;
    const look = `button ${jobId === first ? "primary" : "soft"}`, about = <span className="sr-only"> for {job.title}</span>;
    return <MotionRow className={`tracker-row ${styles.row}`} key={jobId} aria-busy={pending.includes(jobId) || undefined}>
      <span className={`company-mark ${job.color}`} aria-hidden="true">{job.initials}</span>
      <div className={styles.role}>
        <h3><Link className="job-title" href={jobHref(jobId)}>{job.title}</Link></h3>
        <p className={styles.place} title={`${job.company} · ${job.location}`}>{job.company} · {job.location}</p>
        <p className={styles.next} data-now={next.now || undefined}>{next.text}</p>
      </div>
      <div className={styles.controls}>
        {next.action === "follow-up" ? <button type="button" className={look} onClick={() => void copyFollowUp(entry, since && dayOf(since), name)}>{next.label}{about}</button>
          : next.action && <Link className={look} href={jobHref(jobId)}>{next.label}{about}</Link>}
        <Choice className={styles.status} aria-label={`Status for ${job.title}`} value={status} disabled={busy} onValueChange={value => onStatus(jobId, value as ApplicationStatus)} options={statuses.map(item => [item, statusWords[item]] as const)} />
      </div>
      <button type="button" className={`icon-button ${styles.remove}`} disabled={busy} onClick={() => { if (job.isActive || window.confirm("This job is closed, so it cannot be added again later. Remove it?")) onRemove(jobId); }} aria-label={`Remove ${job.title} from My jobs`}><AppIcon name="close" /></button>
    </MotionRow>;
  };

  const used = statuses.filter(item => entries.some(entry => entry.status === item));
  const filter = all.length >= FILTER_FROM && used.length > 1 && <div className={styles.stages} role="group" aria-label="Show">{(["All", ...used] as const).map(item =>
    <button type="button" key={item} aria-pressed={stage === item} onClick={() => setStage(item)}>{item === "All" ? "All" : statusWords[item]} <span>{item === "All" ? all.length : all.filter(({ entry }) => entry.status === item).length}</span></button>)}</div>;
  // The chosen status can empty while it is chosen: then everything is shown again.
  const chosen = filter && stage !== "All" && used.includes(stage) ? stage : null;
  const shown = chosen ? all.filter(item => item.entry.status === chosen) : all;
  const done = shown.filter(item => item.next.group === "finished"), old = chosen ? [] : older;
  const open = finished || chosen === "Rejected";
  const rows: ReactNode[] = groups.flatMap(([group, title]) => { const items = shown.filter(item => item.next.group === group); return items.length ? [<MotionHeading key={group}>{title}</MotionHeading>, ...items.map(row)] : []; });

  return <>
    <ApplicationsHeading view="jobs" text={summary(all.map(item => item.next))} />
    {week && <ThisWeek {...week} />}
    {filter}
    {/* A removed row takes the focus with it; keep the place in the list. */}
    <section ref={list} tabIndex={-1} className={styles.list} aria-label="My jobs">
      <MotionList onExitComplete={() => { if (document.activeElement === document.body) list.current?.focus({ preventScroll: true }); }}>
        {rows}
        {done.length + old.length > 0 && <MotionHeading key="finished" className={styles.finished}><button type="button" aria-expanded={open} onClick={() => setFinished(!open)}>Finished <span>{done.length + old.length}</span><AppIcon name="down" /></button></MotionHeading>}
        {open && done.map(row)}
        {open && old.map(item => <MotionRow className={styles.row} key={`old-${item.jobId}`}>
          <span className="company-mark" aria-hidden="true">{item.company.slice(0, 2).toUpperCase()}</span>
          <div className={styles.role}><h3><Link className="job-title" href={jobHref(item.jobId)}>{item.title}</Link></h3><p className={styles.place}>{item.company}</p><p className={styles.next}>Not in your list any more. What you wrote is kept.</p></div>
        </MotionRow>)}
      </MotionList>
    </section>
    {settings}
  </>;
}
