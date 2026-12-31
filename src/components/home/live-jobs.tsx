"use client";

import Link from "next/link";
import { AppIcon } from "../app-icons";
import { setRingPlaying, useRingMode } from "../workshops/hooks";
import styles from "./home.module.css";

const words = ["Frontend developer", "Software engineer", "Data analyst", "AI engineer", "Cyber security", "UX designer", "DevOps", "IT support", "Python", "Internship", "Product manager", "Mobile developer", "QA tester", "React"];

/** The real job search, usable without an account. It is a plain form, so it also works before the page's code has loaded. */
export function LiveJobs({ open, fields }: { open: number | null; fields: number }) {
  const mode = useRingMode();
  return <section className={styles.jobs} id="jobs" aria-labelledby="jobs-title">
    <div className={styles.jobsHead}>
      <h2 id="jobs-title">{open ? <><b>{open.toLocaleString("en")}</b> real tech jobs, open right now.</> : <b>Real tech jobs, open right now.</b>}</h2>
      <p>In {fields} computer science fields, from Lebanon to fully remote. No account needed.</p>
      <form action="/jobs" className={styles.search} role="search">
        <AppIcon name="search" /><label htmlFor="home-search" className="sr-only">Search jobs</label>
        <input id="home-search" name="q" type="search" placeholder="Job, skill or company" autoComplete="off" maxLength={80} required /><button className="button primary">Search jobs</button>
      </form>
    </div>
    <div className={styles.words}>
      <div className="lp-marquee" role="region" aria-label="Popular searches" data-still={mode === "paused" || undefined}><div className="lp-marquee-track">
        {[0, 1].map(copy => <ul key={copy} aria-hidden={copy === 1 || undefined}>{words.map(word => <li key={word}><Link href={`/jobs?q=${encodeURIComponent(word)}`} prefetch={false} tabIndex={copy ? -1 : undefined}>{word}</Link></li>)}</ul>)}
      </div></div>
      {mode !== "still" && <button type="button" className={styles.pause} aria-label={mode === "playing" ? "Pause the moving examples" : "Play the moving examples"} onClick={() => setRingPlaying(mode !== "playing")}><AppIcon name={mode === "playing" ? "pause" : "play"} /></button>}
    </div>
  </section>;
}
