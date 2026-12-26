"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { adaptResponseSchema, THEME, type AdaptedProject } from "@/lib/project-ideas/adapted";
import styles from "./roadmaps.module.css";

/** "Make it yours": the learner's own version of a brief, written by the AI and checked by code. */
export function AdaptProject({ roadmapId, projectId, plan, available, onPlan }: {
  roadmapId: string; projectId: string; plan: AdaptedProject | null; available: boolean; onPlan: (plan: AdaptedProject | null) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  if (!available && !plan) return null;

  async function call(method: "POST" | "DELETE", theme = "") {
    if (busy) return;
    setBusy(true); setError(""); setNote("");
    try {
      const response = await fetch("/api/v1/learning/adapt-project", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ roadmapId, projectId, theme }), signal: AbortSignal.timeout(70000) });
      const body = await response.json().catch(() => null);
      if (!response.ok) { setError(body?.error?.message ?? "That did not work. Please try again."); return; }
      if (method === "DELETE") { onPlan(null); return; }
      const parsed = adaptResponseSchema.safeParse(body);
      if (!parsed.success) { setError("The AI answer could not be checked. Please try again."); return; }
      onPlan(parsed.data.plan);
      setNote([
        parsed.data.saved ? "Saved to your account." : "This version could not be saved. Copy what you need before you leave.",
        parsed.data.cached ? "Nothing changed since last time, so no AI request was used." : parsed.data.remaining !== null ? `AI requests left today: ${parsed.data.remaining}.` : ""
      ].filter(Boolean).join(" "));
    } catch { setError("The request did not finish. Please try again."); }
    finally { setBusy(false); }
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const theme = String(new FormData(event.currentTarget).get("theme") ?? "").trim();
    if (!THEME.test(theme)) { setError("Use letters, numbers and simple punctuation in the theme."); return; }
    void call("POST", theme);
  }
  const practised = new Map(plan?.steps.flatMap(step => step.gaps).map(gap => [gap.id, gap]));

  return <section className={`${styles.panelBlock} ${styles.adapt}`} aria-labelledby="adapt-title" aria-busy={busy}>
    <h3 id="adapt-title">{plan ? "Your version" : "Make it yours"}{plan?.theme && `: ${plan.theme}`}{plan?.test && <em> test AI, not real</em>}</h3>
    {plan
      ? <>
        {plan.intro && <p>{plan.intro}</p>}
        <ol className={styles.adaptSteps}>{plan.steps.map((step, i) => <li key={i}>
          <strong>{step.title}</strong>
          <p>{step.detail}</p>
          {step.gaps.length > 0 && <ul className={styles.gapTags} aria-label="Gaps this step practises">{step.gaps.map(gap => <li key={gap.id}><Link href={`/learning-roadmap/${roadmapId}?topic=${gap.id}`} target="_blank">{gap.title}<span className="sr-only"> (opens in a new tab)</span></Link></li>)}</ul>}
        </li>)}</ol>
        <p className={styles.hint}>{practised.size > 0 ? `Practises ${practised.size} of your gaps. ` : ""}Written by AI from the brief below, and checked so that every requirement is still here. Use your judgement.</p>
      </>
      : <p>The AI rewrites this brief around the topics you still need, in a theme you like. Every requirement stays.</p>}
    {available && <form className={styles.evidenceForm} onSubmit={submit}>
      <label>Theme (optional)
        <input name="theme" maxLength={60} defaultValue={plan?.theme ?? ""} placeholder="For example: a football club" disabled={busy} />
      </label>
      <div className={styles.row}>
        <button type="submit" className={plan ? styles.ghostButton : "button primary"} disabled={busy}>{busy ? "Working…" : plan ? "Adapt again" : "Adapt with AI"}</button>
        {plan && <button type="button" className={styles.ghostButton} disabled={busy} onClick={() => void call("DELETE")}>Remove my version</button>}
      </div>
    </form>}
    {error && <p className="form-error" role="alert">{error}</p>}
    <p className={styles.hint} role="status">{note}</p>
    {available && !plan && <p className={styles.hint}>Sends the brief, your theme and the names of topics you know or still need. Nothing else from your profile. Uses one of 5 AI requests a day.</p>}
  </section>;
}
