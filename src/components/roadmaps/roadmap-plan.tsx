"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { AppIcon } from "@/components/app-icons";
import { Choice } from "@/components/ui/select";
import { skillDemandSchema } from "@/lib/career-analysis/demand-view";
import { isDone, type TopicMarks } from "@/lib/roadmaps/marks";
import { DEEP_TOPIC_HOURS, monthLabel, monthlyPlan, TOPIC_HOURS } from "@/lib/roadmaps/plan";
import type { ViewRoadmap, ViewSection } from "./client-types";
import styles from "./roadmaps.module.css";

const HOURS = [2, 4, 6, 8, 10, 12, 15, 20, 25, 30, 40];
const ORDER = "careerforge-plan-order";
const readOrder = () => { try { return localStorage.getItem(ORDER) === "jobs" ? "jobs" : "roadmap"; } catch { return "roadmap"; } };
const watchOrder = (changed: () => void) => { window.addEventListener("storage", changed); window.addEventListener(ORDER, changed); return () => { window.removeEventListener("storage", changed); window.removeEventListener(ORDER, changed); }; };
const hoursText = (hours: number) => `${Math.round(hours)} ${Math.round(hours) === 1 ? "hour" : "hours"}`;
const topicsText = (count: number) => `${count} ${count === 1 ? "topic" : "topics"}`;

