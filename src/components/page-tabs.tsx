import Link from "next/link";
import styles from "./page-tabs.module.css";

/** The pages that belong together, always in the same place under the title. `note` is a short count beside a name. */
export function PageTabs({ label, tabs, current }: { label: string; current: string; tabs: readonly { href: string; text: string; note?: { short: string; long: string } | null }[] }) {
  return <nav className={styles.tabs} aria-label={label}>
    {tabs.map(({ href, text, note }) => <Link key={href} href={href} aria-current={href === current ? "page" : undefined}>{text}{note && <><span aria-hidden="true">{note.short}</span><span className="sr-only">, {note.long}</span></>}</Link>)}
  </nav>;
}

export type ProofCount = { confirmed: number; total: number } | null;
/** The three parts of a profile: what you say, your studies and jobs, and the proof for them. */
export function ProfileTabs({ current, proof }: { current: "/account" | "/account/history" | "/account/verification"; proof: ProofCount }) {
  return <PageTabs label="Profile" current={current} tabs={[
    { href: "/account", text: "Details" }, { href: "/account/history", text: "Education & experience" },
    { href: "/account/verification", text: "Verify", note: proof?.total ? { short: `${proof.confirmed}/${proof.total}`, long: `${proof.confirmed} of ${proof.total} facts confirmed` } : null }
  ]} />;
}
