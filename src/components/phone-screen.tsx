// Small phone screens for the homepage strip. Each one shows something CareerForge really does; the person is invented.
import { AppIcon, Tick } from "@/components/app-icons";
import type { CSSProperties, ReactNode } from "react";
import styles from "./phone-screen.module.css";

type Row = { title: string; note?: string; mark?: "yes" | "no" | "on" | "off" };
export function PhoneScreen({ title, note, ring, chips, rows, children, action }: { title: string; note?: string; /** 0 to 100 */ ring?: number; chips?: { text: string; on?: boolean }[]; rows?: Row[]; children?: ReactNode; action?: string }) {
  return <div className={styles.phone} aria-hidden="true">
    <span className={styles.status}><b>9:41</b><i /></span>
    {ring !== undefined && <span className={styles.ring} style={{ "--p": ring } as CSSProperties}><b>{ring}%</b></span>}
    <b className={styles.title}>{title}</b>
    {note && <small className={styles.note}>{note}</small>}
    {children}
    {chips && <span className={styles.chips}>{chips.map(chip => <i key={chip.text} data-on={chip.on || undefined}>{chip.text}</i>)}</span>}
    {rows && <span className={styles.rows}>{rows.map(row => <span key={row.title} data-mark={row.mark}><i>{row.mark === "yes" ? <Tick /> : row.mark === "no" ? <AppIcon name="plus" size="1em" /> : null}</i><span><b>{row.title}</b>{row.note && <small>{row.note}</small>}</span></span>)}</span>}
    {action && <span className={styles.action}>{action}</span>}
  </div>;
}
