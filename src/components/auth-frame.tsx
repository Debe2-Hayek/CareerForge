"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { AppIcon, type IconName } from "./app-icons";
import { BrandMark } from "./career-visuals";
import { ThemeToggle } from "./theme-toggle";

const included: readonly (readonly [IconName, string])[] = [
  ["profile", "A private profile with your skills, work and education"],
  ["portfolio", "A CV and a portfolio made from that profile"],
  ["jobs", "Real jobs, sorted by how well they fit you"],
  ["roadmap", "A free learning plan for what is still missing"]
];

// The shared layout keeps the mode indicator mounted across auth navigation.
export function AuthFrame({ children }: { children: ReactNode }) {
  const registering = usePathname() === "/register";
  return <div className="account-page">
    <header className="account-header">
      <Link className="brand" href="/"><BrandMark />CareerForge.</Link>
      <div className="account-header-actions"><ThemeToggle /><Link className="text-button" href="/">Back to home</Link></div>
    </header>
    <main className="auth-layout">
      <section className="auth-story" key={registering ? "register" : "login"}>
        <h1>{registering ? <>Your next chapter<br />starts here.</> : <>Welcome back.<br />Keep moving forward.</>}</h1>
        <p>{registering ? "One free account for everything between your studies and your first job." : "Your profile, CV, saved jobs and learning plan are where you left them."}</p>
        {registering && <ul className="auth-included">{included.map(([icon, text]) => <li key={icon}><span aria-hidden="true"><AppIcon name={icon} /></span>{text}</li>)}</ul>}
      </section>
      <section className="panel auth-panel" aria-labelledby="auth-title">
        <nav className="auth-mode-switch" data-mode={registering ? "register" : "login"} aria-label="Account access">
          <span className="auth-mode-indicator" aria-hidden="true" />
          <Link href="/login" scroll={false} aria-current={!registering ? "page" : undefined}>Sign in</Link>
          <Link href="/register" scroll={false} aria-current={registering ? "page" : undefined}>Create account</Link>
        </nav>
        {children}
      </section>
    </main>
  </div>;
}
