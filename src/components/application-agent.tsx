"use client";

import Link from "next/link";
import { AppIcon } from "./app-icons";
import { EmptyStart } from "./empty-start";
import { useRef, useState, type FormEvent } from "react";
import { agentEventSchema, agentRunSchema, editWarningSchema, MAX_REVISIONS, NODES, nodeInfo, type AgentNode, type AgentRun, type EditWarning, type RunStatus } from "@/lib/application-agent/model";
import type { AgentJobOption, CvLook } from "@/lib/application-agent/server";
import type { AgentHistoryEvent, AgentRules, FormProfile, Submission } from "@/lib/application-agent/sending";
import { useRouter } from "next/navigation";
import { ApplicationResult } from "./application-result";
import { HistoryPanel, RulesPanel, SendPanel } from "./application-send";
import styles from "./application-agent.module.css";

type Log = { node: AgentNode; note: string }[];
type Live = { jobId: string; log: Log; next: AgentNode | "end" };
const statusLabel: Record<RunStatus, string> = { running: "Not finished", stopped: "Stopped", review: "Waiting for you", approved: "Approved", declined: "Declined" };

/** The graph itself: which step is running, how often each ran, and the way back to the writer. */
function Flow({ log, active }: { log: Log; active: AgentNode | null }) {
  const finished = log.some(item => item.node === "finish");
  const visits = (node: AgentNode) => log.filter(item => item.node === node).length;
  const rewrites = Math.max(0, visits("write") - 1);
  return <div className={styles.flow}>
    <ol aria-label="Steps of the agent">{NODES.map(node => {
      const count = visits(node), state = active === node ? "active" : count ? "done" : "waiting";
      return <li key={node} data-state={state} data-node={node} aria-current={active === node ? "step" : undefined}>
        <span className={styles.dot} aria-hidden="true">{state === "done" ? <AppIcon name="check" /> : NODES.indexOf(node) + 1}</span>
        <strong>{nodeInfo[node].label}</strong>
        <small>{nodeInfo[node].does}</small>
        <span className={styles.by} data-ai={nodeInfo[node].by === "AI agent"}>{nodeInfo[node].by}{count > 1 ? ` · ran ${count} times` : finished && !count ? " · skipped" : ""}</span>
      </li>;
    })}</ol>
    <p className={styles.loop} data-used={rewrites > 0}><span>{rewrites ? `Sent back to the writer ${rewrites} of ${MAX_REVISIONS} times` : `Can go back to the writer, at most ${MAX_REVISIONS} times`}</span></p>
  </div>;
}

