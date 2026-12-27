import Link from "next/link";
import { BrandMark } from "../career-visuals";
import styles from "./home.module.css";

const columns = [
  { title: "Find work", links: [["Search jobs", "/jobs"], ["Applications", "/applications"], ["Application agent", "/application-agent"], ["CV and portfolio", "/documents"], ["CV analysis", "/cv-analysis"]] },
  { title: "Learn", links: [["Roadmaps", "/learning-roadmap"], ["Workshops", "/workshops"], ["Project ideas", "/learning-roadmap/projects"], ["Skill checks", "/skill-checks"]] },
  { title: "Plan", links: [["Career analysis", "/career-analysis"], ["Academic planner", "/academic-planner"], ["Graduation simulator", "/graduation-simulator"], ["AI assistant", "/career-assistant"]] },
  { title: "CareerForge", links: [["Create account", "/register"], ["Sign in", "/login"], ["All features", "/features"], ["Privacy", "/privacy"]] }
] as const;

/** The footer of the public pages. */
export function SiteFooter({ note }: { note?: string }) {
  return <footer className={styles.footer}>
    <div className={styles.footerTop}>
      <div><Link href="/" className="brand lp-brand" aria-label="CareerForge home"><BrandMark /><span>CareerForge<i>.</i></span></Link><p>Prove your skills. Find the job that fits.</p></div>
      {columns.map(column => <nav key={column.title} aria-label={column.title}><h2>{column.title}</h2><ul>{column.links.map(([label, href]) => <li key={label}><Link href={href} prefetch={false}>{label}</Link></li>)}</ul></nav>)}
    </div>
    {note && <p className={styles.footerEnd}>{note}</p>}
  </footer>;
}
