"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { DELETE_WORD } from "@/lib/account/delete-word";
import { AppIcon, type IconName } from "./app-icons";
import styles from "./delete-account.module.css";
import { PasswordField } from "./password-field";

const removed: { icon: IconName; title: string; text: string }[] = [
  { icon: "account", title: "Your profile and sign-in", text: "Name, email, skills, work, education and languages." },
  { icon: "shield", title: "Your proof and badges", text: "Every file you uploaded, reviews, skill checks and interviews." },
  { icon: "share", title: "Your shared links", text: "Your portfolio, checked facts page and workshop certificates stop opening." },
  { icon: "applications", title: "Everything you saved", text: "Jobs, applications, letters, roadmaps, course plans and chats." }
];

/** Forget everything this browser kept for the account. The theme is not personal, so it stays. */
function clearDevice() {
  try {
    const theme = localStorage.getItem("careerforge-theme");
    localStorage.clear(); sessionStorage.clear();
    if (theme) localStorage.setItem("careerforge-theme", theme);
  } catch { /* storage can be blocked; then nothing was kept */ }
}

export function DeleteAccount({ email }: { email: string }) {
  const [password, setPassword] = useState("");
  const [word, setWord] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const ready = password.length > 0 && word.trim().toUpperCase() === DELETE_WORD;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!ready || pending) return;
    setPending(true); setError("");
    try {
      const response = await fetch("/api/v1/account/delete", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ password, confirm: DELETE_WORD }) });
      if (response.ok) {
        clearDevice();
        // A full page load, so nothing from this account stays in memory.
        window.location.replace("/goodbye");
        return;
      }
      const body = await response.json().catch(() => null) as { error?: { message?: string } } | null;
      setError(body?.error?.message ?? "Deleting is temporarily unavailable. Please try again.");
    } catch { setError("We lost the connection, so we cannot tell if it finished. Reload this page: if you can still sign in, try again."); }
    setPassword(""); setPending(false);
  }

  return <div className={styles.page}>
    <header className={styles.head}>
      <h1>Delete your account</h1>
      <p>This removes everything CareerForge keeps about you, right away. It cannot be undone.</p>
    </header>

    <ul className={styles.removed} aria-label="What is deleted">{removed.map(item => <li key={item.title}>
      <span><AppIcon name={item.icon} size={22} /></span><div><h2>{item.title}</h2><p>{item.text}</p></div>
    </li>)}</ul>

    <p className={styles.before}>Want to keep a copy of your CV? <Link href="/cv/saved">Open it</Link> and save it first. Applications you sent on other websites stay with those employers.</p>

    <form className={styles.form} onSubmit={submit} aria-labelledby="delete-confirm-title">
      <h2 id="delete-confirm-title">Confirm it is you</h2>
      <p>Signed in as <strong>{email}</strong></p>
      <div className={`form-grid ${styles.fields}`}>
      <PasswordField name="password" label="Your password" autoComplete="current-password" value={password} onValue={setPassword} disabled={pending} />
      <label className="full-field">Type {DELETE_WORD} to confirm
        <input value={word} onChange={event => setWord(event.target.value)} autoComplete="off" autoCapitalize="characters" spellCheck={false} maxLength={12} disabled={pending} required />
      </label>
      </div>
      {error && <p className={styles.error} role="alert">{error}</p>}
      <div className={styles.actions}>
        <Link className="button ghost" href="/account">Keep my account</Link>
        <button className={`button ${styles.danger}`} type="submit" disabled={!ready || pending}><AppIcon name="trash" />{pending ? "Deleting…" : "Delete my account"}</button>
      </div>
      <p className={styles.help}>Forgot your password? <Link href="/forgot-password">Reset it</Link> first.</p>
    </form>
  </div>;
}
