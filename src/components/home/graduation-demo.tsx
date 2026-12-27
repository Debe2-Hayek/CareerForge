"use client";

import { useState } from "react";
import type { GraduationDemo as Demo } from "@/lib/home-demos";
import styles from "./home.module.css";

/** Try the Graduation simulator on a sample plan. The answers were worked out by the real simulator on the server. */
export function GraduationDemo({ demo }: { demo: Demo }) {
  const [failed, setFailed] = useState<string | null>(null);
  const result = demo.courses.find(course => course.code === failed);
  return <div className={styles.sim}>
    <div className={styles.simResult} aria-live="polite">
      <small>{result ? `If you fail ${result.code}` : "If you pass everything"}</small>
      <strong key={result?.end ?? demo.end}>{result?.end ?? demo.end}</strong>
      <p>{!result ? "Now fail a course below." : result.delay ? `${result.delay} term${result.delay === 1 ? "" : "s"} later${result.chain.length > 1 ? `, because ${result.chain.slice(1).join(" and ")} ${result.chain.length === 2 ? "has" : "have"} to wait` : ""}.` : "No change. There is room to repeat it."}</p>
    </div>
    <ul>{demo.courses.map(course => <li key={course.code}><span><b>{course.name}</b><small>{course.code} · {course.note}</small></span><button type="button" aria-pressed={failed === course.code} aria-label={`I fail ${course.name}`} onClick={() => setFailed(failed === course.code ? null : course.code)}>I fail it</button></li>)}</ul>
  </div>;
}
