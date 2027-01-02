"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { claimStatusInfo, trustSummary, type ClaimItem, type ClaimKind } from "@/lib/claims/model";
import { issuerForLink, ISSUER_NAMES } from "@/lib/claims/issuers";
import { ClaimBadge } from "./claim-badge";
import { AppIcon } from "./app-icons";
import { SkillCheckRunner } from "./skill-check-runner";

/** A skill check opened right here, over the Verification page. */
function CheckDialog({ skill, learnHref, onClose }: { skill: string; learnHref: string | null; onClose: (passed: boolean) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const passed = useRef(false);
  useEffect(() => { dialog.current?.showModal(); }, []);
  return <dialog ref={dialog} className="check-dialog" aria-label={`${skill} check`} onClose={() => onClose(passed.current)} onCancel={event => { event.preventDefault(); dialog.current?.close(); }}>
    <button type="button" className="check-dialog-x" aria-label="Close" onClick={() => dialog.current?.close()}><AppIcon name="close" /></button>
    <SkillCheckRunner skill={skill} onProfile learnHref={learnHref} onClose={() => dialog.current?.close()} onFinished={outcome => { passed.current = outcome.passed; }} />
  </dialog>;
}

const GROUPS: { kind: ClaimKind; title: string; proof: string; empty: string; add: { href: string; label: string } }[] = [
  { kind: "degree", title: "Education", proof: "Diploma, transcript or graduation certificate", empty: "No education records yet.", add: { href: "/account/history", label: "Add education" } },
  { kind: "employment", title: "Work experience", proof: "Work certificate, contract or reference letter", empty: "No jobs yet.", add: { href: "/account/history", label: "Add experience" } },
  { kind: "language", title: "Languages", proof: "Test score report (IELTS, TOEFL, Duolingo, DELF/DALF, TCF, Goethe…) or a language certificate", empty: "No languages yet.", add: { href: "/account/history#languages", label: "Add languages" } },
  { kind: "skill", title: "Skills", proof: "Course certificate or a CareerForge skill check", empty: "No skills yet.", add: { href: "/account", label: "Add skills" } }
];
const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;
const sentText = (item: ClaimItem) => [item.evidenceCount ? plural(item.evidenceCount, "file") : "", item.linkCount ? plural(item.linkCount, "link") : ""].filter(Boolean).join(" and ") || "Proof";
const dateFormat = new Intl.DateTimeFormat("en", { month: "short", year: "numeric", timeZone: "UTC" });

function ProofButton({ item, onDone }: { item: ClaimItem; onDone: (message: string) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const canAdd = item.status !== "reviewed" && item.status !== "verified" && item.evidenceCount < 5;

  async function upload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;
    if (!/\.(pdf|png|jpe?g)$/i.test(file.name)) { setError("Choose a PDF, PNG or JPG file."); return; }
    if (file.size > 4 * 1024 * 1024) { setError("Choose a file smaller than 4 MB."); return; }
    const form = new FormData();
    form.set("kind", item.kind);
    if (item.kind === "skill") form.set("skill", item.skill ?? ""); else form.set("recordId", item.recordId ?? "");
    form.set("file", file);
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/v1/claims/evidence", { method: "POST", body: form, signal: AbortSignal.timeout(60000) });
      const body = await response.json().catch(() => null);
      if (!response.ok) { setError(body?.error?.message ?? "The proof could not be uploaded."); return; }
      onDone(`Proof sent for “${item.title}”. A reviewer will check it.`);
    } catch { setError("The upload did not finish. Check your connection and try again."); }
    finally { setBusy(false); }
  }

  if (!canAdd) return null;
  const label = item.status === "evidence_submitted" ? (item.evidenceCount ? "Add another file" : "Add a file") : item.status === "rejected" || item.status === "changed" ? "Send new proof" : "Add proof";
  return <div className="claim-proof">
    <input ref={input} type="file" className="sr-only" accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg" onChange={upload} disabled={busy} aria-label={`${label} for ${item.title}`} tabIndex={-1} />
    <button type="button" className={item.status === "self_declared" || item.status === "rejected" || item.status === "changed" ? "button primary claim-proof-button" : "text-button"} onClick={() => input.current?.click()} disabled={busy}>
      {busy ? "Uploading…" : label}
    </button>
    {error && <p className="form-error" role="alert">{error}</p>}
  </div>;
}

