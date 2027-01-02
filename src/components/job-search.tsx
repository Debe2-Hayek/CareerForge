"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { levelLabels, regionLabels } from "@/lib/jobs/display";
import { fieldLabels } from "@/lib/jobs/fields";
import { jobModes, jobTypes, noPreferences, type JobFilters, type JobPage, type JobPreferences, type Seeker } from "@/lib/jobs/search";
import type { CatalogJob } from "@/lib/tracker/schemas";
import { AppIcon } from "./app-icons";
import { Choice } from "./ui/select";
import { Skeleton } from "./ui/skeleton";
import styles from "./job-search.module.css";

type Filter = "field" | "region" | "level" | "type" | "mode" | "source";
const selects: { name: Filter; label: string; short: string; all: string; options: [string, string][] }[] = [
  { name: "field", label: "Field of work", short: "Field", all: "All fields", options: Object.entries(fieldLabels) },
  { name: "region", label: "Region", short: "Where", all: "Lebanon, region and remote", options: Object.entries(regionLabels) },
  { name: "level", label: "Experience level", short: "Level", all: "All levels", options: [...Object.entries(levelLabels), ["unstated", "Level not stated"]] },
  { name: "type", label: "Job type", short: "Type", all: "All job types", options: jobTypes.map(item => [item, item]) },
  { name: "mode", label: "Work mode", short: "Remote or on-site", all: "All work modes", options: jobModes.map(item => [item, item]) },
  { name: "source", label: "Listing type", short: "Live and demo", all: "Live and demo", options: [["live", "Live listings"], ["demo", "Demo roles"]] }
];
const groups: { name: keyof JobPreferences; title: string; options: [string, string][] }[] = [
  { name: "fields", title: "Field of work", options: Object.entries(fieldLabels) },
  { name: "regions", title: "Where", options: Object.entries(regionLabels) },
  { name: "modes", title: "How", options: jobModes.map(item => [item, item]) },
  { name: "types", title: "Job type", options: jobTypes.map(item => [item, item]) }
];

/** Lebanese job sites that give no feed we may use, so we send the student there instead of copying their jobs. */
const lebanese = [
  { name: "DeveLeb", about: "Lebanon's tech community", href: "https://develeb.org/jobs" },
  { name: "Bayt", about: "Software jobs in Lebanon", href: "https://www.bayt.com/en/lebanon/jobs/software-engineer-jobs/" },
  { name: "HireLebanese", about: "IT jobs from Lebanese employers", href: "https://hirelebanese.com/searchresults.aspx?category=10" },
  { name: "LinkedIn", about: "Software jobs in Lebanon", href: "https://www.linkedin.com/jobs/search/?keywords=software&location=Lebanon" }
];

async function load(filters: JobFilters, signal: AbortSignal): Promise<JobPage> {
  const query = new URLSearchParams(Object.entries(filters).filter(([, value]) => value !== undefined && value !== "").map(([key, value]) => [key, String(value)]));
  const response = await fetch(`/api/v1/jobs?${query}`, { cache: "no-store", signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]) });
  const body = await response.json().catch(() => null);
  if (!response.ok || !Array.isArray(body?.jobs)) throw new Error(body?.error?.message ?? "The jobs could not be loaded. Please try again.");
  return body;
}

