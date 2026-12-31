import type { ReactNode } from "react";
import { funnel, share, topFields, usage, type Statistics } from "@/lib/admin/statistics";
import styles from "./admin.module.css";

const n = (value: number) => value.toLocaleString("en");
const many = (value: number, word: string) => `${n(value)} ${word}${value === 1 ? "" : "s"}`;
const day = (iso: string, long = false) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: long ? "long" : "short", timeZone: "UTC" });

/** Bars with their numbers written beside them, so nothing has to be read from a length or a colour. */
function Bars({ rows, whole, after }: { rows: readonly (readonly [string, number])[]; whole: number; after?: (value: number, index: number) => string }) {
  return <ul className={styles.bars}>{rows.map(([name, value], index) => <li key={name}><span>{name}</span><i aria-hidden="true"><b style={{ width: `${whole ? Math.max(value ? 1.5 : 0, value / whole * 100) : 0}%` }} /></i><strong>{n(value)}{after && <small>{after(value, index)}</small>}</strong></li>)}</ul>;
}
const Card = ({ title, note, wide, children }: { title: string; note: string; wide?: boolean; children: ReactNode }) => <section className={styles.chart} data-wide={wide || undefined}><h2>{title}</h2><p>{note}</p>{children}</section>;

export function StatisticsView({ data }: { data: Statistics }) {
  const steps = funnel(data), most = Math.max(1, ...data.weeks.map(week => week.count)), fields = topFields(data), total = data.weeks.reduce((sum, week) => sum + week.count, 0);
  return <>
    <dl className={styles.numbers}>{([["Students", data.students, `${n(data.newStudents)} new in 30 days`], ["Active students", data.activeStudents, "Signed in during the last 30 days"], ["Open jobs", data.openings, `${n(data.openingsLebanon)} in Lebanon, plus ${n(data.practice)} for practice`], ["Applications", data.applied, `${many(data.interviews, "interview")}, ${many(data.offers, "offer")}`]] as const).map(([name, value, note]) =>
      <div key={name}><dt>{name}</dt><dd><strong>{n(value)}</strong><small>{note}</small></dd></div>)}</dl>
    <div className={styles.charts}>
      <Card title="New students" note={total ? "Each bar is one week." : "Nobody signed up in the last 12 weeks."} wide>
        <ol className={styles.weeks}>{data.weeks.map(week => <li key={week.start} data-none={!week.count || undefined} aria-label={`Week of ${day(week.start, true)}: ${week.count}`} tabIndex={0}><b aria-hidden="true">{week.count || ""}</b><i aria-hidden="true" style={{ height: `${week.count / most * 100}%` }} /><span aria-hidden="true">{day(week.start)}</span></li>)}</ol>
      </Card>
      <Card title="From saved to offer" note="How far applications got, counted by job and student.">
        <Bars rows={steps} whole={steps[0][1]} after={(value, index) => index ? `${share(value, steps[index - 1][1])}% of ${steps[index - 1][0].toLowerCase()}` : ""} />
        <p className={styles.aside}>{n(data.rejections)} {data.rejections === 1 ? "application was" : "applications were"} rejected.</p>
      </Card>
      <Card title="What students use" note={`Out of ${n(data.students)} ${data.students === 1 ? "student" : "students"}.`}><Bars rows={usage(data)} whole={data.students} after={value => `${share(value, data.students)}%`} /></Card>
      <Card title="Open jobs by field" note="Real openings, without the practice jobs." wide><Bars rows={fields} whole={Math.max(1, ...fields.map(item => item[1]))} /></Card>
    </div>
  </>;
}
