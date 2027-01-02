"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ChangeEvent, type DragEvent, type ReactNode } from "react";
import { autofillResponseSchema, type ProfileAutofill } from "@/lib/ai/profile-autofill";
import type { AccountProfile } from "@/lib/account/schemas";
import { AppIcon, InlineIcon, Tick, type IconName } from "./app-icons";
import { ProfileAutofillReview } from "./profile-autofill-review";
import styles from "./profile-cv-start.module.css";

type Way = "cv" | "notes";
type Reply = { result: ProfileAutofill; cached: boolean; remaining: number | null };
const MAX_BYTES = 4 * 1024 * 1024;
const ENOUGH = 40;
const PROGRESS = { cv: ["Reading your CV…", "Finding your education and experience…", "Checking every fact against your CV…"], notes: ["Reading what you wrote…", "Organising your details…", "Checking every fact against your text…"] };
const WAYS: { way: Way; icon: IconName; title: string; text: string }[] = [
  { way: "cv", icon: "cv", title: "I have a CV", text: "Upload it. The AI finds your details." },
  { way: "notes", icon: "pen", title: "I have no CV yet", text: "Write a few sentences about yourself." }
];

function fileProblem(file: File) {
  // The server checks the real file type and size again; this only gives quick feedback.
  if (!/\.(pdf|docx)$/i.test(file.name)) return "Choose a PDF or Word (.docx) CV.";
  if (!file.size) return "This file is empty. Choose a CV with content.";
  if (file.size > MAX_BYTES) return "This file is too large. Choose a CV smaller than 4 MB.";
  return "";
}
const sizeOf = (bytes: number) => bytes < 100 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;