/** What the student wants. It changes the order of the list and hides nothing. */
function Preferences({ seeker, onSaved }: { seeker: Seeker; onSaved: (preferences: JobPreferences) => void }) {
  const [state, setState] = useState<"" | "saving" | "saved" | "error">("");
  const chosen = Object.values(seeker.preferences).flat().length;
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (state === "saving") return;
    const data = new FormData(event.currentTarget);
    const next = Object.fromEntries(groups.map(({ name }) => [name, data.getAll(name)])) as unknown as JobPreferences;
    setState("saving");
    const response = await fetch("/api/v1/jobs/preferences", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(next), signal: AbortSignal.timeout(15000) }).catch(() => null);
    setState(response?.ok ? "saved" : "error");
    if (response?.ok) onSaved(next);
  }
  return <details className={styles.preferences}>
    <summary><strong>What are you looking for?</strong><span>{chosen ? `${chosen} ${chosen === 1 ? "choice" : "choices"} saved` : seeker.field ? `From your profile: ${fieldLabels[seeker.field]}` : "Not set yet"}</span></summary>
    <form onSubmit={event => void save(event)} onChange={() => setState("")}>
      {groups.map(({ name, title, options }) => <fieldset key={name}><legend>{title}</legend><div>{options.map(([value, label]) =>
        <label key={value}><input type="checkbox" name={name} value={value} defaultChecked={(seeker.preferences[name] as string[]).includes(value)} /><span>{label}</span></label>)}</div></fieldset>)}
      <div className={styles.save}><button type="submit" className="button primary" disabled={state === "saving"}>{state === "saving" ? "Saving…" : "Save choices"}</button>
        <small role="status">{state === "saved" ? "Saved. The list is sorted for you." : state === "error" ? "This could not be saved. Please try again." : "Jobs like these move up. Nothing is hidden."}</small></div>
    </form>
  </details>;
}

