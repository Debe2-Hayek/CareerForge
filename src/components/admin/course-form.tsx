"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { courseInputSchema } from "@/lib/taxonomy/input";
import { adminRequest } from "./request";
import styles from "./admin.module.css";

const blank = { title: "", author: "", topic: "", url: "" };
/** Adds a free course to the list students see. */
export function CourseForm({ topics }: { topics: string[] }) {
  const router = useRouter(), [course, setCourse] = useState(blank), [busy, setBusy] = useState(false), [message, setMessage] = useState<{ bad: boolean; text: string } | null>(null);
  async function save(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const body = { own: true as const, hidden: false, ...course }, checked = courseInputSchema.safeParse(body);
    if (!checked.success) { setMessage({ bad: true, text: checked.error.issues[0].message }); document.getElementById(`course-${String(checked.error.issues[0].path[0])}`)?.focus(); return; }
    setBusy(true); setMessage(null);
    const result = await adminRequest("PUT", "taxonomy/courses", body);
    setBusy(false);
    if (result.ok) { setCourse(blank); setMessage({ bad: false, text: "Added. Students find it under Free courses." }); router.refresh(); } else setMessage({ bad: true, text: result.message });
  }
  const field = (name: keyof typeof blank, label: string, more: object = {}, hint = "") => <div className={styles.field}><label htmlFor={`course-${name}`}>{label}</label><input id={`course-${name}`} value={course[name]} autoComplete="off" onChange={event => { setCourse({ ...course, [name]: event.target.value }); setMessage(null); }} {...more} />{hint && <p className={styles.hint}>{hint}</p>}</div>;
  return <form className={`form-grid ${styles.form}`} onSubmit={save} noValidate>
    {field("title", "Course", { maxLength: 160 })}{field("author", "Teacher or school (optional)", { maxLength: 120 })}
    {field("topic", "Subject", { maxLength: 60, list: "course-topics" }, "Choose one from the list, or write a new one such as Salesforce")}<datalist id="course-topics">{topics.map(topic => <option key={topic} value={topic} />)}</datalist>
    {field("url", "Link", { type: "url", inputMode: "url", placeholder: "https://", maxLength: 1000 }, "Open it first: it must be free and work without a paid account")}
    <div className={styles.end}><button type="submit" className="button primary" disabled={busy}>{busy ? "Saving…" : "Add course"}</button><p className={message?.bad ? styles.wrong : styles.good} role={message?.bad ? "alert" : "status"}>{message?.text}</p></div>
  </form>;
}
