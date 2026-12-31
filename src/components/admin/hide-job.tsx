"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { adminRequest } from "./request";
import styles from "./admin.module.css";

/** Hides one job from students, or shows it again. */
export function HideJob({ id, title, hidden }: { id: string; title: string; hidden: boolean }) {
  const router = useRouter(), [busy, setBusy] = useState(false), [refreshing, refresh] = useTransition(), [error, setError] = useState("");
  async function press() {
    setBusy(true); setError("");
    const result = await adminRequest("PATCH", `jobs/${id}`, { hidden: !hidden });
    setBusy(false);
    if (result.ok) refresh(() => router.refresh()); else setError(result.message);
  }
  return <><button type="button" className="button soft" disabled={busy || refreshing} onClick={press} aria-label={`${hidden ? "Show" : "Hide"} ${title}`}>{busy || refreshing ? "Saving…" : hidden ? "Show" : "Hide"}</button>{error && <p className={styles.wrong} role="alert">{error}</p>}</>;
}
