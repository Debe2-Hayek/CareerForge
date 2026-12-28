"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useSyncExternalStore } from "react";
import { parseEmailLink } from "@/lib/account/email-link";
import { BrandMark } from "./career-visuals";
import { ThemeToggle } from "./theme-toggle";

const subscribe = (changed: () => void) => { addEventListener("hashchange", changed); return () => removeEventListener("hashchange", changed); };

/** Emails lead here. The button, not the visit, uses up the link, because mail scanners open links before people do. */
export function EmailLinkStep() {
  const hash = useSyncExternalStore(subscribe, () => location.hash, () => null);
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<{ text: string; final: boolean } | null>(null);
  const link = hash === null ? null : parseEmailLink(hash);
  const recovery = link?.kind === "recovery";
  const broken = hash !== null && !link;
  const again = recovery ? { href: "/forgot-password", label: "Request a new reset link" } : { href: "/confirm-email", label: "Request a new confirmation" };

  async function go() {
    if (!link || pending) return;
    setPending(true); setError(null);
    try {
      const response = await fetch("/api/v1/auth/email-link", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(link), signal: AbortSignal.timeout(20000) });
      const result = await response.json();
      if (response.ok) { router.replace(result.next); router.refresh(); return; }
      const used = result.error?.code === "LINK_USED";
      setError({ text: `${result.error?.message ?? "Unable to continue. Please try again."}${used && !recovery ? " If you already confirmed your email, just sign in." : ""}`, final: used });
    } catch { setError({ text: "Unable to connect. Check your connection and try again.", final: false }); }
    setPending(false);
  }

  const title = broken ? "This link is incomplete" : recovery ? "Choose a new password" : "Confirm your email";
  return <div className="account-page">
    <header className="account-header"><Link className="brand" href="/"><BrandMark />CareerForge.</Link><div className="account-header-actions"><ThemeToggle /><Link className="text-button" href="/login">Back to sign in</Link></div></header>
    <main className="auth-layout">
      <section className="auth-story"><h1>{recovery ? <>Let&rsquo;s get you<br />back in.</> : <>One click<br />to go.</>}</h1><p>{recovery ? "Your profile, CV and saved jobs are safe. You only need a new password." : "Confirming your email protects your account and opens your workspace."}</p></section>
      <section className="panel auth-panel" aria-labelledby="email-link-title">
        <h2 id="email-link-title">{title}</h2>
        <p className="auth-intro">{broken ? "Open the newest email from CareerForge and use its button again, or ask for a new email." : error?.final ? "Each email works once and only for a short time." : recovery ? "Continue to set a new password for your account." : "Press the button to confirm that this email address is yours. Then sign in."}</p>
        {!broken && !error?.final && <button type="button" className="button primary full-field" disabled={!link || pending} onClick={() => void go()}>{pending ? "One moment…" : recovery ? "Continue" : "Confirm my email"}</button>}
        {error && <p className="form-error" role="alert">{error.text}</p>}
        {broken ? <div className="auth-recovery-links"><Link href="/confirm-email">Request a new confirmation</Link><Link href="/forgot-password">Request a new reset link</Link></div>
          : <div className="auth-recovery-links"><Link href="/login">Sign in</Link><Link href={again.href}>{again.label}</Link></div>}
        <p className="muted-note">This works on any device. Did you not ask for this email? Then close this page; nothing changes.</p>
      </section>
    </main>
  </div>;
}