export function ApplicationAgent({ jobs: initial, name, look, hasCv, rules: savedRules, history, form, initialJobId, available }: { jobs: AgentJobOption[]; name: string; look: CvLook; hasCv: boolean; rules: AgentRules; history: AgentHistoryEvent[]; form: FormProfile; initialJobId: string | null; available: boolean }) {
  const [jobs, setJobs] = useState(initial);
  const [rules, setRules] = useState(savedRules);
  const router = useRouter();
  const [selected, setSelected] = useState(() => initial.find(job => job.id === initialJobId)?.id ?? initial[0]?.id ?? null);
  const [live, setLive] = useState<Live | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const outcome = useRef<HTMLDivElement>(null);
  const job = jobs.find(item => item.id === selected) ?? null;
  const run = job?.run ?? null;
  const setRun = (jobId: string, next: AgentRun | null) => setJobs(list => list.map(item => item.id === jobId ? { ...item, run: next } : item));

  const setSubmission = (jobId: string, submission: Submission) => { setJobs(list => list.map(item => item.id === jobId ? { ...item, submission } : item)); router.refresh(); };
  const locked = job?.submission?.status === "sent" || job?.submission?.status === "sending";

  async function prepare(options: { anyway?: boolean; resume?: boolean } = {}) {
    if (!job || busy) return;
    if (run && (run.status === "approved" || run.status === "review") && !window.confirm("Prepare this application again? The current text will be replaced.")) return;
    const jobId = job.id, log: Log = options.resume && run ? [...run.state.log] : [];
    let ended = false;
    setBusy(true); setError("");
    setLive({ jobId, log: [...log], next: options.resume && run ? run.state.next : "eligibility" });
    try {
      const response = await fetch("/api/v1/application-agent", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ jobId, ...options }), signal: AbortSignal.timeout(290000) });
      if (!response.ok || !response.body) { const body = await response.json().catch(() => null); setError(body?.error?.message ?? "The agent could not start. Please try again."); return; }
      const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
      for (let buffer = "", more = true; more;) {
        const { value, done } = await reader.read();
        more = !done; buffer += value ?? "";
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const text of lines) {
          const event = agentEventSchema.parse(JSON.parse(text));
          if (event.type === "step") { log.push({ node: event.node, note: event.note }); setLive({ jobId, log: [...log], next: event.next }); }
          else { ended = true; if (event.run) setRun(jobId, event.run); if (event.type === "error") setError(event.message); }
        }
      }
      if (!ended) throw new Error("cut off");
    } catch { setError("The connection was lost. Finished steps are saved: refresh the page to continue."); }
    finally { setLive(null); setBusy(false); if (ended) requestAnimationFrame(() => outcome.current?.focus({ preventScroll: true })); }
  }

  async function change(method: "PATCH" | "DELETE", body: Record<string, unknown>): Promise<EditWarning | null> {
    if (!job || busy) return null;
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/v1/application-agent", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ jobId: job.id, ...body }), signal: AbortSignal.timeout(80000) });
      const answer = await response.json().catch(() => null);
      if (!response.ok) { setError(answer?.error?.message ?? "That did not work. Please try again."); return null; }
      if (answer?.warning) return editWarningSchema.parse(answer.warning);
      setRun(job.id, method === "DELETE" ? null : agentRunSchema.parse(answer.run));
      router.refresh(); // approving also saves the job, which belongs in the history
    } catch { setError("The request did not finish. Please try again."); }
    finally { setBusy(false); }
    return null;
  }
  function remove(event: FormEvent) {
    event.preventDefault();
    if (window.confirm("Delete this prepared application?")) void change("DELETE", {});
  }

  const extras = <div className={styles.extras}><RulesPanel rules={rules} onRules={next => { setRules(next); router.refresh(); }} /><HistoryPanel events={history} /></div>;
  if (!jobs.length) return <div className={styles.page}><EmptyStart icon="jobs" title="Save a job first" text="The agent works on one real job at a time. Save a role you like, then come back here." href="/jobs" action="Find a job" steps={[["It reads the job", "And compares it with your saved profile."], ["It writes, then checks", "Every sentence must match something in your profile, or it is taken out."], ["You decide", "Edit it, copy it, and send it yourself."]]} />{extras}</div>;

  const log = live?.log ?? run?.state.log ?? [];
  const running = live !== null;
  const match = run?.state.match;
  const steps = <ol className={styles.log} aria-label="What the agent did" aria-live="polite">{log.map((item, i) => <li key={i}><strong>{nodeInfo[item.node].label}</strong><span>{item.note}</span></li>)}</ol>;
  return <div className={styles.page}>
    <section className={`panel ${styles.picker}`} aria-labelledby="agent-jobs">
      <h2 id="agent-jobs">Choose a job</h2>
      <div className={styles.jobs} role="radiogroup" aria-labelledby="agent-jobs">{jobs.map(item => <label key={item.id} className={styles.job}>
        <input type="radio" name="agent-job" checked={item.id === selected} disabled={busy} onChange={() => { setSelected(item.id); setError(""); }} />
        <span><strong>{item.title}</strong><small>{[item.company, item.location, item.demo && "Demo role", item.closed && "Closed"].filter(Boolean).join(" · ")}</small></span>
        {item.submission?.status === "sent" ? <em className={styles.status} data-status="approved">Sent</em> : item.run && <em className={styles.status} data-status={item.run.status}>{statusLabel[item.run.status]}</em>}
      </label>)}</div>
    </section>

    {job && <section className={`panel ${styles.agent}`} aria-labelledby="agent-title" aria-busy={running}>
      <div className={styles.head}>
        <div><h2 id="agent-title">{job.title}</h2><p>{job.company}{match && !running ? ` · ${match.score}% match` : ""}</p></div>
        <div className={styles.buttons}>
          {run?.status === "running" && !running && <button type="button" className="button primary" disabled={busy || !available} onClick={() => void prepare({ resume: true })}>Continue</button>}
          {run?.status === "stopped" && run.state.stopped?.code === "low_match" && !running && <button type="button" className="button primary" disabled={busy || !available} onClick={() => void prepare({ anyway: true })}>Prepare anyway</button>}
          {!locked && <button type="button" className={run ? styles.quiet : "button primary"} disabled={busy || !available} onClick={() => void prepare()}>{running ? "Working…" : run ? "Start again" : "Prepare application"}</button>}
          {run && !running && !locked && <form onSubmit={remove}><button type="submit" className={styles.quiet} disabled={busy}>Delete</button></form>}
        </div>
      </div>
      {running ? <><div className={styles.now}><strong>{live.next === "end" ? "Finishing" : nodeInfo[live.next].label}</strong><span>{live.next === "end" ? "Getting your application ready" : nodeInfo[live.next].does}</span></div><Flow log={log} active={live.next !== "end" ? live.next : null} />{steps}</>
        : log.length > 0 && (run?.state.result ? <details className={styles.facts}><summary>What the agent did ({log.length} steps)</summary><Flow log={log} active={null} />{steps}</details> : steps)}
      {error && <p className="form-error" role="alert">{error}</p>}
      {!available && <p className={styles.note}>The AI is not connected right now, so new applications cannot be prepared.</p>}
      {!run && !running && <>
        <ul className={styles.get}>
          <li><AppIcon name="cv" /><span><strong>Your CV for this job</strong>Your own CV, reworded and reordered. Every change is shown.</span></li>
          <li><AppIcon name="pen" /><span><strong>A cover letter</strong>Short, and only with facts about you.</span></li>
          <li><AppIcon name="checks" /><span><strong>What the job asks for</strong>What you can show, and what to learn next.</span></li>
        </ul>
        <p className={styles.note}>{hasCv ? "It uses the CV you made in CV & Portfolio, and your profile." : "You have no CV yet, so it makes one from your profile."} Takes one to two minutes. The AI gets the job text and your skills, work, education, projects and languages. It does not get your name, email or phone number, unless you wrote them in those texts.</p>
      </>}
      {run?.state.stopped && !running && <div className={styles.stopped}><strong>The agent stopped before writing.</strong><p>{run.state.stopped.text}</p>
        {run.state.stopped.code === "empty_profile" && <Link href="/account" className={styles.quiet}>Complete my profile</Link>}
        {run.state.stopped.code === "low_match" && <Link href={`/cv-analysis?job=${encodeURIComponent(job.id)}`} className={styles.quiet}>See what is missing</Link>}</div>}
    </section>}

    <div ref={outcome} tabIndex={-1} className={styles.outcome}>
      {run?.state.result && !running && job?.submission?.status !== "sent" && run.status !== "running" && run.status !== "stopped" && <ApplicationResult key={`${run.jobId} ${run.updatedAt}`} run={run} name={name} look={look} hasCv={hasCv} busy={busy} label={statusLabel[run.status]} onDecide={body => change("PATCH", body)} />}
    </div>
    {job?.demo && !job.closed && run?.status === "approved" && !running && <SendPanel key={job.id} job={job} profile={form} consent={rules.consent} submission={job.submission} onSubmission={submission => setSubmission(job.id, submission)} />}
    {extras}
  </div>;
}
