import Link from "next/link";
import styles from "./admin.module.css";

/** The three lists of Careers & skills. */
export const ListTabs = ({ active }: { active: "careers" | "skills" | "courses" }) => <nav className={styles.tabs} aria-label="Lists">{([["careers", "Careers", "/admin/careers"], ["skills", "Skills", "/admin/careers/skills"], ["courses", "Free courses", "/admin/careers/courses"]] as const).map(([id, name, href]) =>
  <Link key={id} href={href} aria-current={id === active ? "page" : undefined}>{name}</Link>)}</nav>;
