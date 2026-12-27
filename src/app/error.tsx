"use client";

import Link from "next/link";
import { BrandMark } from "@/components/career-visuals";

/** Shown when a page fails while it is being prepared or used. Saved work is not touched. */
export default function PageError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <main className="recovery-page" id="main-content">
    <div className="recovery-card" role="alert">
      <Link className="brand" href="/" aria-label="CareerForge home"><BrandMark />CareerForge.</Link>
      <h1>This page stopped working.</h1>
      <p className="recovery-description">The fault is ours, not yours. Everything you saved before is still there. Try again, or continue from another page.</p>
      <div className="recovery-actions">
        <button type="button" className="button primary" onClick={reset}>Try again</button>
        <Link className="button soft" href="/dashboard">Go to Overview</Link>
      </div>
      {error.digest && <p className="muted-note">Error code: {error.digest}</p>}
    </div>
  </main>;
}
