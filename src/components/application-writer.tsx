"use client";

import { AppIcon } from "./app-icons";
import { useState } from "react";
import { agentEventSchema, agentRunSchema, editWarningSchema, MAX_REVISIONS, NODES, nodeInfo, type AgentNode, type AgentRun, type EditWarning } from "@/lib/application-agent/model";
import styles from "./application-agent.module.css";

type Log = { node: AgentNode; note: string }[];
export type Live = { log: Log; next: AgentNode | "end" };

/** Writes, decides on and deletes the application for one job. `onChange` runs after the server changed something. */
export function useApplicationWriter(jobId: string, initial: AgentRun | null, onChange: () => void) {
  const [run, setRun] = useState(initial);
  const [live, setLive] = useState<Live | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function prepare(options: { anyway?: boolean; resume?: boolean } = {}) {
    if (busy) return;
    if (run && (run.status === "approved" || run.status === "review") && !window.confirm("Prepare this application again? The current text will be replaced.")) return;
    const log: Log = options.resume && run ? [...run.state.log] : [];
    let ended = false;
    setBusy(true); setError("");
    setLive({ log: [...log], next: options.resume && run ? run.state.next : "eligibility" });
    try {
      const response = await fetch("/api/v1/application-agent", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ jobId, ...options }), signal: AbortSignal.timeout(290000) });
      if (!response.ok || !response.body) { const body = await response.json().catch(() => null); setError(body?.error?.message ?? "The writing could not start. Please try again."); return; }
      const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
      for (let buffer = "", more = true; more;) {
        const { value, done } = await reader.read();
        more = !done; buffer += value ?? "";
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const text of lines) {
          const event = agentEventSchema.parse(JSON.parse(text));
          if (event.type === "step") { log.push({ node: event.node, note: event.note }); setLive({ log: [...log], next: event.next }); }
          else { ended = true; if (event.run) setRun(event.run); if (event.type === "error") setError(event.message); }
        }
      }
      if (!ended) throw new Error("cut off");
    } catch { setError("The connection was lost. Finished steps are saved: refresh the page to continue."); }
    finally { setLive(null); setBusy(false); onChange(); }
  }

  async function change(method: "PATCH" | "DELETE", body: Record<string, unknown>): Promise<EditWarning | null> {
    if (busy) return null;
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/v1/application-agent", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ jobId, ...body }), signal: AbortSignal.timeout(80000) });
      const answer = await response.json().catch(() => null);
      if (!response.ok) { setError(answer?.error?.message ?? "That did not work. Please try again."); return null; }
      if (answer?.warning) return editWarningSchema.parse(answer.warning);
      setRun(method === "DELETE" ? null : agentRunSchema.parse(answer.run));
      onChange();
    } catch { setError("The request did not finish. Please try again."); }
    finally { setBusy(false); }
    return null;
  }
  return { run, live, busy, error, prepare, change };
}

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


const Steps = ({ log }: { log: Log }) => <ol className={styles.log} aria-label="What was done">{log.map((item, i) => <li key={i}><strong>{nodeInfo[item.node].label}</strong><span>{item.note}</span></li>)}</ol>;

/** While it works: one line and a bar. Every step is there for whoever wants to see them. */
export function Writing({ live }: { live: Live }) {
  const { log, next } = live;
  const at = next === "end" ? NODES.length : NODES.indexOf(next);
  const title = next === "end" ? "Finishing" : nodeInfo[next].label, text = next === "end" ? "Getting your application ready" : nodeInfo[next].does;
  return <div className={styles.writing}>
    <div className={styles.now} role="status"><strong>{title}</strong><span>{text}</span></div>
    <div className={styles.bar} role="progressbar" aria-label="Writing your application" aria-valuemin={0} aria-valuemax={NODES.length} aria-valuenow={at}><i style={{ width: `${Math.max(4, at / NODES.length * 100)}%` }} /></div>
    <p className={styles.note}>Usually one to two minutes. You can leave this page: finished steps are saved.</p>
    <details className={styles.facts}><summary>See every step</summary><Flow log={log} active={next !== "end" ? next : null} /><Steps log={log} /></details>
  </div>;
}

/** Afterwards: how the application was made. */
export const Made = ({ run }: { run: AgentRun }) => <details className={styles.facts}><summary>How this was written ({run.state.log.length} steps)</summary><Flow log={run.state.log} active={null} /><Steps log={run.state.log} /></details>;
