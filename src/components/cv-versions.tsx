"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useSyncExternalStore, useTransition, type FormEvent } from "react";
import { toast } from "sonner";
import type { CvVersion, CvVersionList, VersionWrite } from "@/lib/cv-versions";
import type { BuilderState } from "@/lib/portfolio-site";
import { AppIcon } from "./app-icons";
import styles from "./cv-versions.module.css";
import { SavedCV } from "./PortfolioBuilder.jsx";

const PAGE = "/documents/versions";
const subscribe = () => () => {};
/** The student's own clock. The server does not know it, so until the page has started it shows UTC. */
function Moment({ value }: { value: string }) {
  const here = useSyncExternalStore(subscribe, () => true, () => false);
  const date = new Date(value), year = date.getFullYear() !== new Date().getFullYear();
  return <time dateTime={value}>{new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", ...(year ? { year: "numeric" } : {}), hour: "2-digit", minute: "2-digit", ...(here ? {} : { timeZone: "UTC" }) }).format(date)}</time>;
}
const day = (value: string) => new Date(`${value}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const short = (changes: string[]) => changes.length > 1 ? `${changes[0]}, and ${changes.length - 1} more` : changes[0];

export function CvVersions({ list, selected, state }: { list: CvVersionList; selected: string | null; state: BuilderState | null }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [refreshing, startRefresh] = useTransition();
  const [error, setError] = useState("");
  const [name, setName] = useState("");
  const [asking, setAsking] = useState<"rename" | "delete" | null>(null);
  const { current, versions } = list;
  const version = versions.find(item => item.id === selected) ?? null;
  const pending = busy || refreshing;

  async function write(body: VersionWrite, done: string, next?: string) {
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/v1/cv-versions", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      if (!response.ok) {
        const answer = await response.json().catch(() => null) as { error?: { message?: string } } | null;
        setError(answer?.error?.message ?? "That did not work. Nothing was changed. Please try again.");
        return;
      }
      toast(done);
      setAsking(null); setName("");
      startRefresh(() => { if (next) router.push(next, { scroll: false }); router.refresh(); });
    } catch { setError("You appear to be offline. Please try again."); }
    finally { setBusy(false); }
  }
  const keep = (event: FormEvent) => { event.preventDefault(); if (name.trim()) void write({ action: "keep", name }, "Kept in your versions."); };
  const rename = (event: FormEvent) => { event.preventDefault(); if (version) void write({ action: "rename", id: version.id, name }, name.trim() ? "Name saved." : "Name removed."); };

  if (!current) return <div className="empty-state"><h1>No CV yet.</h1><p>Create your CV first. Its earlier versions then appear here by themselves.</p><Link className="button primary" href="/documents">Create my CV</Link></div>;

  const item = (entry: CvVersion) => <li key={entry.id}>
    <Link href={`${PAGE}?version=${entry.id}`} scroll={false} aria-current={entry.id === selected ? "true" : undefined}>
      <strong>{entry.name ?? <Moment value={entry.editedAt} />}</strong>
      {entry.name && <span className={styles.when}><Moment value={entry.editedAt} /></span>}
      <span>{short(entry.changes) ?? "The first version kept"}</span>
      {entry.applications.length > 0 && <span className={styles.used}><AppIcon name="jobs" />{entry.applications.length === 1 ? `Applied: ${entry.applications[0].title}, ${entry.applications[0].company}` : `${entry.applications.length} applications`}</span>}
    </Link>
  </li>;

  return <div className={styles.page} data-open={selected ? "true" : undefined}>
    <header className={styles.head}>
      <Link className="back-link" href="/documents"><AppIcon name="arrow" />CV &amp; Portfolio</Link>
      <h1>CV versions</h1>
      <p>CareerForge keeps earlier versions of your CV while you work. Open one to read it, download it or bring it back. Only you can see them.</p>
    </header>

    <nav className={styles.list} aria-label="Versions">
      <ol>
        <li><Link href={PAGE} scroll={false} aria-current={selected ? undefined : "true"}>
          <strong>Your CV now</strong><span className={styles.when}><Moment value={current.editedAt} /></span>
          {versions.length > 0 && <span>{short(current.changes) ?? "Same as the last version"}</span>}
        </Link></li>
        {versions.map(item)}
      </ol>
      {versions.length === 0 && <p>Nothing older yet. When you change your CV, the one you had before appears here.</p>}
    </nav>

    <section className={styles.open} aria-labelledby="version-title">
      <Link className={`back-link ${styles.back}`} href={PAGE} scroll={false}><AppIcon name="arrow" />All versions</Link>
      {selected && (!version || !state) ? <div className={styles.card}><h2 id="version-title">This version is no longer there</h2><p>It was deleted, or the link is old. Choose another one from the list.</p></div> : <>
        <div className={styles.card}>
          <div className={styles.title}>
            <div><h2 id="version-title">{version ? version.name ?? <Moment value={version.editedAt} /> : "Your CV now"}</h2>
              <p>{version ? version.name ? <>As it was on <Moment value={version.editedAt} /></> : "Your CV as it was then" : <>Last changed <Moment value={current.editedAt} /></>}</p></div>
            <div className={styles.actions}>
              {version && version.since.length > 0 && <button type="button" className="button primary" disabled={pending} onClick={() => void write({ action: "restore", id: version.id, revision: current.revision }, "Restored. The CV you had before is in the list.", PAGE)}>
                <AppIcon name="clock" />{busy && !asking ? "Restoring…" : "Restore"}</button>}
              <button type="button" className="button soft" onClick={() => window.print()}><AppIcon name="download" />Download PDF</button>
              {version && <>
                <button type="button" className={styles.icon} aria-label={version.name ? "Change the name" : "Give it a name"} title={version.name ? "Change the name" : "Give it a name"} aria-expanded={asking === "rename"} onClick={() => { setName(version.name ?? ""); setAsking(asking === "rename" ? null : "rename"); }}><AppIcon name="pen" /></button>
                <button type="button" className={styles.icon} aria-label="Delete this version" title="Delete this version" aria-expanded={asking === "delete"} onClick={() => setAsking(asking === "delete" ? null : "delete")}><AppIcon name="trash" /></button>
              </>}
            </div>
          </div>
          {asking === "rename" && <form className={styles.name} onSubmit={rename}>
            <label htmlFor="version-name">Name of this version</label>
            <div><input id="version-name" value={name} onChange={event => setName(event.target.value)} maxLength={80} autoFocus placeholder="For example: Before my internship" /><button className="button primary" disabled={pending}>Save name</button></div>
          </form>}
          {asking === "delete" && version && <div className={styles.confirm} role="group" aria-label="Delete this version?">
            <p>Delete this version? It cannot be brought back. Your CV now stays as it is.</p>
            <div><button type="button" className="button ghost" onClick={() => setAsking(null)}>Keep it</button><button type="button" className="button soft" disabled={pending} onClick={() => void write({ action: "delete", id: version.id }, "Version deleted.", PAGE)}><AppIcon name="trash" />Delete</button></div>
          </div>}
          {version && <div className={styles.since}>
            {version.since.length ? <><h3>What you changed since then</h3><ul>{version.since.map(change => <li key={change}>{change}</li>)}</ul>
              <p>Restore brings back the text, photo and style of this version, for your CV and portfolio. The CV you have now is kept first. Your published website does not change until you update it.</p></>
              : <p>This is the same as your CV now.</p>}
          </div>}
          {version && version.applications.length > 0 && <div className={styles.since}><h3>Your CV when you applied to</h3><ul>{version.applications.map(job => <li key={`${job.title} ${job.company} ${job.on}`}>{job.title} at {job.company}, {day(job.on)}</li>)}</ul></div>}
          {!version && <form className={styles.name} onSubmit={keep}>
            <label htmlFor="keep-name">Keep this CV under a name</label>
            <div><input id="keep-name" value={name} onChange={event => setName(event.target.value)} maxLength={80} required placeholder="For example: CV for internships" /><button className="button primary" disabled={pending || !name.trim()}>{busy ? "Keeping…" : "Keep"}</button></div>
            <small>A version with a name is never removed by itself. Without one, the newest 50 stay.</small>
          </form>}
          {error && <p className={styles.error} role="alert">{error}</p>}
        </div>
        {state && <div className={styles.paper} role="region" tabIndex={0} aria-label="The CV"><SavedCV state={state} /></div>}
      </>}
    </section>
  </div>;
}
