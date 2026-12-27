"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { levelLabels, regionLabels } from "@/lib/jobs/display";
import { fieldLabels } from "@/lib/jobs/fields";
import { jobModes, jobTypes, noPreferences, type JobFilters, type JobPage, type JobPreferences, type Seeker } from "@/lib/jobs/search";
import type { CatalogJob } from "@/lib/tracker/schemas";
import styles from "./job-search.module.css";

type Choice = "field" | "region" | "level" | "type" | "mode" | "source";
const selects: { name: Choice; label: string; all: string; options: [string, string][] }[] = [
  { name: "field", label: "Field of work", all: "All fields", options: Object.entries(fieldLabels) },
  { name: "region", label: "Region", all: "All regions", options: Object.entries(regionLabels) },
  { name: "level", label: "Experience level", all: "All levels", options: [...Object.entries(levelLabels), ["unstated", "Level not stated"]] },
  { name: "type", label: "Job type", all: "All job types", options: jobTypes.map(item => [item, item]) },
  { name: "mode", label: "Work mode", all: "All work modes", options: jobModes.map(item => [item, item]) },
  { name: "source", label: "Listing type", all: "Live and demo", options: [["live", "Live listings"], ["demo", "Demo roles"]] }
];
const groups: { name: keyof JobPreferences; title: string; options: [string, string][] }[] = [
  { name: "fields", title: "Field of work", options: Object.entries(fieldLabels).filter(([key]) => key !== "other") },
  { name: "regions", title: "Where", options: Object.entries(regionLabels) },
  { name: "modes", title: "How", options: jobModes.map(item => [item, item]) },
  { name: "types", title: "Job type", options: jobTypes.map(item => [item, item]) }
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

export function JobSearch({ initial, seeker: known, savedJobs, onSeeker, card }: {
  initial: JobPage; /** Null for guests. */ seeker: Seeker | null; savedJobs: CatalogJob[]; onSeeker: (seeker: Seeker) => void; card: (job: CatalogJob) => ReactNode;
}) {
  // A link such as /jobs?q=React (from a passed skill check) opens the list already searched.
  const asked = useSearchParams().get("q")?.slice(0, 80) ?? "";
  const [filters, setFilters] = useState<JobFilters>(asked ? { search: asked } : {});
  const [page, setPage] = useState(initial);
  const [savedOnly, setSavedOnly] = useState(false);
  const [busy, setBusy] = useState(!!asked);
  const [error, setError] = useState("");
  const [round, setRound] = useState(asked ? 1 : 0);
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
      load(latest.current, controller.signal).then(found => { setPage(found); setError(""); }, (problem: Error) => { if (!controller.signal.aborted) setError(problem.name === "Error" ? problem.message : "The connection was interrupted. Please try again."); })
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
    <div className="page-heading"><div><p className="eyebrow">Find your direction</p><h1>Good things ahead<span>.</span></h1><p>Real openings in every field, from Lebanon and the region to remote roles and jobs abroad.</p></div><span className="outline-label">{page.live.toLocaleString("en")} live · {page.demo} demo</span></div>
    {!page.live && <div className="notice">No live listings are available right now. They appear after the next successful import from the job sources; only demo roles are shown meanwhile.</div>}
    {known ? <Preferences seeker={known} onSaved={preferences => { onSeeker({ ...known, preferences, known: known.known || preferences !== noPreferences }); change({ ...filters }); }} />
      : <div className={styles.guest}><p><strong>Everyone can browse.</strong> With a free account, jobs are sorted by how well they fit your profile, and you can save them.</p><div><Link className="button primary" href="/register">Create an account</Link><Link className="text-button" href="/login">Sign in</Link></div></div>}
    <div className={styles.filters}>
      <label className="search-input"><span aria-hidden="true">⌕</span><input aria-label="Search opportunities" placeholder="Search a role, skill, company or place" value={filters.search ?? ""} maxLength={80} disabled={savedOnly} onChange={event => change({ ...filters, search: event.target.value })} /></label>
      <div>{selects.map(({ name, label, all, options }) => <select key={name} aria-label={label} value={filters[name] ?? "all"} disabled={savedOnly} onChange={event => change({ ...filters, [name]: event.target.value === "all" ? undefined : event.target.value })}>
        <option value="all">{all}</option>{options.map(([value, text]) => <option key={value} value={value}>{text}</option>)}</select>)}</div>
    </div>
    <div className="results-heading"><span aria-live="polite" aria-atomic="true">{busy && !shown.length ? "Searching…" : `${total.toLocaleString("en")} ${total === 1 ? "opportunity" : "opportunities"}${total > shown.length ? ` · showing ${shown.length}` : ""}`}</span>
      <span className={styles.order}>{active && shown.length > 0 && <button type="button" className="text-button" onClick={() => { setSavedOnly(false); change({ sort: filters.sort }); }}>Clear filters</button>}{known && <label className="checkbox-label"><input type="checkbox" checked={savedOnly} onChange={event => setSavedOnly(event.target.checked)} />Saved only</label>}
        {known ? <select aria-label="Sort by" value={filters.sort ?? "match"} disabled={savedOnly} onChange={event => change({ ...filters, sort: event.target.value as "match" | "newest" })}><option value="match">Best match first</option><option value="newest">Newest first</option></select> : "Newest first"}</span></div>
    {error && <div className="account-error" role="alert">{error} <button className="text-button" onClick={() => change({ ...filters })}>Try again</button></div>}
    <div className="job-grid" aria-busy={busy} data-loading={busy || undefined}>{shown.map(card)}</div>
    {total > shown.length && <div className="show-more"><button className="button" disabled={busy} onClick={() => void more()}>{busy ? "Loading…" : "Show more"}</button></div>}
    {!shown.length && !busy && <div className="empty-state"><h2>No opportunities found</h2><p>{savedOnly ? "Save a role to see it here." : "Try fewer words, or remove a filter."}</p>{active && <button className="button primary" onClick={() => { setSavedOnly(false); change({}); }}>Clear filters</button>}</div>}
    <details className="workspace-data-note"><summary>Where these jobs come from</summary><p>{known && "A match compares your profile with the job: shared skills, similar meaning, your level and your choices above. It is a guide, not a hiring prediction. Skills, field and level are read from the posting by code and can be incomplete. "}Jobs come from Himalayas, Jobicy, Remotive, Arbeitnow and employers’ own job boards, and are refreshed several times a day. The same job on several sites is shown once. Remote jobs that exclude people in Lebanon are left out. Closed and expired jobs are removed. Always check the details on the original posting.</p></details>
  </>;
}