/** Adds a public verification link (Coursera, Credly...) as proof for one fact. */
function LinkButton({ item, onDone }: { item: ClaimItem; onDone: (message: string) => void }) {
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (item.status === "reviewed" || item.status === "verified" || item.linkCount >= 3) return null;

  async function save(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (!issuerForLink(url)) { setError(`Paste the public verification link from ${ISSUER_NAMES.slice(0, 4).join(", ")} or another listed issuer.`); return; }
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/v1/claims/links", { method: "POST", headers: { "Content-Type": "application/json" }, signal: AbortSignal.timeout(15000),
        body: JSON.stringify({ kind: item.kind, recordId: item.kind === "skill" ? null : item.recordId, skill: item.kind === "skill" ? item.skill : null, url: url.trim() }) });
      const body = await response.json().catch(() => null);
      if (!response.ok) { setError(body?.error?.message ?? "The link could not be saved."); return; }
      setOpen(false); setUrl("");
      onDone(`${body?.issuer ?? "Verification"} link added for “${item.title}”. A reviewer will check it with the issuer.`);
    } catch { setError("The link did not save. Check your connection and try again."); }
    finally { setBusy(false); }
  }

  if (!open) return <button type="button" className="text-button claim-link-toggle" onClick={() => setOpen(true)}><AppIcon name="external" />Add a verification link</button>;
  return <form className="claim-link-form" onSubmit={save}>
    <label htmlFor={`link-${item.key}`}>Public verification link</label>
    <div>
      <input id={`link-${item.key}`} type="url" inputMode="url" autoComplete="off" spellCheck={false} maxLength={500} placeholder="https://www.coursera.org/verify/…" value={url} onChange={event => setUrl(event.target.value)} disabled={busy} autoFocus aria-describedby={`link-help-${item.key}`} />
      <button type="submit" className="button primary" disabled={busy || !url.trim()}>{busy ? "Saving…" : "Add link"}</button>
      <button type="button" className="text-button" onClick={() => { setOpen(false); setError(""); }} disabled={busy}>Cancel</button>
    </div>
    <small id={`link-help-${item.key}`}>Accepted: {ISSUER_NAMES.join(", ")}. Coursera certificates are confirmed with Coursera directly.</small>
    {error && <p className="form-error" role="alert">{error}</p>}
  </form>;
}

