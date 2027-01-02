"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ClipboardEvent, type DragEvent, type FormEvent, type ReactNode } from "react";
import { toast } from "sonner";
import { levelLabels } from "@/lib/jobs/display";
import { emptyOwnJob, noteTexts, onlyLink, OWN_TEXT_MAX, OWN_TEXT_MIN, ownJobSchema, ownModes, ownTypes, type OwnField, type OwnJob, type ReadJob } from "@/lib/jobs/own";
import { detectSkills } from "@/lib/jobs/text-signals";
import { sameSkill } from "@/lib/skill-match";
import { Tags } from "./admin/tags";
import { AppIcon } from "./app-icons";
import { Choice } from "./ui/select";
import styles from "./add-job.module.css";

const MAX_BYTES = 4 * 1024 * 1024;
const order: OwnField[] = ["title", "company", "location", "apply", "mode", "type", "level", "lastDay", "salary", "skills", "description"];

/** Photos from a phone are large and may be HEIC or WebP. They are made smaller here, as JPEG, before they are sent. */
async function ready(file: File): Promise<Blob> {
  if (file.type === "application/pdf" || /\.pdf$/i.test(file.name)) return file;
  const picture = await createImageBitmap(file), scale = Math.min(1, 2400 / Math.max(picture.width, picture.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(picture.width * scale); canvas.height = Math.round(picture.height * scale);
  const pen = canvas.getContext("2d")!;
  // JPEG has no transparency; without this a transparent screenshot turns black.
  pen.fillStyle = "#fff"; pen.fillRect(0, 0, canvas.width, canvas.height); pen.drawImage(picture, 0, 0, canvas.width, canvas.height);
  picture.close();
  return new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error("empty")), "image/jpeg", .9));
}

type Problem = { text: string; /** Which answer the person gives to it. */ link?: boolean };
async function send(path: string, method: "POST" | "PUT", body: FormData | object) {
  const response = await fetch(path, { method, signal: AbortSignal.timeout(70000), ...(body instanceof FormData ? { body } : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }) });
  const answer = await response.json().catch(() => null) as { id?: string; error?: { code: string; message: string; fields?: Partial<Record<OwnField, string>> } } & Partial<ReadJob> | null;
  return { ok: response.ok && !!answer, answer, error: answer?.error ?? { code: "", message: response.status === 401 ? "Your session expired. Sign in again." : "Something went wrong. Please try again." } };
}

