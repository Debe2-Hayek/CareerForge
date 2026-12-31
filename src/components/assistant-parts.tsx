"use client";

import Link from "next/link";
import { Fragment, useMemo, useState, type MouseEvent, type ReactNode } from "react";
import { boldSpans, toBlocks, type ChatMessage } from "@/lib/assistant/chat-store";
import { linkify, shownPart, sourcesOf, type Source } from "@/lib/assistant/citations";
import type { JobCard, Proposal } from "@/lib/assistant/task-types";
import { AppIcon } from "./app-icons";
import { pointAt } from "./guide-point";
import { runProposal, runUndo, type Undo } from "./task-run";

// What an answer is made of. The assistant's page and the robot's chat draw answers with the same parts.

/** "Show me" takes the student to the exact place on the page. */
function ShowMe({ source }: { source: Source }) {
  const id = shownPart(source.href)!;
  const press = (event: MouseEvent) => { if (event.metaKey || event.ctrlKey || event.shiftKey || event.button) return; event.preventDefault(); pointAt(id); };
  return <Link href={source.href} prefetch={false} className="assistant-show" aria-label={`Show me: ${source.title}`} onClick={press}><AppIcon name="eye" size={16} />Show me</Link>;
}
/** One line of an answer: sources become numbers, CareerForge page links become chips, **bold** stays bold. */
function Inline({ text, sources }: { text: string; sources: Source[] }) {
  return <>{linkify(text).map((segment, i) => "source" in segment
    ? shownPart(segment.source.href) ? <ShowMe key={i} source={segment.source} />
      : <Link key={i} href={segment.source.href} className="assistant-cite" title={segment.source.title} aria-label={`Source: ${segment.source.title}`}>{sources.findIndex(source => source.href === segment.source.href) + 1}</Link>
    : "href" in segment
    ? <Link key={i} href={segment.href} className="assistant-link">{segment.label}</Link>
    : <Fragment key={i}>{boldSpans(segment.text).map((part, j) => part.bold ? <strong key={j}>{part.text}</strong> : <Fragment key={j}>{part.text}</Fragment>)}</Fragment>)}</>;
}
/** An answer laid out as paragraphs, lists and headings, never as raw HTML. */
export function Reply({ text }: { text: string }) {
  const blocks = useMemo(() => toBlocks(text), [text]);
  const sources = useMemo(() => sourcesOf(text), [text]);
  return <><div className="chat-answer">{blocks.map((block, i): ReactNode => {
    if (block.kind === "h") return <h3 key={i}><Inline text={block.text} sources={sources} /></h3>;
    if (block.kind === "p") return <p key={i}><Inline text={block.text} sources={sources} /></p>;
    const List = block.kind;
    return <List key={i}>{block.items.map((item, j) => <li key={j}><Inline text={item} sources={sources} /></li>)}</List>;
  })}</div>
    {sources.length > 0 && <nav className="chat-sources" aria-label="Sources in CareerForge">
      <span>Sources in CareerForge</span>
      <ol>{sources.map((source, i) => <li key={source.href}><Link href={source.href}><b aria-hidden="true">{i + 1}</b>{source.title}</Link></li>)}</ol>
    </nav>}
  </>;
}

/** What happened to each prepared change. Kept with the message, so Undo is still there on the next page. */
export type TaskState = { status: "asked" | "running" | "done" | "dropped" | "undone"; steps: { done?: true; note?: string; failed?: string; undo?: Undo | null }[] };
export const freshTask = (proposals: readonly Proposal[]): TaskState => ({ status: "asked", steps: proposals.map(() => ({})) });

