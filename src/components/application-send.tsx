"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { eventText, practiceForm, submissionSchema, type AgentHistoryEvent, type AgentRules, type FormField, type FormJob, type FormProfile, type Submission } from "@/lib/application-agent/sending";
import styles from "./application-agent.module.css";
import { Choice } from "@/components/ui/select";

const when = (value: string) => <time dateTime={value} suppressHydrationWarning>{new Date(value).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })}</time>;
async function api(path: string, method: string, body: unknown) {
  try {
    const response = await fetch(`/api/v1/application-agent/${path}`, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(40000) });
    const answer = await response.json().catch(() => null);
    return response.ok ? { answer } : { error: String(answer?.error?.message ?? "That did not work. Please try again.") };
  } catch { return { error: "The connection was lost. Try again in half a minute: the same application can never arrive twice." }; }
}

function Field({ field, busy }: { field: FormField; busy: boolean }) {
  const shared = { name: field.id, required: field.required, disabled: busy, defaultValue: field.value };
  return <label>{field.label}
    {field.options ? <Choice {...shared} defaultValue={String(field.value ?? "")} placeholder="Choose an answer" options={field.options.map(option => [option, option] as const)} />
      : <input {...shared} type={field.type} maxLength={500} {...(field.type === "number" ? { min: 1, max: 60 } : {})} />}
  </label>;
}

/** The approved application of a practice job: the employer's form, then the receipt. */
export function SendPanel({ job, profile, rules, submission, onSubmission }: { job: FormJob & { id: string; company: string }; profile: FormProfile; rules: AgentRules; submission: Submission | null; onSubmission: (submission: Submission) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [allowed, setAllowed] = useState(rules.consent);
  const fields = practiceForm(job, profile);
  async function run(method: "POST" | "DELETE", body: object) {
    if (busy) return;
    setBusy(true); setError("");
    const { answer, error: problem } = await api("send", method, body);
    const read = submissionSchema.safeParse(answer?.submission);
    if (read.success) onSubmission(read.data); else setError(problem ?? "The answer could not be read. Refresh the page to see what happened.");
    setBusy(false);
  }
  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    // Read now: while it is busy the fields are disabled, and a disabled field has no answer.
    const answers = Object.fromEntries([...new FormData(event.currentTarget)].map(([key, value]) => [key, String(value)]));
    if (!rules.consent) {
      // The tick is the person's permission. It is kept as one of their rules, so it is asked once.
      setBusy(true); setError("");
      const { error: problem } = await api("rules", "PUT", { ...rules, consent: true });
      setBusy(false);
      if (problem) { setError(problem); return; }
    }
    void run("POST", { jobId: job.id, answers });
  }

  if (submission?.status === "sent") return <section className={`panel ${styles.result}`} aria-labelledby="agent-send">
    <div className={styles.head}>
      <div><h2 id="agent-send">{job.company} received your application</h2><p>This is a practice employer inside CareerForge, so nobody will answer. This job now says Applied.</p></div>
      <span className={styles.status} data-status="approved">Sent</span>
    </div>
    <dl className={styles.receipt}><div><dt>Reference</dt><dd>{submission.reference}</dd></div><div><dt>Received</dt><dd>{submission.sentAt && when(submission.sentAt)}</dd></div></dl>
    <details className={styles.facts}><summary>What was sent</summary><div className={styles.sent}>
      <dl>{submission.payload.answers.map(item => <div key={item.label}><dt>{item.label}</dt><dd>{item.value}</dd></div>)}</dl>
      <h3>CV text</h3><p>{submission.payload.cv.headline}</p><p>{submission.payload.cv.summary}</p>
      {submission.payload.cv.highlights.length > 0 && <ul>{submission.payload.cv.highlights.map((item, i) => <li key={i}>{item}</li>)}</ul>}
      <p>{submission.payload.cv.skills.join(", ")}</p>
      <h3>Cover letter</h3><p>{submission.payload.letter}</p>
    </div></details>
    {error && <p className="form-error" role="alert">{error}</p>}
    <div className={styles.actions}><button type="button" className={styles.quiet} disabled={busy} onClick={() => { if (window.confirm("Withdraw this application?")) void run("DELETE", { jobId: job.id }); }}>{busy ? "Withdrawing…" : "Withdraw"}</button><small>Withdrawing tells the practice employer you are no longer interested.</small></div>
  </section>;

  const groups = [["From your profile", "Filled in for you. Check it and correct it for this application.", "profile"], ["Only you can answer", "CareerForge never guesses these. Your answers are kept only with this application.", "you"]] as const;
  return <section className={`panel ${styles.result}`} aria-labelledby="agent-send">
    <div className={styles.head}><div><h2 id="agent-send">Send it to {job.company}</h2><p>A practice employer inside CareerForge, so you can try the whole process safely.</p></div></div>
    {submission?.status === "failed" && <div className={styles.stopped} role="status"><strong>The last try was not delivered.</strong><p>{submission.error} The employer received nothing. You can send it again.</p></div>}
    {submission?.status === "sending" && <div className={styles.stopped} role="status"><strong>The last try was cut off.</strong><p>Send again to find out: if it already arrived, it will not be sent twice.</p></div>}
    {submission?.status === "withdrawn" && <p className={styles.note}>You withdrew an earlier application for this job.</p>}
    <form className={styles.form} onSubmit={event => void send(event)} aria-busy={busy}>
      {groups.map(([title, text, from]) => <fieldset key={from}><legend>{title}</legend><p>{text}</p><div>{fields.filter(field => field.from === from).map(field => <Field key={field.id} field={field} busy={busy} />)}</div></fieldset>)}
      {!rules.consent && <label className={styles.consent}><input type="checkbox" checked={allowed} disabled={busy} onChange={event => setAllowed(event.target.checked)} /><span><strong>Allow sending to practice employers</strong><small>Only applications you approved, and only when you press Send. You can turn this off in Applications, under “Your rules and history”.</small></span></label>}
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className={styles.actions}>
        <button type="submit" className="button primary" disabled={busy || !allowed}>{busy ? "Sending…" : "Send application"}</button>
        <small>{allowed ? "Sends your approved CV text, your letter and these answers." : "Tick the box above to send."}</small>
      </div>
    </form>
  </section>;
}

