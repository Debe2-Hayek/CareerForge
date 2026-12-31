"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { adminRequest } from "./request";
import styles from "./admin.module.css";

/** One change to a list, sent at once. With `ask` it asks first. */
export function ListButton({ label, name, method, kind, body, ask, danger = false }: { label: string; /** What it is done to, for screen readers. */ name: string; method: "PUT" | "DELETE"; kind: "careers" | "skills" | "courses"; body: object; ask?: string; danger?: boolean }) {
  const router = useRouter(), [busy, setBusy] = useState(false), [asking, setAsking] = useState(false), [refreshing, refresh] = useTransition(), [error, setError] = useState("");
  async function run() {
    setBusy(true); setError(""); setAsking(false);
    const result = await adminRequest(method, `taxonomy/${kind}`, body);
    setBusy(false);
    if (result.ok) refresh(() => router.refresh()); else setError(result.message);
  }
  if (asking) return <span className={styles.confirm} role="alertdialog" aria-label={ask}><span>{ask}</span><button type="button" className={`button soft ${styles.danger}`} onClick={run}>{label}</button><button type="button" className="button soft" autoFocus onClick={() => setAsking(false)}>Keep</button></span>;
  return <><button type="button" className={`button soft${danger ? ` ${styles.danger}` : ""}`} disabled={busy || refreshing} aria-label={`${label} ${name}`} onClick={() => ask ? setAsking(true) : void run()}>{busy || refreshing ? "Saving…" : label}</button>{error && <p className={styles.wrong} role="alert">{error}</p>}</>;
}
