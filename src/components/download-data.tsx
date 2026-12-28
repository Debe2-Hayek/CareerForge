"use client";

import Link from "next/link";
import { useState } from "react";
import { AppIcon, type IconName } from "./app-icons";
import styles from "./account-data.module.css";

const inside: { icon: IconName; title: string; text: string }[] = [
  { icon: "eye", title: "A page you can read", text: "Opens in any browser, also offline. Everything is sorted by topic." },
  { icon: "code", title: "The same data for programs", text: "A JSON file, so another app can use it." },
  { icon: "copy", title: "Your proof files", text: "The certificates and diplomas you uploaded." }
];

export function DownloadData() {
  const [state, setState] = useState<"idle" | "working" | "done">("idle");
  const [error, setError] = useState("");

  async function download() {
    if (state === "working") return;
    setState("working"); setError("");
    try {
      const response = await fetch("/api/v1/account/export", { cache: "no-store" });
      if (!response.ok) {
        const body = await response.json().catch(() => null) as { error?: { message?: string } } | null;
        setError(body?.error?.message ?? "Your data could not be prepared right now. Please try again."); setState("idle");
        return;
      }
      const name = /filename="([^"]+)"/.exec(response.headers.get("content-disposition") ?? "")?.[1] ?? "careerforge-data.zip";
      const address = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = address; link.download = name; link.click();
      setTimeout(() => URL.revokeObjectURL(address), 60_000);
      setState("done");
    } catch { setError("The connection was lost before the download finished. Please try again."); setState("idle"); }
  }

  return <div className={styles.page}>
    <header className={styles.head}>
      <h1>Your data</h1>
      <p>Take a copy of everything CareerForge keeps about you, in one ZIP file.</p>
    </header>

    <section className={styles.form} aria-labelledby="download-title">
      <h2 id="download-title">What you get</h2>
      <ul className={styles.inside}>{inside.map(item => <li key={item.title}>
        <span><AppIcon name={item.icon} size={22} /></span><div><h3>{item.title}</h3><p>{item.text}</p></div>
      </li>)}</ul>
      <p>The file is private, so avoid saving it on a shared computer. It leaves out your password, which nobody can read, the names of reviewers, and questions of an interview you have not taken yet.</p>
      <div className={styles.status} aria-live="polite">
        {error && <p className={styles.error} role="alert">{error}</p>}
        {state === "done" && <p className={styles.done}><AppIcon name="check" size={18} />Saved. Look in your downloads folder.</p>}
      </div>
      <div className={styles.actions}>
        <button className="button primary" type="button" onClick={() => void download()} disabled={state === "working"}><AppIcon name="download" />{state === "working" ? "Preparing…" : state === "done" ? "Download again" : "Download my data"}</button>
      </div>
    </section>

    <p className={styles.before}>Leaving CareerForge? You can also <Link href="/account/delete">delete your account</Link>.</p>
  </div>;
}