export function RulesPanel({ rules }: { rules: AgentRules }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const router = useRouter();
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const data = new FormData(event.currentTarget);
    const next: AgentRules = { consent: data.has("consent"), dailyLimit: Number(data.get("dailyLimit")), minMatch: Number(data.get("minMatch")), excluded: String(data.get("excluded")).split("\n").map(line => line.trim()).filter(Boolean) };
    setBusy(true); setError(""); setNote("");
    const { error: problem } = await api("rules", "PUT", next);
    if (problem) setError(problem); else { setNote("Saved."); router.refresh(); }
    setBusy(false);
  }
  return <section className={`panel ${styles.result}`} aria-labelledby="agent-rules">
    <div className={styles.head}><div><h2 id="agent-rules">Your rules</h2><p>Checked again every time you send.</p></div></div>
    <form className={styles.form} onSubmit={event => void save(event)} onChange={() => setNote("")}>
      <label className={styles.consent}><input type="checkbox" name="consent" defaultChecked={rules.consent} disabled={busy} /><span><strong>Allow sending to practice employers</strong><small>Only applications you approved, and only when you press Send. You can turn this off at any time.</small></span></label>
      <div className={styles.rules}>
        <label>Most applications in 24 hours<input type="number" name="dailyLimit" min={1} max={20} required defaultValue={rules.dailyLimit} disabled={busy} /></label>
        <label>Ask me first when the match is under (%)<input type="number" name="minMatch" min={0} max={100} required defaultValue={rules.minMatch} disabled={busy} /></label>
        <label>Companies to leave out, one per line<textarea name="excluded" rows={3} maxLength={4000} defaultValue={rules.excluded.join("\n")} disabled={busy} /></label>
      </div>
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className={styles.actions}><button type="submit" className={styles.quiet} disabled={busy}>{busy ? "Saving…" : "Save rules"}</button><small role="status">{note}</small></div>
    </form>
  </section>;
}

/** Newest first, grouped by day, a few at a time: no scrolling box inside the page. */
const FIRST_EVENTS = 8;
const dayOf = (value: string) => new Date(value).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });

export function HistoryPanel({ events }: { events: AgentHistoryEvent[] }) {
  const [all, setAll] = useState(false);
  const days: { day: string; items: AgentHistoryEvent[] }[] = [];
  for (const event of all ? events : events.slice(0, FIRST_EVENTS)) {
    const day = dayOf(event.createdAt);
    if (days.at(-1)?.day === day) days.at(-1)!.items.push(event); else days.push({ day, items: [event] });
  }
  return <section className={`panel ${styles.result}`} aria-labelledby="agent-history">
    <div className={styles.head}><div><h2 id="agent-history">History</h2><p>Everything sent or changed, newest first. Only you see it, and nobody can edit it.</p></div></div>
    {events.length ? <>
      {days.map(({ day, items }) => <div key={items[0].id} className={styles.day}><h3 suppressHydrationWarning>{day}</h3>
        <ol className={styles.history}>{items.map(event => <li key={event.id}><span>{eventText(event)}</span><time dateTime={event.createdAt} suppressHydrationWarning>{new Date(event.createdAt).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}</time></li>)}</ol></div>)}
      {events.length > FIRST_EVENTS && <button type="button" className={`${styles.quiet} ${styles.more}`} aria-expanded={all} onClick={() => setAll(open => !open)}>{all ? "Show fewer" : `Show all ${events.length}`}</button>}
    </> : <p className={styles.note}>Nothing yet. Saving a job or sending an application appears here.</p>}
  </section>;
}
