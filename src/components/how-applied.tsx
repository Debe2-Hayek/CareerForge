"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { channelKeys, channels, type Channel } from "@/lib/application-insights/channels";
import { AppIcon } from "./app-icons";
import styles from "./how-applied.module.css";

/** Keeps the answer. Returns what went wrong, or an empty text. */
async function save(jobId: string, channel: Channel | null) {
  try {
    const response = await fetch("/api/v1/application-insights", { method: "PATCH", headers: { "Content-Type": "application/json" }, signal: AbortSignal.timeout(15000), body: JSON.stringify({ jobId, channel }) });
    return response.ok ? "" : (await response.json().catch(() => null))?.error?.message ?? "This could not be saved. Please try again.";
  } catch { return "Connection interrupted. Please try again."; }
}

/** One question, one press: how did you apply? Answered, it becomes a short line that can be changed. */
export function HowApplied({ jobId, title, channel, compact }: { jobId: string; title: string; channel: Channel | null; /** In a list: the job is named and there is no card around it. */ compact?: boolean }) {
  const router = useRouter();
  const [chosen, setChosen] = useState(channel);
  const [open, setOpen] = useState(!channel);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const change = useRef<HTMLButtonElement>(null);
  async function choose(next: Channel, button: HTMLElement) {
    setBusy(true); setProblem("");
    const wrong = await save(jobId, next);
    setBusy(false);
    if (wrong) { setProblem(wrong); return; }
    setChosen(next);
    if (compact) { // The row makes way for the next job; the focus stays in the list.
      toast("Saved how you applied."); button.closest("ul")?.focus({ preventScroll: true });
    } else { setOpen(false); requestAnimationFrame(() => change.current?.focus({ preventScroll: true })); }
    router.refresh();
  }
  const Heading = compact ? "h3" : "h2";
  return <div className={`${styles.ask} ${compact ? "" : styles.card}`}>
    {open ? <>
      <div><Heading id={`how-${jobId}`}>{compact ? title : "How did you apply?"}</Heading>{!compact && <p>One press. My results then shows which way gets you interviews.</p>}</div>
      <div className={styles.ways} role="group" aria-label={`How did you apply for ${title}?`}>{channelKeys.map(key => <button key={key} type="button" aria-pressed={key === chosen} disabled={busy} onClick={event => void choose(key, event.currentTarget)}>{channels[key]}</button>)}</div>
    </> : <p className={styles.done}><AppIcon name="check" /><span>How you applied: <strong>{channels[chosen!]}</strong></span><button ref={change} type="button" className="text-button" onClick={() => setOpen(true)}>Change<span className="sr-only"> how you applied for {title}</span></button></p>}
    {problem && <p className="form-error" role="alert">{problem}</p>}
  </div>;
}