/** The changes in plain words, Confirm, then a tick for each and Undo. Nothing is saved before Confirm. */
export function TaskCard({ proposals, state, onState }: { proposals: Proposal[]; state: TaskState; onState: (state: TaskState) => void }) {
  const [message, setMessage] = useState("");
  const failed = state.steps.some(step => step.failed), undoable = state.steps.some(step => step.undo);
  async function confirm() {
    const steps = state.steps.map(step => step.failed ? {} : step);
    onState({ status: "running", steps });
    for (const [i, proposal] of proposals.entries()) {
      if (steps[i].done) continue;
      const result = await runProposal(proposal);
      steps[i] = result.ok ? { done: true, note: result.note, undo: result.undo } : { failed: result.message };
      onState({ status: "running", steps: [...steps] });
    }
    onState({ status: "done", steps: [...steps] });
  }
  async function undo() {
    setMessage(""); onState({ ...state, status: "running" });
    const steps = [...state.steps], problems: string[] = [];
    for (let i = steps.length - 1; i >= 0; i--) { const back = steps[i].undo; if (!back) continue; const result = await runUndo(back); if (result.ok) steps[i] = { ...steps[i], undo: null }; else problems.push(result.message); }
    if (problems.length) { setMessage(problems[0]); onState({ status: "done", steps }); } else onState({ status: "undone", steps });
  }
  const running = state.status === "running";
  return <section className="task-card" aria-label="Changes to confirm" data-status={state.status}>
    <ul>{proposals.map((proposal, i) => { const step = state.steps[i] ?? {}; return <li key={i} data-done={step.done || undefined} data-failed={step.failed ? true : undefined}>
      <span className="task-mark" aria-hidden="true">{step.failed ? <AppIcon name="close" size={14} /> : step.done && state.status !== "undone" ? <AppIcon name="check" size={14} /> : proposals.length > 1 ? i + 1 : <AppIcon name="spark" size={14} />}</span>
      <span>{proposal.label}{(step.note || step.failed) && <small>{step.failed ?? step.note}</small>}</span></li>; })}</ul>
    {(state.status === "asked" || failed && state.status === "done") && <div className="task-actions"><button type="button" className="button primary" onClick={() => void confirm()}>{failed ? "Try again" : "Confirm"}</button><button type="button" className="text-button" onClick={() => onState({ ...state, status: "dropped" })}>Not now</button></div>}
    <p className="task-status" role="status">{running ? "Working…" : state.status === "done" && !failed ? "Done." : state.status === "undone" ? "Undone. Everything is as before." : state.status === "dropped" ? "Nothing was changed." : ""}{message && ` ${message}`}
      {state.status === "done" && !failed && undoable && <button type="button" className="text-button" onClick={() => void undo()}><AppIcon name="return" size={15} />Undo</button>}</p>
  </section>;
}

/** Jobs an answer found. Save is one press, like the bookmark on the jobs page, and can be undone. */
export function FoundJobs({ jobs, saved, onSaved }: { jobs: JobCard[]; saved: Record<string, "saved" | "busy">; onSaved: (id: string, state: "saved" | "busy" | null) => void }) {
  const [problem, setProblem] = useState("");
  async function press(job: JobCard) {
    const was = saved[job.id]; setProblem("");
    if (was === "busy") return;
    onSaved(job.id, "busy");
    if (was === "saved") { const result = await runUndo({ do: "unsave_job", jobId: job.id }); onSaved(job.id, result.ok ? null : "saved"); if (!result.ok) setProblem(result.message); return; }
    const result = await runProposal({ do: "save_job", jobId: job.id, title: job.title, label: "" });
    onSaved(job.id, result.ok ? "saved" : null); if (!result.ok) setProblem(result.message);
  }
  return <section className="found-jobs" aria-label="Jobs found"><ul>{jobs.map(job => <li key={job.id}>
    <div><strong>{job.title}</strong><small>{job.company} · {job.place}</small>{job.fit && <small className="found-fit">{job.fit}</small>}</div>
    <div className="found-actions"><button type="button" className="text-button" aria-pressed={saved[job.id] === "saved"} disabled={saved[job.id] === "busy"} onClick={() => void press(job)}><AppIcon name={saved[job.id] === "saved" ? "check" : "bookmark"} size={15} />{saved[job.id] === "saved" ? "Saved" : "Save"}<span className="sr-only"> {job.title}</span></button>
      <Link className="text-button" href={`/cv-analysis?job=${encodeURIComponent(job.id)}`}>Compare<span className="sr-only"> with {job.title}</span></Link></div></li>)}</ul>
    {problem && <p className="form-error" role="alert">{problem}</p>}</section>;
}

/** "Do you mean…": the close answers, and always a way to the AI. */
export function Options({ options, disabled, onPick, onAi }: { options: NonNullable<ChatMessage["options"]>; disabled: boolean; onPick: (option: { id: string; text: string }) => void; onAi: () => void }) {
  return <div className="answer-options">{options.map(option => <button key={option.id} type="button" disabled={disabled} onClick={() => onPick(option)}>{option.text}</button>)}
    <button type="button" className="is-other" disabled={disabled} onClick={onAi}><AppIcon name="assistant" size={16} />Something else: ask the AI</button></div>;
}