export function JobSearch({ initial, late = false, seeker: known, savedJobs, onSeeker, card }: {
  initial: JobPage; /** The first list is the newest jobs, because the matches were not ready; they are asked for at once. */ late?: boolean; /** Null for guests. */ seeker: Seeker | null; savedJobs: CatalogJob[]; onSeeker: (seeker: Seeker) => void; card: (job: CatalogJob) => ReactNode;
}) {
  // A link such as /jobs?q=React (from a passed skill check) opens the list already searched.
  const asked = useSearchParams().get("q")?.slice(0, 80) ?? "";
  const [filters, setFilters] = useState<JobFilters>(asked ? { search: asked } : {});
  const [page, setPage] = useState(initial);
  const [savedOnly, setSavedOnly] = useState(false);
  const [busy, setBusy] = useState(!!asked || late);
  const [error, setError] = useState("");
  const [round, setRound] = useState(asked || late ? 1 : 0);
  const [waiting, setWaiting] = useState(late);
  const request = useRef<AbortController | null>(null);
  const latest = useRef(filters);

  /** Every change asks the server, which searches the whole catalogue; an older answer never replaces a newer one. */
  function change(next: JobFilters) { latest.current = next; setFilters(next); setBusy(true); setRound(value => value + 1); }
  useEffect(() => {
    if (!round) return;
    const controller = new AbortController();
    request.current?.abort();
    request.current = controller;
    const timer = setTimeout(() => {
      load(latest.current, controller.signal).then(found => { setPage(found); setError(""); setWaiting(false); }, (problem: Error) => { if (!controller.signal.aborted) setError(problem.name === "Error" ? problem.message : "The connection was interrupted. Please try again."); })
        .finally(() => { if (!controller.signal.aborted) setBusy(false); });
    }, 250);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [round]);
  async function more() {
    if (busy) return;
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    try {
      const next = await load({ ...filters, offset: page.jobs.length }, controller.signal);
      if (!controller.signal.aborted) { setPage(current => ({ ...next, jobs: [...new Map([...current.jobs, ...next.jobs].map(job => [job.id, job])).values()] })); setError(""); }
    } catch (problem) { if (!controller.signal.aborted) setError(problem instanceof Error && problem.name === "Error" ? problem.message : "The connection was interrupted. Please try again."); }
    if (!controller.signal.aborted) setBusy(false);
  }

  const active = Object.entries(filters).some(([key, value]) => key !== "sort" && value) || savedOnly;
  const shown = savedOnly ? savedJobs : page.jobs, total = savedOnly ? savedJobs.length : page.total;
  return <>
    <div className="page-heading"><div><h1>Find a job that fits</h1><p>{page.live > 0 && `${page.live.toLocaleString("en")} real openings today. `}Computer science only: from web and AI to security and support, in Lebanon, the region and remote.</p></div></div>
    {!page.live && <div className="notice">No live listings are available right now. They appear after the next successful import from the job sources; only demo roles are shown meanwhile.</div>}
    {known ? <Preferences seeker={known} onSaved={preferences => { onSeeker({ ...known, preferences, known: known.known || preferences !== noPreferences }); change({ ...filters }); }} />
      : <div className={styles.guest}><p><strong>Everyone can browse.</strong> With a free account, jobs are sorted by how well they fit your profile, and you can save them.</p><div><Link className="button soft" href="/register">Create an account</Link><Link className="text-button" href="/login">Sign in</Link></div></div>}
    <div className={styles.filters}>
      <label className={styles.search}><AppIcon name="search" /><input aria-label="Search opportunities" placeholder="Search a role, skill, company or place" value={filters.search ?? ""} maxLength={80} disabled={savedOnly} onChange={event => change({ ...filters, search: event.target.value })} /></label>
      <div role="group" aria-label="Filters">{selects.map(({ name, label, short, all, options }) => <Choice key={name} className="flex-none" aria-label={label} short={short} value={filters[name] ?? ""} disabled={savedOnly} onValueChange={value => change({ ...filters, [name]: value || undefined })} options={[["", all], ...options]} />)}</div>
    </div>
    <div className="results-heading"><span aria-live="polite" aria-atomic="true">{busy && !shown.length ? "Searching…" : `${total.toLocaleString("en")} ${total === 1 ? "opportunity" : "opportunities"}${total > shown.length ? ` · showing ${shown.length}` : ""}`}</span>
      <span className={styles.order}>{active && shown.length > 0 && <button type="button" className="text-button" onClick={() => { setSavedOnly(false); change({ sort: filters.sort }); }}>Clear filters</button>}{known && <label className="checkbox-label"><input type="checkbox" checked={savedOnly} onChange={event => setSavedOnly(event.target.checked)} />Saved only</label>}
        {known ? <Choice className="w-44" aria-label="Sort by" value={filters.sort ?? "match"} disabled={savedOnly} onValueChange={value => change({ ...filters, sort: value as "match" | "newest" })} options={[["match", "Best match first"], ["newest", "Newest first"]]} /> : "Newest first"}</span></div>
    {waiting && <p className="muted-note" role="status">{busy ? "These are the newest jobs. Sorting them for your profile…" : "These are the newest jobs, not sorted for your profile yet."}</p>}
    {error && <div className="account-error" role="alert">{error} <button className="text-button" onClick={() => change({ ...filters })}>Try again</button></div>}
    <div className="job-grid" data-guide="jobs" aria-busy={busy} data-loading={busy || undefined}>{busy && !shown.length ? [0, 1, 2, 3, 4, 5].map(item => <Skeleton key={item} className="h-36 rounded-[22px]" />) : shown.map(card)}</div>
    {total > shown.length && <div className="show-more"><button className="button" disabled={busy} onClick={() => void more()}>{busy ? "Loading…" : "Show more"}</button></div>}
    {!shown.length && !busy && <div className="empty-state"><h2>No opportunities found</h2><p>{savedOnly ? "Save a role to see it here." : "Try fewer words, or remove a filter."}</p>{active && <button className="button primary" onClick={() => { setSavedOnly(false); change({}); }}>Clear filters</button>}</div>}
    <section className={styles.elsewhere} aria-labelledby="more-lebanon"><div><h2 id="more-lebanon">More tech jobs in Lebanon</h2><p>These sites do not share their jobs with others. Found one you like? {known ? <><Link href="/applications/add">Add it to My jobs</Link>: paste the text or a screenshot, and CareerForge fills in the rest.</> : "With an account, you can add it: paste the text or a screenshot, and CareerForge fills in the rest."}</p></div>
      <ul>{lebanese.map(site => <li key={site.name}><a href={site.href} target="_blank" rel="noreferrer"><span><strong>{site.name}</strong><small>{site.about}</small></span><AppIcon name="external" /></a></li>)}</ul></section>
    <details className="workspace-data-note"><summary>Where these jobs come from</summary><p>{known && "A match compares your profile with the job: shared skills, similar meaning, your level and your choices above. It is a guide, not a hiring prediction. Skills, field and level are read from the posting by code and can be incomplete. "}Jobs come from Himalayas, Jobicy, Remotive, Arbeitnow and employers’ own job boards, and are refreshed several times a day. The same job on several sites is shown once. Remote jobs that exclude people in Lebanon are left out. Closed and expired jobs are removed. Always check the details on the original posting.</p></details>
  </>;
}