export function ClaimsBoard({ items, learnHrefs = {} }: { items: ClaimItem[]; learnHrefs?: Record<string, string | null> }) {
  const router = useRouter();
  const [checking, setChecking] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const summary = trustSummary(items);
  // The quickest way to a first or next badge: a check that gives its answer at once.
  const quick = items.find(item => item.kind === "skill" && item.checkAvailable);
  const percent = summary.total ? Math.round((summary.confirmed / summary.total) * 100) : 0;

  function done(text: string) { setMessage(text); router.refresh(); }

  return <div className="claims-board">
    <section className="panel claims-summary" aria-label="Verification summary">
      <div>
        <h2>{summary.total ? `${summary.confirmed} of ${summary.total} facts confirmed` : "Nothing to verify yet"}</h2>
        <p>{!summary.total ? "First say what you know or did. Then you prove it on this page." : quick ? `The fastest one: pass the ${quick.title} check and it is confirmed at once.` : "Add proof to a fact. A CareerForge reviewer checks it, and it gets a badge on your CV."}</p>
        {quick && <button type="button" className="button primary" onClick={() => setChecking(quick.title)}>Take the {quick.title} check <AppIcon name="arrow" /></button>}
        {!summary.total && <div className="claims-start"><Link href="/account#skills" className="button primary">Add my skills <AppIcon name="arrow" /></Link><Link href="/account/history" className="button soft">Add a degree or job</Link></div>}
        {!summary.confirmed && <ol className="claims-how" aria-label="How it works"><li>Choose a skill, degree, job or language.</li><li>Pass a short check, or send a certificate.</li><li>Get a badge on your CV and portfolio.</li></ol>}
      </div>
      <div className="claims-meter" role="img" aria-label={`${percent}% of your facts are confirmed`}>
        <div className="claims-meter-bar"><span style={{ width: `${percent}%` }} /></div>
        <dl>
          <div><dt><span className="claim-badge-dot tone-verified" />Confirmed</dt><dd>{summary.confirmed}</dd></div>
          <div><dt><span className="claim-badge-dot tone-pending" />In review</dt><dd>{summary.pending}</dd></div>
          <div><dt><span className="claim-badge-dot tone-neutral" />Self-declared</dt><dd>{summary.selfDeclared}</dd></div>
        </dl>
      </div>
    </section>

    <details className="claims-legend">
      <summary>What the badges mean</summary>
      <ul>{(["self_declared", "evidence_submitted", "reviewed", "verified", "rejected"] as const).map(status => <li key={status}><ClaimBadge status={status} /><span>{claimStatusInfo[status].help}</span></li>)}</ul>
    </details>

    <div aria-live="polite">{message && <p className="notice claims-message" role="status"><AppIcon name="check" /> {message}</p>}</div>

    <p className="claims-rules">Send a PDF, PNG or JPG up to 4 MB, or a public verification link. Only you and CareerForge reviewers can open your files. A reviewer may let our AI service read one, to compare the name and dates with your claim. <Link href="/privacy#proof">How proof is handled</Link></p>

    {GROUPS.map(group => {
      const list = items.filter(item => item.kind === group.kind);
      return <section key={group.kind} className="panel claims-group" aria-labelledby={`claims-${group.kind}`}>
        <header>
          <div><h3 id={`claims-${group.kind}`}>{group.title}</h3><p>{group.proof}</p></div>
          <Link href={group.add.href} className="text-button">{group.add.label}</Link>
        </header>
        {!list.length ? <p className="claims-empty">{group.empty}</p> : <ul className="claims-list">
          {list.map(item => <li key={item.key} className="claim-row" data-status={item.status}>
            <div className="claim-main">
              <strong>{item.title}</strong>
              {item.kind !== "skill" && <span>{item.detail}</span>}
              {item.status === "verified" && item.method && <small>{item.method}{item.date ? ` · ${dateFormat.format(new Date(item.date))}` : ""}</small>}
              {item.status === "reviewed" && item.date && <small>Reviewed · {dateFormat.format(new Date(item.date))}</small>}
              {item.status === "evidence_submitted" && <small>{sentText(item)} sent · waiting for a reviewer</small>}
              {item.status === "rejected" && item.note && <small className="claim-note">Reviewer: {item.note}</small>}
              {item.status === "changed" && <small>You edited this after sending proof.</small>}
            </div>
            <ClaimBadge status={item.status} />
            <div className="claim-actions">
              {item.checkAvailable && <button type="button" className="claim-check-button" onClick={() => setChecking(item.title)}><AppIcon name="checks" />Take the check</button>}
              <ProofButton item={item} onDone={done} />
              <LinkButton item={item} onDone={done} />
            </div>
          </li>)}
        </ul>}
      </section>;
    })}
    <section className="panel claims-group" aria-labelledby="claims-more">
      <header><div><h3 id="claims-more">More ways to prove yourself</h3></div></header>
      <ul className="claims-more">{([["/account/certificates", "workshops", "Earn a CareerForge certificate", "Complete a workshop. Anyone can check the certificate online."], ["/account/projects", "code", "Prove a project you built", "Answer four questions about your own GitHub code in 20 minutes."]] as const).map(([href, icon, title, text]) =>
        <li key={href}><Link href={href}><span aria-hidden="true"><AppIcon name={icon} /></span><span><strong>{title}</strong><small>{text}</small></span><AppIcon name="arrow" /></Link></li>)}</ul>
    </section>
    {checking && <CheckDialog skill={checking} learnHref={learnHrefs[checking.toLowerCase()] ?? null} onClose={passed => { setChecking(null); if (passed) done(`${checking} is now Verified.`); else router.refresh(); }} />}
  </div>;
}