/** Three ways to fill in the profile, one at a time. The button always answers: it starts, or says what is missing. */
export function ProfileCVStart({ disabled = false, profile, dirty = false, after, onSaved }: { /** Where to go once the details are saved. */ after?: ReactNode; disabled?: boolean; profile: AccountProfile; dirty?: boolean; onSaved: (profile: AccountProfile) => void }) {
  const input = useRef<HTMLInputElement>(null), text = useRef<HTMLTextAreaElement>(null), agree = useRef<HTMLInputElement>(null);
  const [way, setWay] = useState<Way>("cv");
  const [file, setFile] = useState<File | null>(null);
  const [dragging, setDragging] = useState(false);
  const [notes, setNotes] = useState("");
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState<Way | null>(null);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState("");
  const [reply, setReply] = useState<Reply | null>(null);

  useEffect(() => {
    if (!busy) return;
    const id = window.setInterval(() => setProgress(step => Math.min(step + 1, PROGRESS[busy].length - 1)), 2600);
    return () => window.clearInterval(id);
  }, [busy]);

  function choose(next: File | undefined) {
    if (!next) return;
    const problem = fileProblem(next);
    setError(problem);
    setFile(problem ? null : next);
  }
  function selectFile(event: ChangeEvent<HTMLInputElement>) {
    choose(event.currentTarget.files?.[0]);
    event.currentTarget.value = "";
  }
  function drop(event: DragEvent<HTMLElement>) {
    event.preventDefault();
    setDragging(false);
    if (!locked) choose(event.dataTransfer.files?.[0]);
  }
  function removeFile() {
    setFile(null);
    setError("");
    input.current?.focus();
  }

  const written = notes.trim().length, given = way === "cv" ? !!file : written >= ENOUGH;
  const locked = disabled || !!busy;

  async function ask() {
    if (busy) return;
    if (!given) { setError(way === "cv" ? "Choose your CV first." : "Write one or two sentences about yourself first."); (way === "cv" ? input : text).current?.focus(); return; }
    if (!consent) { setError("Tick the box first. The AI reads nothing without your yes."); agree.current?.focus(); return; }
    const form = new FormData();
    form.set("source", way);
    form.set("consent", "yes");
    if (way === "cv") form.set("file", file!);
    else form.set("text", notes);
    setBusy(way); setProgress(0); setError(""); setReply(null);
    try {
      const response = await fetch("/api/v1/profile/autofill", { method: "POST", body: form, signal: AbortSignal.timeout(90000) });
      const body = await response.json().catch(() => null);
      if (!response.ok) { setError(body?.error?.message ?? "The AI could not read this. Please try again."); return; }
      const parsed = autofillResponseSchema.safeParse(body);
      if (!parsed.success) { setError("The AI answer could not be checked. Please try again."); return; }
      setReply(parsed.data);
    } catch { setError("The request did not finish. Check your connection and try again."); }
    finally { setBusy(null); }
  }

  const number = (value: number, done: boolean) => <span className={styles.number} data-done={done || undefined} aria-hidden="true">{done ? <Tick /> : value}</span>;
  return <section className="profile-cv-start" aria-labelledby="profile-start-title">
    <div className="profile-start-heading">
      <h2 id="profile-start-title">Fill in your profile</h2>
      <p>Choose what is easiest for you. You check every detail before it is saved.</p>
    </div>

    <fieldset className={styles.ways} disabled={locked} data-guide="profile">
      <legend className="sr-only">How do you want to fill in your profile?</legend>
      {WAYS.map(item => <label key={item.way} className={styles.way}>
        <input type="radio" name="profile-way" value={item.way} checked={way === item.way} onChange={() => { setWay(item.way); setError(""); }} />
        <span className={styles.icon} aria-hidden="true"><AppIcon name={item.icon} /></span>
        <span><strong>{item.title}</strong><small>{item.text}</small></span>
      </label>)}
      <Link href="#account-name" className={styles.way}>
        <span className={styles.icon} aria-hidden="true"><InlineIcon name="down" /></span>
        <span><strong>I&apos;ll type it myself</strong><small>Go down to the form. No AI.</small></span>
      </Link>
    </fieldset>

    <ol className={styles.steps}>
      <li className={styles.give}>
        {way === "cv" ? <>
          <h3 id="profile-give">{number(1, given)}Choose your CV</h3>
          <div className={`profile-cv-drop${dragging ? " dragging" : ""}${file ? " has-file" : ""}`} onDragOver={event => { event.preventDefault(); if (!locked) setDragging(true); }} onDragLeave={() => setDragging(false)} onDrop={drop}>
            {file ? <div className="profile-cv-file" role="status">
              <span className="profile-cv-file-icon" aria-hidden="true"><AppIcon name="cv" /></span>
              <p><strong>{file.name}</strong><span>{sizeOf(file.size)} · ready</span></p>
              <button type="button" className="text-button" onClick={removeFile} disabled={locked} aria-label={`Remove ${file.name}`}>Remove</button>
            </div> : <label htmlFor="profile-cv-file" className={styles.pick}>
              <span className={`button soft ${styles.pickButton}`}><InlineIcon name="up" />Choose a file</span>
              <span className={styles.orDrop}>or drop it here</span>
              <small id="profile-cv-format">PDF or Word (.docx), up to 4 MB and 8 pages</small>
            </label>}
            <input ref={input} id="profile-cv-file" className="profile-cv-input" type="file" accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document" onChange={selectFile} disabled={locked} aria-describedby={file ? undefined : "profile-cv-format"} />
          </div>
        </> : <>
          <h3 id="profile-give">{number(1, given)}<label htmlFor="profile-notes">Write about yourself</label></h3>
          <p className={styles.hint} id="profile-notes-help">Where do you study? Where have you worked? What can you do? What did you build? Write it the way you would tell a friend.</p>
          <div className="profile-ai-notes">
            <textarea ref={text} id="profile-notes" rows={5} maxLength={6000} value={notes} onChange={event => { setNotes(event.target.value); setError(""); }} disabled={locked} placeholder="I study computer science at… I did an internship at… I know Python and… I built…" aria-describedby="profile-notes-help profile-ai-notes-count" />
            <small id="profile-ai-notes-count" className={given ? "ready" : undefined}>{!written ? "One or two sentences are enough to start." : given ? "That is enough. More detail gives better suggestions." : "A little more, please."}</small>
          </div>
        </>}
      </li>

      <li className={styles.agree}>
        <h3>{number(2, consent)}Say yes to the AI</h3>
        <label className={styles.consent}>
          <input ref={agree} type="checkbox" checked={consent} onChange={event => { setConsent(event.target.checked); setError(""); }} disabled={locked} />
          <span><strong>I agree to send {way === "cv" ? "my CV text" : "my text"} to OpenRouter</strong>, an AI service in the US, so it can suggest my details.</span>
        </label>
        <details className={styles.more}><summary>What happens to it?</summary><p>OpenRouter passes it to a DeepSeek AI model. CareerForge asks it to use only hosts that don&apos;t store your data. Your file is not stored. The answer stays private in CareerForge for 30 days, so the same text never uses AI twice.</p></details>
      </li>

      <li className={styles.finish}>
        <h3>{number(3, false)}Check and save</h3>
        <p className={styles.hint}>You see every suggestion and tick what is true. Only that is saved.</p>
        <button type="button" className="button primary" onClick={() => void ask()} disabled={locked} aria-describedby="profile-start-next">{busy ? <><span className="profile-ai-spinner" aria-hidden="true" />Reading…</> : <><AppIcon name="spark" />{way === "cv" ? "Read my CV with AI" : "Suggest my details"}</>}</button>
        <div aria-live="polite" id="profile-start-next" className={styles.next}>
          {busy ? <p>{PROGRESS[busy][progress]}</p> : error ? <p className="form-error profile-ai-error" role="alert">{error}</p>
            : <p>{!given ? way === "cv" ? "Next: choose your CV." : "Next: write about yourself." : !consent ? "Next: tick the box." : "Ready. It takes about half a minute."}</p>}
        </div>
      </li>
    </ol>

    {way === "notes" && <p className={styles.instead}>Want a CV too? You write this only once: after you save, one press makes your CV from it.</p>}
    {reply && <ProfileAutofillReview key={JSON.stringify(reply.result)} result={reply.result} cached={reply.cached} remaining={reply.remaining} profile={profile} dirty={dirty} after={after} onSaved={onSaved} onDiscard={() => setReply(null)} />}
  </section>;
}
