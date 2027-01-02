import Link from "next/link";
import styles from "./applications.module.css";

/** The top of both views of Applications: the title, one sentence, and the way from one view to the other. */
export function ApplicationsHeading({ view, text }: { view: "jobs" | "results"; text: string }) {
  return <>
    <div className="page-heading"><div><h1>Applications</h1><p>{text}</p></div><div className="heading-actions"><Link href="/jobs" className="button soft">Find a job</Link></div></div>
    <nav className={styles.views} aria-label="Applications">
      <Link href="/applications" aria-current={view === "jobs" ? "page" : undefined}>My jobs</Link>
      <Link href="/applications/results" aria-current={view === "results" ? "page" : undefined}>My results</Link>
    </nav>
  </>;
}
