import Link from "next/link";
import { areaIcons, logText, type LogArea, type LogEntry } from "@/lib/admin/log";
import { AppIcon } from "../app-icons";
import styles from "./admin.module.css";

const zone = "Asia/Beirut";
const dayOf = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: zone });
const timeOf = (iso: string) => new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: zone });

/** The log in words, by day. A job that still exists can be opened. */
export function ActionLog({ entries }: { entries: LogEntry[] }) {
  const days = Map.groupBy(entries, entry => dayOf(entry.at));
  return <div className={styles.log}>{[...days].map(([day, list]) => <section key={day}><h2>{day}</h2><ol>{list.map(entry => {
    const { did, target, details } = logText(entry), editable = entry.action === "job.added" || entry.action === "job.edited";
    return <li key={entry.id}><span><AppIcon name={areaIcons[entry.action.split(".")[0] as LogArea] ?? "check"} size={18} /></span>
      <div><p><b>{entry.actor || "A former admin"}</b> {did}: {editable && entry.targetId ? <Link href={`/admin/jobs/${entry.targetId}`}>{target}</Link> : target}</p>{details.length > 0 && <ul>{details.map(line => <li key={line}>{line}</li>)}</ul>}</div>
      <time dateTime={entry.at}>{timeOf(entry.at)}</time></li>;
  })}</ol></section>)}</div>;
}
