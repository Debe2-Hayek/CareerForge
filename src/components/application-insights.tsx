"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";
import { followUpMessage, GROUP_MIN, longDate, WAIT_DAYS, type Application, type Insights } from "@/lib/application-insights/model";
import styles from "./application-insights.module.css";
import { HowApplied } from "./how-applied";
import { ThisWeek } from "./this-week";
import { AppIcon } from "@/components/app-icons";

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const stageText = { Applied: "Applied", Interview: "Interview", Offer: "Offer", Rejected: "Said no" } as const;

function CopyMessage({ item, name }: { item: Application; name: string }) {
  const [state, setState] = useState<"" | "Copied" | "Could not copy">("");
  const message = followUpMessage(item, name);
  return <details className={styles.message}>
    <summary>Follow-up message</summary>
    <pre>{message}</pre>
    <button type="button" className="button soft" onClick={async () => { try { await navigator.clipboard.writeText(message); setState("Copied"); } catch { setState("Could not copy"); } }}>{state || "Copy"}</button>
    <span className="sr-only" role="status">{state}</span>
  </details>;
}

function Row({ item, today }: { item: Application; today: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [problem, setProblem] = useState("");
  const [busy, start] = useTransition();
  const dated = item.steps.filter(step => step.eventId !== null);
  const send = (method: "PUT" | "DELETE", body: unknown) => start(async () => {
    setProblem("");
    try {
      const response = await fetch("/api/v1/application-insights", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      if (!response.ok) { setProblem((await response.json().catch(() => null))?.error?.message ?? "This could not be saved. Please try again."); return; }
      setOpen(false);
      router.refresh();
    } catch { setProblem("You seem to be offline. Please try again."); }
  });
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    send("PUT", { jobId: item.jobId, dates: dated.map(step => ({ id: step.eventId, on: String(fields.get(String(step.eventId))) })) });
  }
  const sayable = !item.job.practice;
  return <li className={styles.row}>
    <div className={styles.rowTop}>
      <div className={styles.role}><strong>{item.job.title}</strong><small>{item.job.company}{item.removed && " · no longer in your list"}</small></div>
      <ol className={styles.steps} aria-label="Steps">{item.steps.map(step => <li key={step.stage} data-stage={step.stage}><span>{stageText[step.stage]}</span><small>{step.on ? longDate(step.on) : "day unknown"}</small></li>)}</ol>
      <div className={styles.rowActions}>
        {(dated.length > 0 || sayable) && <button type="button" className="text-button" aria-expanded={open} onClick={() => { setOpen(!open); setProblem(""); }}>{open ? "Close" : "Correct"}<span className="sr-only"> for {item.job.title}</span></button>}
        {item.removed && <button type="button" className="text-button" disabled={busy} onClick={() => send("DELETE", { jobId: item.jobId })}>Leave out<span className="sr-only"> {item.job.title}</span></button>}
      </div>
    </div>
    {open && sayable && <HowApplied jobId={item.jobId} title={item.job.title} channel={item.channel} />}
    {open && dated.length > 0 && <form className={styles.dates} onSubmit={submit}>
      {dated.map(step => <label key={step.stage}><span>{stageText[step.stage]}</span><input type="date" name={String(step.eventId)} defaultValue={step.on ?? today} max={today} required /></label>)}
      <button className="button primary" disabled={busy}>{busy ? "Saving…" : "Save days"}</button>
    </form>}
    {problem && <p className={styles.problem} role="alert">{problem}</p>}
  </li>;
}

/** Everything on this page is counted in src/lib/application-insights/model.ts; this only shows it. */
export function ApplicationInsights({ name, today, real, practice }: { name: string; today: string; real: Insights; practice: Insights }) {
  const [kind, setKind] = useState<"real" | "practice">(real.applications.length || !practice.applications.length ? "real" : "practice");
  const [all, setAll] = useState(false);
  const data = kind === "real" ? real : practice;
  const total = data.applications.length;
  const [first, ...others] = data.tips;
  const list = all ? data.applications : data.applications.slice(0, 8);
  const missingNote = data.comparisons.filter(item => item.clear === null);
  return <div className={styles.page}>
    {practice.applications.length > 0 && <div className={styles.tabs} role="group" aria-label="Which applications">
      {([["real", "Real jobs", real], ["practice", "Practice", practice]] as const).map(([id, label, set]) => <button key={id} type="button" aria-pressed={kind === id} onClick={() => { setKind(id); setAll(false); }}>{label}<span>{set.applications.length}</span></button>)}
    </div>}
    {kind === "practice" && <p className={styles.note}>Practice applications go to invented companies, so they are never mixed with your real results.</p>}

    {data.week && <ThisWeek text={data.week} />}
    {total > 0 && <section className={styles.hero} aria-labelledby="reply-title">
      <div>
        <h2 id="reply-title">{data.ready ? <><b>{data.answered} of {data.ready}</b> {kind === "real" ? "employers" : "practice employers"} replied.</> : <>Too early to tell.</>}</h2>
        <p>{data.ready
          ? <>{data.tooNew > 0 && `${plural(data.tooNew, "newer application")} ${data.tooNew === 1 ? "is" : "are"} not counted yet. `}{data.replyRange && data.ready < 30 && `With so few, your usual reply rate could be anywhere from ${data.replyRange[0]}% to ${data.replyRange[1]}%.`}</>
          : `Employers often need two weeks. ${plural(total, "application")} ${total === 1 ? "is" : "are"} still waiting or ${total === 1 ? "has" : "have"} no known day.`}</p>
      </div>
    </section>}

    <section className={styles.first} aria-labelledby="next-title">
      <div><h2 id="next-title">{first.title}</h2><p>{first.text}</p></div>
      <Link href={first.href} className="button primary">{first.action} <AppIcon name="arrow" /></Link>
    </section>

    {data.unsaid.length > 0 && <section className={styles.card} aria-labelledby="how-title">
      <h2 id="how-title" className={styles.title}>How did you apply?</h2>
      <p className={styles.note}>One press each. Then you see which way gets you interviews.{data.unsaid.length > 2 && ` ${data.unsaid.length} jobs to go.`}</p>
      <ul className={styles.unsaid} tabIndex={-1}>{data.unsaid.slice(0, 2).map(item => <li key={item.jobId}><HowApplied {...item} channel={null} compact /></li>)}</ul>
    </section>}

    {total > 0 && <details className={styles.more}><summary>Show details</summary><div className={styles.page}>
    <section className={styles.card} aria-labelledby="numbers-title">
      <h2 id="numbers-title" className={styles.title}>In numbers</h2>
      <dl className={styles.numbers}>
        <div><dt>Got an interview</dt><dd>{data.interviewed}<small> of {data.ready}</small></dd></div>
        <div><dt>Usual time to a reply</dt><dd>{data.medianReplyDays === null ? "–" : data.medianReplyDays === 0 ? <small>Same day</small> : <>{data.medianReplyDays}<small> {data.medianReplyDays === 1 ? "day" : "days"}</small></>}</dd></div>
        <div><dt>Waiting now</dt><dd>{data.waiting.length}</dd></div>
      </dl>
    </section>
    {others.length > 0 && <section aria-labelledby="also-title">
      <h2 id="also-title" className={styles.title}>Also useful</h2>
      <ul className={styles.tips}>{others.map(tip => <li key={tip.id}><h3>{tip.title}</h3><p>{tip.text}</p><Link href={tip.href} className="text-button">{tip.action} <AppIcon name="arrow" /></Link></li>)}</ul>
    </section>}

    <section className={styles.card} aria-labelledby="stop-title">
      <h2 id="stop-title" className={styles.title}>Where they stop</h2>
      <ul className={styles.bars}>{data.stages.map(({ stage, count, refused, open }) => {
        const detail = [refused && `${refused} said no here`, open && `${open} ${stage === "Applied" ? "without a reply" : stage === "Interview" ? "still open" : "in hand"}`].filter(Boolean).join(" · ");
        return <li key={stage}><span className={styles.barName}>{stage}</span><span className={styles.barTrack} aria-hidden="true" title={`${stage}: ${count} of ${total}`}><i style={{ width: `${count / total * 100}%` }} /></span><strong>{count}</strong><small>{detail || (count ? "" : "None yet")}</small></li>;
      })}</ul>
    </section>

    {data.waiting.length > 0 && <section className={styles.card} aria-labelledby="waiting-title">
      <h2 id="waiting-title" className={styles.title}>Waiting for a reply</h2>
      <ul className={styles.waiting}>{data.waiting.map(item => <li key={item.jobId} data-late={(item.waitingDays ?? 0) >= WAIT_DAYS || undefined}>
        <div className={styles.role}><strong>{item.job.title}</strong><small>{item.job.company}</small></div>
        <span className={styles.days}>{item.waitingDays === null ? "Day unknown" : item.waitingDays === 0 ? "Sent today" : plural(item.waitingDays, "day")}</span>
        {(item.waitingDays ?? 0) >= WAIT_DAYS && kind === "real" && <CopyMessage item={item} name={name} />}
      </li>)}</ul>
    </section>}

    <section className={styles.card} aria-labelledby="works-title">
      <h2 id="works-title" className={styles.title}>What gets you interviews</h2>
      {data.comparisons.length ? <div className={styles.compare}>{data.comparisons.map(item => <div key={item.id} data-early={item.clear === null || undefined}>
        <h3>{item.title}</h3>
        <ul>{item.groups.filter(side => side.total).map(side => <li key={side.label}><span>{side.label}</span><span className={styles.barTrack} aria-hidden="true" title={`${side.label}: ${side.hits} of ${side.total}`}><i style={{ width: `${side.total ? side.hits / side.total * 100 : 0}%` }} /></span><strong>{side.hits} of {side.total}</strong></li>)}</ul>
        <p>{item.clear === null ? `Needs ${GROUP_MIN} on each side before it means anything.` : item.clear ? "A clear difference: unlikely to be chance." : "Too close to call: this could be chance."}</p>
        {item.parts && <ul className={styles.parts}>{item.parts.map(part => <li key={part.label}><span>{part.label}</span><strong>{part.hits} of {part.total}</strong></li>)}</ul>}
      </div>)}</div> : <p className={styles.note}>This fills in when you have results from different kinds of jobs.</p>}
      {data.missing.length > 0 && <div className={styles.gaps}><h3>Asked for by jobs that did not lead to an interview, and not on your profile</h3>
        <ul>{data.missing.map(gap => <li key={gap.skill}>{gap.href ? <Link href={gap.href}>{gap.skill}</Link> : <span>{gap.skill}</span>}<small>{plural(gap.jobs, "job")}</small></li>)}</ul></div>}
      {missingNote.length === 0 && data.comparisons.length > 0 && <p className={styles.note}>Numbers show what happened together, not why.</p>}
    </section>

    <section className={styles.card} aria-labelledby="all-title">
      <h2 id="all-title" className={styles.title}>Every application</h2>
      <p className={styles.note}>Days show when you changed the status. If something happened earlier, correct it here. You can also say how you applied.</p>
      <ul className={styles.rows}>{list.map(item => <Row key={item.jobId} item={item} today={today} />)}</ul>
      {data.applications.length > list.length && <button type="button" className={`button soft ${styles.all}`} onClick={() => setAll(true)}>Show all {data.applications.length}</button>}
    </section>

    <details className={styles.how}><summary>How this is counted</summary><ul>
      <li>A job counts once you mark it Applied. Setting it back to Saved takes it out.</li>
      <li>Replies are counted after an answer, or after {WAIT_DAYS} days of silence.</li>
      <li>Jobs you removed after applying still count, because leaving out refusals would make the result look better than it is.</li>
      <li>A difference is called clear only when chance alone would rarely produce it.</li>
      <li>No AI is used here. Only you can see this page.</li>
    </ul></details>
    </div></details>}
  </div>;
}
