"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useDeferredValue, useMemo, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from "react";
import { jobErrors, jobModesToChoose, jobTypesToChoose, type JobDraft } from "@/lib/admin/jobs";
import { levelLabels, regionLabels } from "@/lib/jobs/display";
import { fieldLabels } from "@/lib/jobs/fields";
import { detectSkills } from "@/lib/jobs/text-signals";
import { sameSkill } from "@/lib/skill-match";
import { AppIcon } from "../app-icons";
import { Choice } from "../ui/select";
import { adminRequest } from "./request";
import styles from "./admin.module.css";

type Name = keyof JobDraft;
function Field({ name, label, hint, error, wide, children }: { name: Name; label: string; hint?: string; error?: string; wide?: boolean; children: ReactNode }) {
  return <div className={styles.field} data-wide={wide || undefined} data-field={name}><label htmlFor={`job-${name}`}>{label}</label>{children}
    {error ? <p className={styles.wrong} id={`job-${name}-help`}>{error}</p> : hint && <p className={styles.hint} id={`job-${name}-help`}>{hint}</p>}</div>;
}

/** Skills as tags. The ones found in the description wait below as suggestions. */
function Skills({ value, found, onChange }: { value: string[]; found: string[]; onChange: (skills: string[]) => void }) {
  const [text, setText] = useState("");
  const add = (raw: string) => {
    const next = [...value];
    for (const skill of raw.split(/[,;\n]/).map(part => part.trim().replace(/\s+/g, " ")).filter(Boolean)) if (!next.some(item => item.toLowerCase() === skill.toLowerCase())) next.push(skill.slice(0, 60));
    onChange(next); setText("");
  };
  const key = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter" && !event.nativeEvent.isComposing) { event.preventDefault(); add(text); }
    else if (event.key === "Backspace" && !text && value.length) { event.preventDefault(); onChange(value.slice(0, -1)); }
  };
  const left = found.filter(skill => !value.some(item => sameSkill(item, skill)));
  return <>
    <div className={styles.tags}>
      {value.map(skill => <span key={skill}>{skill}<button type="button" aria-label={`Remove ${skill}`} onClick={() => onChange(value.filter(item => item !== skill))}><AppIcon name="close" size={13} /></button></span>)}
      <input id="job-skills" value={text} autoComplete="off" placeholder={value.length ? "Add another" : "Type a skill, then Enter"} aria-describedby="job-skills-help" onChange={event => /[,;]/.test(event.target.value) ? add(event.target.value) : setText(event.target.value)} onKeyDown={key} onBlur={() => text.trim() && add(text)} />
    </div>
    {left.length > 0 && <div className={styles.found}><span>Found in the description:</span>{left.slice(0, 12).map(skill => <button key={skill} type="button" onClick={() => add(skill)}><AppIcon name="plus" size={14} />{skill}</button>)}{left.length > 1 && <button type="button" onClick={() => add(left.join(","))}>Add all</button>}</div>}
  </>;
}

