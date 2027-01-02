import Link from "next/link";
import type { Tip } from "@/lib/application-insights/model";
import { AppIcon } from "./app-icons";
import styles from "./how-applied.module.css";

/** One line about the week so far and, in My jobs, one thing the results teach. */
export function ThisWeek({ text, lesson }: { text: string; lesson?: Tip | null }) {
  return <section className={styles.week} aria-label="This week">
    <p><strong>This week</strong> {text}</p>
    {lesson && <details><summary>{lesson.title}<AppIcon name="caretDown" /></summary><p>{lesson.text}</p><Link href={lesson.href} className="text-button">{lesson.action} <AppIcon name="arrow" /></Link></details>}
  </section>;
}
