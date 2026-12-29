import { isDone, type TopicMarks } from "./marks";

/**
 * The learning plan by month (report FR-5.1): the topics still open, laid out over the calendar from the hours a student
 * has each week. Plain arithmetic: the same progress, hours and day always give the same plan, and because it starts
 * today it moves along by itself when a topic is ticked or a week is missed. Nothing about it is stored.
 */

/** The 104 topics of the two in-depth paths are estimated one by one and average 4 hours. */
export const TOPIC_HOURS = 4;
/** A topic with a roadmap of its own (React, SQL…): enough to work with it, not all of that roadmap. */
export const DEEP_TOPIC_HOURS = 12;

type Topic = { id: string; title: string; kind: string; hours: number };
export type PlannedTopic = { id: string; title: string; section: string; hours: number };
export type PlanMonth = { /** "2027-01" */ key: string; topics: PlannedTopic[]; /** The topic that is still going on at the end of a month in which none is finished. */ underway: string | null };
export type MonthlyPlan = { months: PlanMonth[]; topics: number; hours: number; /** Topics left out because the profile already shows them. */ covered: { id: string; title: string; skill: string }[] };

const DAY = 86_400_000;
const monthOf = (time: number) => new Date(time).toISOString().slice(0, 7);
const nextMonth = (key: string) => { const [year, month] = key.split("-").map(Number); return monthOf(Date.UTC(year, month, 1)); };

export function monthlyPlan({ sections, marks, weeklyHours, today, covered = {}, first }: {
  sections: readonly { title: string; topics: readonly Topic[] }[];
  marks: TopicMarks;
  weeklyHours: number;
  /** "2026-12-29" */
  today: string;
  /** Topic id → the profile skill that already covers it. */
  covered?: Record<string, string>;
  /** Topics to take first; the rest follow in the roadmap's order. */
  first?: ReadonlySet<string>;
}): MonthlyPlan {
  // Like the progress bar, the plan holds core topics only.
  const open = sections.flatMap(section => section.topics.filter(topic => topic.kind === "core" && !isDone(marks[topic.id])).map(topic => ({ ...topic, section: section.title })));
  const known = open.filter(topic => covered[topic.id] && !marks[topic.id]), left = open.filter(topic => !known.includes(topic));
  const ordered = first ? [...left.filter(topic => first.has(topic.id)), ...left.filter(topic => !first.has(topic.id))] : left;
  const start = Date.parse(`${today}T00:00:00Z`), months: PlanMonth[] = [];
  let total = 0;
  for (const { id, title, section, hours: full } of ordered) {
    // Something already begun is taken as half done.
    const hours = marks[id]?.state === "in_progress" ? full / 2 : full;
    total += hours;
    // The day before midnight counts: seven hours at seven a week end on the seventh day, not the eighth.
    const key = monthOf(start + Math.max(0, total / weeklyHours * 7 * DAY - 1));
    for (let month = months.at(-1) ? nextMonth(months.at(-1)!.key) : monthOf(start); month < key; month = nextMonth(month)) months.push({ key: month, topics: [], underway: title });
    if (months.at(-1)?.key !== key) months.push({ key, topics: [], underway: null });
    months.at(-1)!.topics.push({ id, title, section, hours });
  }
  return { months, topics: ordered.length, hours: total, covered: known.map(topic => ({ id: topic.id, title: topic.title, skill: covered[topic.id] })) };
}

export const monthLabel = (key: string) => new Intl.DateTimeFormat("en", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${key}-01T00:00:00Z`));