/** Paste a job from anywhere, check what was found, keep it. `saved` is given when one of these jobs is edited. */
export function AddJob({ saved }: { saved?: { id: string; job: OwnJob } }) {
  const router = useRouter();
  const [text, setText] = useState("");
  const [reading, setReading] = useState<"" | "text" | "link" | "picture">("");
  const [problem, setProblem] = useState<Problem | null>(null);
  const [read, setRead] = useState<ReadJob | null>(saved ? { job: saved.job, missing: [], notes: [], same: null, ai: true } : null);
  const [over, setOver] = useState(false);
  const box = useRef<HTMLTextAreaElement>(null), file = useRef<HTMLInputElement>(null);
  const link = onlyLink(text), enough = !!link || text.trim().length >= OWN_TEXT_MIN;

  async function ask(kind: "text" | "link" | "picture", body: FormData | object) {
    setReading(kind); setProblem(null);
    try {
      const { ok, answer, error } = await send("/api/v1/jobs/read", "POST", body);
      if (ok) { setRead(answer as ReadJob); window.scrollTo({ top: 0 }); return; }
      setProblem({ text: error.message, link: error.code === "LINK_UNREADABLE" });
      if (error.code === "LINK_UNREADABLE") {
        // The link stays as the first line, so it is still known where to apply.
        setText(current => `${current.trim()}\n\n`);
        requestAnimationFrame(() => { const field = box.current; if (field) { field.focus(); field.setSelectionRange(field.value.length, field.value.length); } });
      }
    } catch { setProblem({ text: "The connection was interrupted. Please try again." }); }
    finally { setReading(""); }
  }
  async function picture(chosen: File | null | undefined) {
    if (!chosen || reading) return;
    setReading("picture"); setProblem(null);
    try {
      const blob = await ready(chosen);
      if (blob.size > MAX_BYTES) { setReading(""); setProblem({ text: "This file is too large. Choose one smaller than 4 MB." }); return; }
      const form = new FormData();
      form.set("file", blob, blob.type === "application/pdf" ? "job.pdf" : "job.jpg");
      await ask("picture", form);
    } catch { setReading(""); setProblem({ text: "This file could not be opened. Choose a picture or a PDF." }); }
  }
  const paste = (event: ClipboardEvent) => { const found = [...event.clipboardData.files].find(item => item.type.startsWith("image/")); if (found) { event.preventDefault(); void picture(found); } };
  const drop = (event: DragEvent) => { event.preventDefault(); setOver(false); void picture(event.dataTransfer.files[0]); };

  if (read) return <Check read={read} id={saved?.id ?? null} onBack={saved ? undefined : () => { setRead(null); if (!text) setText(read.job.description); }} onSaved={id => { router.push(`/applications/${id}`); router.refresh(); }} />;

  return <div className={styles.page}>
    <Link href="/applications" className={styles.back}><AppIcon name="back" />My jobs</Link>
    <header><h1>Add a job</h1><p>Found a job on LinkedIn, in a WhatsApp group or from a friend? Put it here. CareerForge reads it, and then helps you apply.</p></header>
    <form className={styles.box} data-over={over || undefined} aria-busy={!!reading} onSubmit={event => { event.preventDefault(); if (enough && !reading) void ask(link ? "link" : "text", { text }); }}
      onDragOver={event => { event.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={drop} onPaste={paste}>
      <label htmlFor="job-text">Paste the job here</label>
      <textarea ref={box} id="job-text" rows={9} value={text} readOnly={!!reading} aria-describedby="job-text-help" placeholder={"The whole text of the job, or its link"} onChange={event => { setText(event.target.value); if (!problem?.link) setProblem(null); }} />
      <div className={styles.row}>
        <button type="submit" className="button primary" disabled={!enough || !!reading}>{reading && reading !== "picture" ? "Reading…" : "Read the job"}</button>
        <button type="button" className="button soft" disabled={!!reading} onClick={() => file.current?.click()}><AppIcon name="image" />{reading === "picture" ? "Reading…" : "Use a screenshot"}</button>
        <input ref={file} type="file" hidden accept="image/*,application/pdf,.pdf" aria-label="A screenshot or PDF of the job" onChange={event => { const chosen = event.target.files?.[0]; event.target.value = ""; void picture(chosen); }} />
        <button type="button" className={styles.plain} disabled={!!reading} onClick={() => setRead({ job: { ...emptyOwnJob, description: link ? "" : text.trim().slice(0, OWN_TEXT_MAX), apply: link ?? "" }, missing: [], notes: [], same: null, ai: true })}>I’ll type it myself</button>
      </div>
      <p className={styles.help} id="job-text-help">{reading ? <span role="status">{reading === "picture" ? "Reading the picture. This can take up to half a minute." : reading === "link" ? "Opening the page and reading the job…" : "Finding the title, the company and the skills…"}</span> : "You check everything before it is saved. Only you will see this job."}</p>
      {problem && <p className={styles.problem} role="alert"><AppIcon name="alert" />{problem.text}</p>}
    </form>
    <details className={styles.more}><summary>How to copy a job</summary><ul>
      <li><strong>LinkedIn, Bayt or DeveLeb:</strong> open the job, select all its text, copy it and paste it here. You can add the link on the first line.</li>
      <li><strong>WhatsApp, Instagram or a poster:</strong> take a screenshot and press “Use a screenshot”. English, French and Arabic can be read.</li>
      <li><strong>A company’s own job page:</strong> for Greenhouse, Lever, Ashby and Workable pages, the link alone is enough.</li>
    </ul><p>The text goes to our AI service, OpenRouter, which finds the details. Pictures are read by CareerForge itself and are not kept.</p></details>
  </div>;
}

/** What the folded part holds, in a few words. */
function summary(job: OwnJob) {
  const day = job.lastDay && new Date(`${job.lastDay}T12:00:00Z`);
  return [job.mode, job.type, job.level && levelLabels[job.level], job.salary, day && !Number.isNaN(day.getTime()) && `until ${day.toLocaleDateString("en-GB", { day: "numeric", month: "short" })}`].filter(value => value && value !== "Not specified").join(" · ");
}

/** The form, already filled in. What the text did not say is marked, so nobody has to compare every line. */
function Check({ read, id, onBack, onSaved }: { read: ReadJob; id: string | null; onBack?: () => void; onSaved: (id: string) => void }) {
  const [job, setJob] = useState(read.job);
  const [errors, setErrors] = useState<Partial<Record<OwnField, string>>>({});
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState("");
  const form = useRef<HTMLFormElement>(null), top = useRef<HTMLHeadingElement>(null);
  const filled = read.job.title !== "" || read.job.company !== "";
  useEffect(() => { if (!id) top.current?.focus({ preventScroll: true }); }, [id]);
  const set = <K extends OwnField>(name: K, value: OwnJob[K]) => { setJob(current => ({ ...current, [name]: value })); setErrors(current => ({ ...current, [name]: undefined })); setFailed(""); };
  const ask = (name: OwnField) => read.missing.includes(name) && !job[name]?.length;

  function point(wrong: Partial<Record<OwnField, string>>) {
    setErrors(wrong);
    const first = order.find(name => wrong[name]);
    requestAnimationFrame(() => { const field = form.current?.querySelector<HTMLElement>(`[data-field="${first}"] :is(input, textarea, button)`); field?.closest("details")?.setAttribute("open", ""); field?.focus(); });
  }
  async function save(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const checked = ownJobSchema.safeParse({ ...job, description: job.description.trim() || [job.title, job.skills.length ? `Skills: ${job.skills.join(", ")}` : ""].filter(Boolean).join("\n") });
    if (!checked.success) { point(Object.fromEntries(checked.error.issues.map(issue => [issue.path[0], issue.message]).reverse())); return; }
    setBusy(true); setFailed("");
    try {
      const { ok, answer, error } = await send(id ? `/api/v1/jobs/own/${id}` : "/api/v1/jobs/own", id ? "PUT" : "POST", { job: checked.data });
      if (ok && answer?.id) { toast(id ? "Saved." : "Added to My jobs."); onSaved(answer.id); return; }
      if (error.code === "INVALID_INPUT" && "fields" in error && error.fields) point(error.fields); else setFailed(error.message);
    } catch { setFailed("The connection was interrupted. Look at My jobs before you try again: the job may have arrived."); }
    setBusy(false);
  }
  const field = (name: OwnField, label: string, children: ReactNode, hint?: string, wide?: boolean) => <div className={styles.field} data-field={name} data-wide={wide || undefined} data-ask={ask(name) || undefined}>
    <label htmlFor={`own-${name}`}>{label}</label>{children}
    {errors[name] ? <p className={styles.wrong} id={`own-${name}-help`}>{errors[name]}</p> : ask(name) ? <p className={styles.asked} id={`own-${name}-help`}>Not in the text. Add it if you know it.</p> : hint && <p id={`own-${name}-help`}>{hint}</p>}</div>;
  const input = (name: "title" | "company" | "location" | "apply" | "salary" | "lastDay", more: object = {}) => <input id={`own-${name}`} value={job[name]} autoComplete="off" aria-invalid={errors[name] ? true : undefined} aria-describedby={`own-${name}-help`} onChange={event => set(name, event.target.value)} {...more} />;

  return <div className={styles.page}>
    {onBack ? <button type="button" className={styles.back} onClick={onBack}><AppIcon name="back" />{filled ? "Change the text" : "Back"}</button> : <Link href={`/applications/${id}`} className={styles.back}><AppIcon name="back" />Back to the job</Link>}
    <header><h1 ref={top} tabIndex={-1}>{id ? "Edit the job" : filled ? "Is this right?" : "Write the job"}</h1><p>{id ? "Change what is wrong or missing." : filled ? "This is what we found in the text. Correct what is wrong, then save." : "The title and the company are enough to start. The more you add, the better your CV and letter will fit."}</p></header>
    {read.same && <div className={styles.note} role="status"><AppIcon name="bookmark" /><p><strong>{read.same.saved ? "You already have this job" : "CareerForge lists this job already"}</strong>{read.same.title}, {read.same.company}</p><Link className="button soft" href={`/applications/${read.same.id}`}>Open it</Link></div>}
    {!read.ai && <div className={styles.note} role="status"><AppIcon name="alert" /><p><strong>Please look closely</strong>The AI is not available right now, so simple rules read the text. Fill in what is missing.</p></div>}
    {read.notes.map(note => <div className={styles.note} key={note} data-warn={note === "asks_money" || undefined} role="status"><AppIcon name="alert" /><p><strong>{noteTexts[note].title}</strong>{noteTexts[note].text}</p></div>)}
    <form ref={form} className={`form-grid ${styles.form}`} onSubmit={event => void save(event)} noValidate>
      {field("title", "Job title", input("title", { maxLength: 160 }))}
      {field("company", "Company", input("company", { maxLength: 160 }))}
      {field("location", "Place", input("location", { maxLength: 160 }), "For example: Beirut, Lebanon")}
      {field("apply", "Where to apply", input("apply", { maxLength: 2000, inputMode: "url", autoCapitalize: "none" }), "A link or an email address")}
      {field("skills", "Skills it asks for", <Tags id="own-skills" help="own-skills-help" one="skill" value={job.skills} same={sameSkill} found={id || !filled ? detectSkills(job.title, job.description) : []} onChange={skills => set("skills", skills.slice(0, 25))} />, "Your match, your CV and your letter use these.", true)}
      <details className={styles.extra} open={id !== null || !filled || undefined}><summary>More details <span>{summary(job) || "Work mode, type, level, last day, salary"}</span></summary>
        <div>
          {field("mode", "Work mode", <Choice id="own-mode" value={job.mode} onValueChange={value => set("mode", value as OwnJob["mode"])} options={ownModes.map(value => [value, value] as const)} />)}
          {field("type", "Type", <Choice id="own-type" value={job.type} onValueChange={value => set("type", value as OwnJob["type"])} options={ownTypes.map(value => [value, value] as const)} />)}
          {field("level", "Level", <Choice id="own-level" value={job.level} onValueChange={value => set("level", value as OwnJob["level"])} options={[["", "Not specified"], ...Object.entries(levelLabels)] as [string, string][]} />)}
          {field("lastDay", "Last day to apply", input("lastDay", { type: "date" }), "My jobs tells you when it is near.")}
          {field("salary", "Salary", input("salary", { maxLength: 120 }), "As the employer wrote it")}
          {field("description", "Text of the job", <textarea id="own-description" rows={10} maxLength={OWN_TEXT_MAX} value={job.description} aria-invalid={errors.description ? true : undefined} aria-describedby="own-description-help" onChange={event => set("description", event.target.value)} />, "Keep the tasks and requirements. Your letter answers them.", true)}
        </div></details>
      <div className={styles.end}><button type="submit" className="button primary" disabled={busy}>{busy ? "Saving…" : id ? "Save changes" : "Save to My jobs"}</button>{failed && <p className={styles.wrong} role="alert">{failed}</p>}</div>
    </form>
  </div>;
}
