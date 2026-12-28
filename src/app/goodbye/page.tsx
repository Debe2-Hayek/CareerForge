import type { Metadata } from "next";
import Link from "next/link";
import { BrandMark } from "@/components/career-visuals";

export const metadata: Metadata = { title: "Goodbye | CareerForge", robots: { index: false, follow: false } };

/** Shown once an account is deleted. It holds no account data, so opening it directly is harmless. */
export default function GoodbyePage() {
  return <main className="recovery-page" id="main-content">
    <div className="recovery-card">
      <Link className="brand" href="/" aria-label="CareerForge home"><BrandMark />CareerForge.</Link>
      <h1>Your account is deleted.</h1>
      <p className="recovery-description">Your profile, files, shared links and history are gone, and you are signed out. Thank you for trying CareerForge. You can start again with the same email whenever you like.</p>
      <nav className="recovery-actions" aria-label="Next steps"><Link className="button primary" href="/">Back to homepage</Link></nav>
    </div>
  </main>;
}