/** Adds a job, or edits one of ours. */
export function JobForm({ id, initial, hidden = false, today }: { id: string | null; initial: JobDraft; hidden?: boolean; today: string }) {
  const router = useRouter(), form = useRef<HTMLFormElement>(null);
  const [job, setJob] = useState(initial);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const [message, setMessage] = useState<{ bad: boolean; text: string } | null>(null);
  const errors = tried ? jobErrors(job) : {};
  const text = useDeferredValue(`${job.title}. ${job.description}`), found = useMemo(() => detectSkills(text), [text]);
  const set = <K extends Name>(name: K, value: JobDraft[K]) => { setJob(current => ({ ...current, [name]: value })); setMessage(null); };
  const input = (name: "title" | "company" | "location" | "salary" | "applyUrl" | "expiresAt", more: object = {}) => <input id={`job-${name}`} value={job[name]} onChange={event => set(name, event.target.value)} aria-invalid={errors[name] ? true : undefined} aria-describedby={`job-${name}-help`} autoComplete="off" {...more} />;

  async function save(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setTried(true);
    const wrong = Object.keys(jobErrors(job));
    if (wrong.length) { requestAnimationFrame(() => form.current?.querySelector<HTMLElement>(`[data-field="${wrong[0]}"] :is(input, textarea, button)`)?.focus()); return; }
    setBusy(true); setMessage(null);
    const result = await adminRequest(id ? "PUT" : "POST", id ? `jobs/${id}` : "jobs", job);
    setBusy(false);
    if (!result.ok) { setMessage({ bad: true, text: result.message }); return; }
    if (id) { setMessage({ bad: false, text: "Saved. Students see the new version now." }); router.refresh(); } else router.push("/admin/jobs?added=1");
  }
  async function act(method: "PATCH" | "DELETE", body?: object) {
    setBusy(true); setMessage(null); setAsking(false);
    const result = await adminRequest(method, `jobs/${id}`, body);
    setBusy(false);
    if (!result.ok) setMessage({ bad: true, text: result.message });
    else if (method === "DELETE") router.push("/admin/jobs"); else router.refresh();
  }

  return <form ref={form} className={`form-grid ${styles.form}`} onSubmit={save} noValidate>
    {!id && <fieldset className={styles.kind}><legend>What kind of job is it?</legend>
      {[[false, "A real opening", "Students apply on the employer's page."], [true, "A practice job", "An invented company. Students can send an application to it from CareerForge."]].map(([practice, name, about]) =>
        <label key={String(practice)} data-on={job.practice === practice || undefined}><input type="radio" name="practice" checked={job.practice === practice} onChange={() => set("practice", practice as boolean)} /><b>{name}</b><span>{about}</span></label>)}</fieldset>}
    <Field name="title" label="Job title" error={errors.title}>{input("title", { maxLength: 160 })}</Field>
    <Field name="company" label="Company" error={errors.company} hint={job.practice ? "An invented name, never a real company." : undefined}>{input("company", { maxLength: 160 })}</Field>
    <Field name="location" label="Place" error={errors.location} hint="For example: Beirut, Lebanon">{input("location", { maxLength: 160 })}</Field>
    <Field name="region" label="Region" error={errors.region}><Choice id="job-region" value={job.region} onValueChange={value => set("region", value)} options={Object.entries(regionLabels)} /></Field>
    <Field name="mode" label="Work mode"><Choice id="job-mode" value={job.mode} onValueChange={value => set("mode", value as JobDraft["mode"])} options={jobModesToChoose.map(value => [value, value] as const)} /></Field>
    <Field name="type" label="Type"><Choice id="job-type" value={job.type} onValueChange={value => set("type", value as JobDraft["type"])} options={jobTypesToChoose.map(value => [value, value] as const)} /></Field>
    <Field name="level" label="Level" error={errors.level}><Choice id="job-level" value={job.level} onValueChange={value => set("level", value)} placeholder="Choose a level" options={Object.entries(levelLabels)} /></Field>
    <Field name="field" label="Field" error={errors.field}><Choice id="job-field" value={job.field} onValueChange={value => set("field", value)} placeholder="Choose a field" options={Object.entries(fieldLabels)} /></Field>
    <Field name="description" label="Description" wide error={errors.description} hint={`${job.description.trim().length.toLocaleString("en")} of 4,000 characters`}><textarea id="job-description" rows={8} maxLength={4000} value={job.description} onChange={event => set("description", event.target.value)} aria-invalid={errors.description ? true : undefined} aria-describedby="job-description-help" /></Field>
    <Field name="skills" label="Skills it asks for" wide error={errors.skills} hint="Students are matched by these skills."><Skills value={job.skills} found={found} onChange={skills => set("skills", skills)} /></Field>
    <Field name="salary" label="Salary (optional)" error={errors.salary} hint="As the employer wrote it">{input("salary", { maxLength: 120 })}</Field>
    {!job.practice && <><Field name="expiresAt" label="Last day to apply" error={errors.expiresAt} hint="The job closes by itself after this day.">{input("expiresAt", { type: "date", min: today })}</Field>
      <Field name="applyUrl" label="Link to the employer's page" wide error={errors.applyUrl} hint="Check that the page is open to everyone and still accepts applications.">{input("applyUrl", { type: "url", inputMode: "url", placeholder: "https://" })}</Field></>}
    <div className={styles.end}>
      <button type="submit" className="button primary" disabled={busy}>{busy ? "Saving…" : id ? "Save changes" : "Add job"}</button><Link href="/admin/jobs" className="button soft">Back to jobs</Link>
      {id && !asking && <span className={styles.apart}><button type="button" className="text-button" disabled={busy} onClick={() => act("PATCH", { hidden: !hidden })}>{hidden ? "Show to students" : "Hide from students"}</button><button type="button" className={`text-button ${styles.danger}`} disabled={busy} onClick={() => setAsking(true)}>Delete</button></span>}
      {asking && <div className={styles.ask} role="alertdialog" aria-label="Delete this job?"><p>Delete this job for good?</p><button type="button" className={`button soft ${styles.danger}`} onClick={() => act("DELETE")}>Delete</button><button type="button" className="button soft" autoFocus onClick={() => setAsking(false)}>Keep it</button></div>}
      <p className={message?.bad ? styles.wrong : styles.good} role={message?.bad ? "alert" : "status"}>{message?.text}</p>
    </div>
  </form>;
}
