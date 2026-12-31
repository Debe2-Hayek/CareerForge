"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { adminRequest } from "./request";
import { Tags } from "./tags";
import styles from "./admin.module.css";

/** Adds a skill, or changes the spellings of one already in the list. */
export function SkillForm({ initial, open = 0 }: { initial?: { name: string; spellings: string[] }; open?: number }) {
  const router = useRouter(), id = `skill-${open}`;
  const [name, setName] = useState(initial?.name ?? ""), [spellings, setSpellings] = useState(initial?.spellings ?? []), [busy, setBusy] = useState(false), [message, setMessage] = useState<{ bad: boolean; text: string } | null>(null);
  const words = [name.trim(), ...spellings].filter(word => word.length > 1);
  async function send(method: "POST" | "PUT", body: object, done: (data: Record<string, unknown>) => string) {
    setBusy(true); setMessage(null);
    const result = await adminRequest(method, "taxonomy/skills", body);
    setBusy(false); setMessage(result.ok ? { bad: false, text: done(result.data) } : { bad: true, text: result.message });
    return result.ok;
  }
  const count = (value: unknown) => `${Number(value).toLocaleString("en")} open ${value === 1 ? "job" : "jobs"}`;
  const look = () => send("POST", { words }, data => { const titles = data.titles as string[]; return `${count(data.jobs)} ${data.jobs === 1 ? "mentions" : "mention"} it${titles.length ? `, for example: ${titles.slice(0, 3).join("; ")}. If these do not fit, the word is too common` : ""}.`; });
  async function save(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (name.trim().length < 2) { setMessage({ bad: true, text: "The skill is missing." }); document.getElementById(id)?.focus(); return; }
    if (await send("PUT", { name: name.trim(), spellings }, data => `Saved. Added to ${count(data.jobs)}. New imports find it by themselves.`)) { if (!initial) { setName(""); setSpellings([]); } router.refresh(); }
  }
  return <form className={`form-grid ${styles.form}`} onSubmit={save} noValidate>
    {!initial && <div className={styles.field}><label htmlFor={id}>Skill</label><input id={id} value={name} maxLength={60} autoComplete="off" onChange={event => { setName(event.target.value); setMessage(null); }} /><p className={styles.hint}>As it should appear on a CV</p></div>}
    <div className={styles.field} data-wide={initial ? true : undefined}><label htmlFor={`${id}-other`}>Other ways to write it{initial ? "" : " (optional)"}</label><Tags id={`${id}-other`} one="spelling" value={spellings} onChange={next => { setSpellings(next); setMessage(null); }} /></div>
    <div className={styles.end}><button type="submit" className="button primary" disabled={busy}>{busy ? "Please wait…" : initial ? "Save" : "Add skill"}</button><button type="button" className="button soft" disabled={busy || !words.length} onClick={look}>Look in the jobs first</button>
      <p className={message?.bad ? styles.wrong : styles.good} role={message?.bad ? "alert" : "status"}>{message?.text}</p></div>
  </form>;
}