/** The roadmap as a plan by month (report FR-5.1). It is worked out from today every time, so it is never out of date. */
export function RoadmapPlan({ roadmap, sections, marks, covered, today, weeklyHours, readOnly, onHours, onOpen, onToggle }: {
  roadmap: Pick<ViewRoadmap, "id" | "kind" | "title">; sections: ViewSection[]; marks: TopicMarks; covered: Record<string, string>; today: string; weeklyHours: number; readOnly: boolean;
  onHours: (hours: number) => void; onOpen: (id: string) => void; onToggle: (id: string) => void;
}) {
  const [demand, setDemand] = useState<Record<string, { skill: string; share: string }>>({});
  const [all, setAll] = useState(false);
  const order = useSyncExternalStore(watchOrder, readOrder, () => "roadmap");
  useEffect(() => {
    if (roadmap.kind !== "role") return;
    const stop = new AbortController();
    // The plan is complete without it, so a failure only leaves the job numbers out.
    fetch(`/api/v1/career-analysis/demand?career=${roadmap.id}`, { signal: stop.signal }).then(async response => {
      const parsed = skillDemandSchema.safeParse(await response.json());
      if (!response.ok || !parsed.success) return;
      const { skills, jobs } = parsed.data, prefix = `/learning-roadmap/${roadmap.id}?topic=`;
      setDemand(Object.fromEntries(skills.filter(skill => skill.jobs >= 3 && skill.href?.startsWith(prefix)).reverse()
        .map(skill => [skill.href!.slice(prefix.length), { skill: skill.name, share: skill.percent !== null ? `${skill.percent}% of jobs` : `${skill.jobs} of ${jobs} jobs` }])));
    }).catch(() => {});
    return () => stop.abort();
  }, [roadmap.id, roadmap.kind]);

  const asked = useMemo(() => new Set(Object.keys(demand)), [demand]);
  const jobsFirst = order === "jobs" && asked.size > 0;
  const plan = useMemo(() => monthlyPlan({ sections, marks, weeklyHours, today, covered: all ? {} : covered, first: jobsFirst ? asked : undefined }), [sections, marks, weeklyHours, today, covered, all, jobsFirst, asked]);
  const skipped = sections.some(section => section.topics.some(topic => topic.kind === "core" && covered[topic.id] && !marks[topic.id]));
  const core = sections.flatMap(section => section.topics).filter(topic => topic.kind === "core"), done = core.filter(topic => isDone(marks[topic.id])).length;
  const choices = [...new Set([...HOURS, weeklyHours])].sort((a, b) => a - b);
  const last = plan.months.at(-1);

  return <section className={styles.plan} aria-labelledby="plan-title">
    <div className={styles.planHead}>
      <div>
        <h2 id="plan-title">Your plan by month</h2>
        <p role="status">{last ? <>{topicsText(plan.topics)}, about {hoursText(plan.hours)}. With {hoursText(weeklyHours)} a week <strong>you finish in {monthLabel(last.key)}</strong>.{done > 0 && ` ${topicsText(done)} already done.`}</> : "Every core topic is done or on your profile. Now build a project that shows it."}</p>
      </div>
      <div className={styles.planControls}>
        <label>Hours a week<Choice className="w-28" value={String(weeklyHours)} disabled={readOnly} onValueChange={value => onHours(Number(value))} options={choices.map(value => [String(value), hoursText(value)] as const)} /></label>
        {asked.size > 0 && <div className={styles.views} role="group" aria-label="Order of the topics">
          {([["roadmap", "Step by step"], ["jobs", "Jobs first"]] as const).map(([value, label]) => <button key={value} type="button" aria-pressed={order === value} onClick={() => { try { localStorage.setItem(ORDER, value); } catch { /* The choice then lasts for this page only. */ } window.dispatchEvent(new Event(ORDER)); }}>{label}</button>)}
        </div>}
      </div>
    </div>
    {jobsFirst && <p className={styles.planNote}><AppIcon name="jobs" size={18} /><span>The topics that current {roadmap.title} jobs ask for come first. Choose &ldquo;Step by step&rdquo; if you are starting from zero.</span></p>}
    {skipped && <p className={styles.planNote}><AppIcon name="check" size={18} /><span>{all ? "Topics your profile already shows are included. " : <><strong>Already on your profile:</strong> {plan.covered.map(topic => topic.title).join(", ")}. </>}<button type="button" className={styles.linkButton} onClick={() => setAll(value => !value)}>{all ? "Leave them out" : "Include them"}</button></span></p>}
    {!last && <p><a className="button primary" href="#projects">See the projects</a></p>}
    <ol className={styles.months}>{plan.months.map((month, index) => <li key={month.key} className={styles.month} data-current={index === 0 || undefined}>
      <div className={styles.monthHead}><h3>{monthLabel(month.key)}</h3><span>{month.topics.length ? <>{topicsText(month.topics.length)} to finish</> : "Nothing to finish yet"}</span></div>
      {month.underway ? <p className={styles.underway}>{index === 0 ? "Start with" : "Keep going with"} <strong>{month.underway}</strong></p> : <ul>{month.topics.map(topic => <li key={topic.id} className={styles.planTopic} data-state={marks[topic.id]?.state}>
        <button type="button" className={styles.check} aria-pressed={false} disabled={readOnly} onClick={() => onToggle(topic.id)} aria-label={`Mark ${topic.title} as done`}><span aria-hidden="true" /></button>
        <button type="button" className={styles.planOpen} data-topic={topic.id} onClick={() => onOpen(topic.id)} aria-haspopup="dialog"><strong>{topic.title}</strong><small>{topic.section}{marks[topic.id]?.state === "in_progress" && " · learning now"}</small></button>
        <span className={styles.planFacts}>{demand[topic.id] && <span title={`${demand[topic.id].share} ask for ${demand[topic.id].skill}`}><AppIcon name="jobs" size={14} />{demand[topic.id].share}</span>}<span>{Number(topic.hours.toFixed(1))} h</span></span>
      </li>)}</ul>}
    </li>)}</ol>
    <p className={styles.planFoot}>The plan starts today and moves with you: tick a topic and everything after it moves up. Hours are estimates, about {TOPIC_HOURS} hours for a topic and {DEEP_TOPIC_HOURS} for one with a roadmap of its own, with practice. Only core topics are planned.{roadmap.kind === "role" && asked.size > 0 && <> Job numbers come from the <Link href={`/career-analysis?career=${roadmap.id}`}>listings open now</Link>.</>}</p>
  </section>;
}
